import { test } from "node:test";
import assert from "node:assert/strict";
import { briefFile, briefNotes, mixCaption } from "../lib/revision-brief.mjs";
const mix = {id:"a",label:"Bounce", comments:[
  {id:"3",time:5,resolved:false,author:"J\tK",body:"Ease\nthe hat."},
  {id:"1",time:0,resolved:false,author:"M",body:"Hold the pickup."},
  {id:"2",time:1,resolved:true,author:"M",body:"Closed"},
]};
const latest = {id:"b",label:"Bounce",comments:[]};
const track = {title:"雨 / Night Signal",versions:[latest,mix]};
test("revision briefs use one immutable mix, disambiguate names and omit closed cues",()=>{
  assert.equal(mixCaption(track,mix),"Mix 1 · Bounce");
  assert.deepEqual(briefNotes(mix).map(n=>n.id),["1","3"]);
  assert.equal(briefNotes(latest).length,0);
  const file=briefFile(track,mix);
  assert.match(file.name,/雨-Night-Signal-mix-1-revision-brief\.txt$/);
  assert.match(file.text,/Mix 1 · Bounce\n2 open notes/);
  assert.doesNotMatch(file.text,/Closed/);
  assert.equal(mix.comments[0].id,"3");
});
test("point label export uses UTF-8 text with equal start and end seconds and one row per cue",()=>{
  assert.equal(briefFile(track,mix,true).text,"0.000000\t0.000000\tM — Hold the pickup.\n5.000000\t5.000000\tJ K — Ease the hat.\n");
});

test("an earlier cue stays paired to the opened revision when a newer revision exists", async () => {
  const {briefTarget, earlierBriefCue, linkedComparisonTarget} = await import("../lib/revision-brief.mjs");
  const cue = {id:"a1",time:9,resolved:false};
  const a = {id:"A",comments:[cue]};
  const b = {id:"B",addressed_comment_id:"a1",duration:3,comments:[{id:"b1",time:1}]};
  const c = {id:"C",comments:[],addressed_comment_id:"a1"};
  const t = {current_version_id:"C",versions:[c,b,a]};
  assert.equal(briefTarget(t,a,b),b);
  assert.equal(briefTarget(t,a,a),c);
  assert.equal(briefTarget(t,c,c),null);
  assert.deepEqual(earlierBriefCue(t,c),{source:a,cue});
  assert.equal(linkedComparisonTarget(cue,b,c),b);
  assert.equal(linkedComparisonTarget({...cue,id:"different"},b,c),c);
  assert.equal(linkedComparisonTarget({...cue,resolved:true},b,c),b);
  cue.resolved = true;
  assert.equal(earlierBriefCue(t,c).source,b);
  assert.equal(earlierBriefCue(t,b),null);
  assert.equal(a.comments[0].time,9);
});
