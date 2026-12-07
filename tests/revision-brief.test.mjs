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
