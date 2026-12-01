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
test("fractional source endpoints and very short mixes remain exact", () => {
  for (const duration of [76.956735, 2.000625, 0.300123]) {
    assert.deepEqual(presetHook(0, 999, duration), { start: 0, end: duration });
    const range = presetHook(duration - 1, 15, duration);
    assert.ok(range.end <= duration);
    assert.ok(range.end - range.start + 1e-9 >= Math.min(0.5, duration));
    assert.equal(resizeHook(range, "end", 999, duration).end, duration);
  }
});
test("time formatting carries rounded seconds into minutes", async () => {
  const { preciseTime } = await import("../lib/hook-range.js");
  assert.equal(preciseTime(59.999), "1:00.00");
  assert.equal(preciseTime(119.999), "2:00.00");
});
