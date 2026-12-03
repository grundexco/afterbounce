import { test } from "node:test";
import assert from "node:assert/strict";
import { barPresets, hookFromNote, hookOnRevision, resizeHook, presetHook } from "../lib/hook-range.js";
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

test("hooks from notes keep the cue, shorten the phrase, and use the final half-second only when needed", () => {
  assert.deepEqual(hookFromNote(3.2, 45), { start: 3.2, end: 18.2 });
  const duration = 7.000625;
  assert.deepEqual(hookFromNote(3.2, duration), { start: 3.2, end: duration });
  for (const time of [duration - 0.5, duration - 0.1, duration]) {
    assert.deepEqual(hookFromNote(time, duration), { start: duration - 0.5, end: duration });
  }
  assert.deepEqual(hookFromNote(0.123, 0.300123), { start: 0, end: 0.300123 });
});
test("a look carried onto a revision preserves its cue and clips only the unavailable audio", () => {
  const source = Object.freeze({ start: 3.20125, end: 9.0875 });
  assert.deepEqual(hookOnRevision(source, 12), source);
  assert.deepEqual(hookOnRevision(source, 6.003125), { start: source.start, end: 6.003125 });
  const duration = 3.47;
  assert.deepEqual(hookOnRevision(source, duration), { start: duration - 0.5, end: duration });
  assert.deepEqual(hookOnRevision(source, 2), { start: 1.5, end: 2 });
});

test("a transferred range fits short sources, short destinations and fractional endpoints", () => {
  const short = { start: 0, end: 0.301234 };
  assert.deepEqual(hookOnRevision(short, 2), { start: 0, end: 0.5 });
  assert.deepEqual(hookOnRevision(short, 0.45), { start: 0, end: 0.45 });
  assert.deepEqual(hookOnRevision({ start: 1, end: 2 }, short.end), short);
  // A saved half-second whose subtraction lands just below 0.5 still fits.
  const fractional = { start: 0.4, end: 0.8999999999999999 };
  assert.deepEqual(hookOnRevision(fractional, fractional.end), fractional);
});

test("a damaged source range or invalid destination cannot initialize a transferred draft", () => {
  const source = { start: 0, end: 2 };
  for (const duration of [0, -1, NaN, Infinity, "5"]) {
    assert.throws(() => hookOnRevision(source, duration), RangeError);
  }
  for (const range of [null, {}, { start: -1, end: 2 }, { start: 2, end: 2 }, { start: 2, end: 1 },
    { start: "1", end: 2 }, { start: NaN, end: 2 }, { start: 1, end: Infinity }, { start: 0, end: 601 }]) {
    assert.throws(() => hookOnRevision(range, 10), RangeError);
  }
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

test("bar presets follow each mix tempo and preserve a full phrase at the tail", () => {
  assert.deepEqual(
    barPresets("120", 17).map((p) => p.seconds),
    [2, 4, 8, 16],
  );
  const phrase = barPresets(90, 17).find((p) => p.bars === 4);
  assert.equal(phrase.seconds, 32 / 3);
  const fromTail = presetHook(15.5, phrase.seconds, 17);
  assert.equal(fromTail.end, 17);
  assert.ok(Math.abs(fromTail.end - fromTail.start - phrase.seconds) < 1e-10);
  assert.equal(presetHook(1.25, phrase.seconds, 17).start, 1.25);
});

test("only offer whole bars that fit on the source recording", () => {
  for (const bpm of [null, "", "unknown", 0, 301, Infinity])
    assert.deepEqual(barPresets(bpm, 15), []);
  assert.deepEqual(barPresets(142, 0.3), []);
  assert.deepEqual(barPresets(120, 3.95), [{ bars: 1, seconds: 2 }]);
  const duration = 17.777771;
  assert.deepEqual(barPresets(108, duration).at(-1), {
    bars: 8,
    seconds: duration,
  });
});
