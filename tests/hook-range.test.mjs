import { test } from "node:test";
import assert from "node:assert/strict";
import { resizeHook, presetHook } from "../lib/hook-range.js";
test("hook movement preserves length and clamps at both ends", () => {
  assert.deepEqual(resizeHook({ start: 10, end: 25 }, "move", 99, 40), {
    start: 25,
    end: 40,
  });
  assert.deepEqual(resizeHook({ start: 10, end: 25 }, "move", -10, 40), {
    start: 0,
    end: 15,
  });
});
test("trimming cannot invert the range or escape the source audio", () => {
  assert.deepEqual(resizeHook({ start: 10, end: 25 }, "start", 26, 40), {
    start: 24.5,
    end: 25,
  });
  assert.deepEqual(resizeHook({ start: 10, end: 25 }, "end", 8, 40), {
    start: 10,
    end: 10.5,
  });
  assert.deepEqual(resizeHook({ start: 0, end: 0.3 }, "end", 1, 0.3), {
    start: 0,
    end: 0.3,
  });
});
test("presets fit the duration and keep the full requested length near the end", () => {
  assert.deepEqual(presetHook(35, 15, 40), { start: 25, end: 40 });
  assert.deepEqual(presetHook(0, 30, 8), { start: 0, end: 8 });
});
