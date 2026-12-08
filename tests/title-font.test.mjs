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
  assert.throws(()=>save({...settings,font:"constructor"}),/supported title font/);
  assert.deepEqual(Object.keys(compositions).sort(),Object.keys(visualizerStyles).sort());
});
