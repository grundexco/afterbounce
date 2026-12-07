import test from "node:test";
import assert from "node:assert/strict";
import {auditionPassage, auditionSettings} from "../lib/look-audition.mjs";

test("audition surrounds a visible rise inside the chosen hook and ignores louder audio outside", () => {
  const peaks = [0,1,0,0,.15,.7,.6,.1,0,0];
  const hook = {start: 6, end: 15};
  const range = auditionPassage(hook, 20, peaks, 15);
  assert.deepEqual(range, {start:9.6, end:13.6});
  assert.deepEqual(hook, {start:6, end:15});
});
test("quiet, missing and very short passages stay inside the original trim", () => {
  assert.deepEqual(auditionPassage({start:1,end:3},6,[],99),{start:1,end:3});
  assert.deepEqual(auditionPassage({start:2,end:9},10,[0,0,0],8.5),{start:5,end:9});
  assert.deepEqual(auditionPassage({start:2,end:9},10,null,NaN),{start:2,end:6});
});
test("audition is reversible on both legacy and modern settings and keeps title and framing", () => {
  for (const response of [undefined,"classic","dynamic"]) {
    const original=Object.freeze({style:"orbit",palette:"mono",intensity:.35,aspect:"16:9",title:"One",subtitle:"Two",edgeToEdge:false,...(response?{response}:{})});
    assert.equal(auditionSettings(original,"current"),original);
    assert.equal(auditionSettings(original,"unknown"),original);
    const trace=auditionSettings(original,"trace");
    assert.deepEqual(trace,{...original,style:"phosphor",palette:"ice",response:"dynamic",intensity:.7});
    assert.deepEqual(auditionSettings(original,"dye"),{...original,style:"dyefront",palette:"ember",response:"dynamic",intensity:.85});
    assert.equal(original.style,"orbit");
  }
});
