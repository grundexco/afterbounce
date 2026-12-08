import { test } from "node:test";
import assert from "node:assert/strict";
import { validateVisualizer } from "../lib/recipe-validation.mjs";
import { compositions,titleFaces } from "../lib/visualizer-titles.mjs";
import { visualizerStyles } from "../lib/visualizer-styles.mjs";
test("font choices survive validation and untouched posters keep their old settings",()=>{
  const settings={style:"orbit",palette:"sage",aspect:"9:16",intensity:.85,title:"Record",subtitle:"Artist",showTitle:true};
  const save=settings=>validateVisualizer({duration:30},{name:"Hook",start:1,end:8,settings}).settings;
  assert.deepEqual(save(settings), settings);
  for(const font of Object.keys(titleFaces)) assert.equal(save({...settings,font}).font,font);
  for(const [old,font] of Object.entries({syne:"bricolage",bungee:"barlow",newsreader:"bodoni"})){
    assert.ok(!Object.hasOwn(titleFaces,old));assert.equal(save({...settings,font:old}).font,font);
  }
  assert.throws(()=>save({...settings,font:"constructor"}),/supported title font/);
  assert.deepEqual(Object.keys(compositions).sort(),Object.keys(visualizerStyles).sort());
});

import { mixMusic,musicLine } from "../lib/visualizer-music.mjs";
test("tempo and key follow the selected recording and never invent a missing value",()=>{
  const flags={showBpm:true,showKey:true};
  const m=mixMusic({bpm:122.5,musical_key:"E♭ minor"},flags);
  assert.equal(musicLine(m),"122.5 BPM   /   E♭ minor");
  assert.equal(musicLine(mixMusic({bpm:61},flags)),"61 BPM");
  assert.equal(musicLine(mixMusic({},flags)),"");
  const save=musicInfo=>validateVisualizer({duration:10},{name:"Test",start:0,end:5,settings:{
    style:"bars",palette:"sage",aspect:"9:16",intensity:.6,showTitle:false,font:"bodoni",title:"",subtitle:"",musicInfo}}).settings;
  assert.deepEqual(save(m).musicInfo,m);
  assert.throws(()=>save({...m,bpm:0}),/tempo/);
  assert.throws(()=>save({...m,key:""}),/key/i);
  assert.equal(save({...m,showBpm:false,bpm:400}).musicInfo.bpm,null);
});
