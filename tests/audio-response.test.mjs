import { test } from "node:test";
import assert from "node:assert/strict";
import { audioFrames,createResponse } from "../lib/audio-response.mjs";
import { appearance } from "../lib/appearance.mjs";
import { validateVisualizer } from "../lib/recipe-validation.mjs";

function frame(amp,hz=82) {
  const freq=new Uint8Array(1024),wave=new Uint8Array(2048);
  freq[Math.round(hz*2048/48000)]=amp ? 255 : 0;
  for(let i=0;i<wave.length;i++)wave[i]=128+Math.round(amp*126*Math.sin(2*Math.PI*i*hz/48000));
  return [freq,wave];
}
test("a quiet pitched bed stays quiet and a bass hit gets a fast, bounded attack",()=>{
  const update=createResponse(48000,2048), quiet=frame(.008),hit=frame(.84);
  for(let i=0;i<30;i++)update(...quiet,i/30);
  const q={...update(...quiet,1)},h={...update(...hit,1+1/30)};
  assert.ok(q.bass<.04 && h.bass>.55 && h.bass<=1 && h.attack>.6);
  assert.equal(h.treble,0);
  const silence=frame(0);
  const tail={...update(...silence,1+2/30)};assert.ok(tail.bass>0 && tail.bass<h.bass);
  for(let i=3;i<45;i++)update(...silence,1+i/30);
  const settled={...update(...silence,3)},again=update(...silence,3.04);
  assert.equal(settled.phase,again.phase);
  assert.ok(again.bass<.01);
});
test("same physical treble band at 44.1/48 kHz; seeking resets the old envelope",()=>{
  for(const sr of [44100,48000]){
    const [f,w]=frame(.75,8400);f.fill(0);f[Math.round(8400*2048/sr)]=230;
    const step=createResponse(sr,2048);
    const hit=step(f,w,7);assert.ok(hit.treble>.3 && hit.bass===0);
    const reset=step(...frame(0),1);assert.equal(reset.treble,0);
  }
});
test("old recipes retain classic smoothing and optional dynamic response round trips",()=>{
  const node={context:{sampleRate:48000},frequencyBinCount:1024,getByteFrequencyData:b=>b.fill(0),getByteTimeDomainData:b=>b.fill(128)};
  const read=audioFrames(node);
  assert.equal(read(0,false).response,undefined);assert.equal(node.smoothingTimeConstant,.78);
  assert.equal(read(0,true).response.attack,0);assert.equal(node.smoothingTimeConstant,.24);
  const recipe={name:"Night",start:0,end:4,settings:{style:"dyefront",palette:"sage",aspect:"9:16",intensity:.35,showTitle:true,title:"",subtitle:""}};
  const v={id:"A",duration:6};
  assert.deepEqual(validateVisualizer(v,recipe),recipe);
  recipe.settings.response="dynamic";assert.deepEqual(validateVisualizer(v,recipe),recipe);
  recipe.settings.response="unknown";assert.throws(()=>validateVisualizer(v,recipe));
});
test("new hooks start at 70 percent and preserve saved intensity including the former default",()=>{
  assert.equal(appearance().intensity,.7);
  assert.equal(appearance({intensity:"0.95"}).intensity,.7);
  assert.equal(appearance({intensity:.85}).intensity,.85);
  assert.equal(appearance({intensity:0}).intensity,0);
  assert.equal(appearance({intensity:.55}).intensity,.55);
});
