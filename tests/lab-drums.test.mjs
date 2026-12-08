import test from "node:test";
import assert from "node:assert/strict";
import { analyzeDrums, publishedDrums } from "../scripts/analyze-lab-drums.mjs";
import { drumMotion, shotCuts, snapDrum } from "../app/lab/drum-timing.mjs";
import maps from "../app/lab/drum-hits.json" with { type: "json" };
import { suggestScore, validScore } from "../app/lab/ambition-score.mjs";

test("the hit maps match the public WAV files and account for different mix offsets", () => {
  assert.deepEqual(publishedDrums(), maps);
  assert.ok(Math.abs(maps.revision.snare[0] - 0.23) <= 0.004);
  assert.ok(Math.abs(maps.revision.kick[0] - 0.475) <= 0.004);
  for (const kind of ["kick", "snare"]) {
    assert.equal(maps.revision[kind].length, maps.original[kind].length);
    maps.revision[kind].forEach((hit, i) => {
      assert.ok(Math.abs(maps.original[kind][i] - hit - 0.03) < 0.007);
    });
  }
});

test("short-window analysis separates drum transients and ignores hats, held bass and silence", () => {
  const pcm = (wave) => Float32Array.from({ length: 32000 * 4 }, (_, i) => wave(i / 32000, i));
  const none = { kick: [], snare: [] };
  assert.deepEqual(
    analyzeDrums(
      pcm(() => 0),
      120,
    ),
    none,
  );
  assert.deepEqual(
    analyzeDrums(
      pcm((t) => 0.65 * Math.sin(2 * Math.PI * 55 * t)),
      120,
    ),
    none,
  );
  assert.deepEqual(
    analyzeDrums(
      pcm((t, i) => (i % 2 ? 1 : -1) * 0.4 * Math.exp(-75 * (t % 1))),
      120,
    ),
    none,
  );
  let seed = 4;
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 31 - 1;
  function kick(age) {
    return age < 0
      ? 0
      : 0.85 * Math.exp(-16 * age) * Math.sin(2 * Math.PI * (85 * age + 2 * (1 - Math.exp(-45 * age))));
  }
  const mix = pcm((t) => {
    const age = (t % 1) - 0.625;
    const snare =
      age < 0 ? 0 : 0.7 * Math.exp(-31 * age) * (0.6 * Math.sin(2 * Math.PI * 550 * age) + noise());
    // An isolated off-grid thump should not create a cut, nor should a
    // missing kick on the third repetition be filled by the inferred grid.
    return (Math.floor(t) === 2 ? 0 : kick((t % 1) - 0.125)) + snare + kick(t - 2.31);
  });
  const hits = analyzeDrums(mix, 120);
  assert.equal(hits.kick.length, 3);
  assert.equal(hits.snare.length, 4);
  for (const [i, t] of [0.125, 1.125, 3.125].entries()) assert.ok(Math.abs(t - hits.kick[i]) < 0.008);
  hits.snare.forEach((t, i) => assert.ok(Math.abs(t - i - 0.625) < 0.008));
  assert.deepEqual(
    analyzeDrums(
      mix.map((x) => x * 0.003),
      120,
    ),
    none,
  );
});

test("the media clock drives a single pulse per hit through seeking, frame drops and pauses", () => {
  const sample = (t) => drumMotion("revision", t, 1);
  const kick = maps.revision.kick[0],
    snare = maps.revision.snare[0];
  assert.equal(sample(snare - 0.001).attack, 0);
  assert.equal(sample(snare).snare, 1);
  assert.equal(sample(snare).kick, 0);
  assert.equal(sample(kick).snare, 0);
  assert.equal(sample(kick).kick, 1);
  assert.equal(sample(kick + 0.032).kick, 1);
  assert.equal(sample(kick).jumpHeight, 0);
  assert.equal(sample(kick).landing, 1);
  for (const t of [...maps.revision.kick, ...maps.revision.snare]) {
    assert.equal(sample(t + 1 / 30).jumpHeight, 0);
    assert.equal(sample(t + 2 / 30).jumpHeight, 0);
  }
  assert.ok(sample((kick + snare) / 2).jumpHeight > 0.25);
  assert.ok(sample(kick + 0.12).kick < 0.5);
  assert.equal(sample(kick + 0.35).attack, 0);
  assert.equal(sample(kick + 0.35).bass, 0.2);
  const early = sample(kick + 0.04);
  assert.equal(sample(20).jumpHeight, 0);
  assert.deepEqual(sample(kick + 0.04), early);
  assert.deepEqual(sample(kick + 0.04), early);
  assert.equal(drumMotion("melody", kick), null);
});

test("Lily hour lands on one pad per distinct drum onset, even after scrubbing", () => {
  for (const [source, map] of Object.entries(maps)) {
    const hits = [...new Set([...map.kick, ...map.snare])].sort((a, b) => a - b);
    assert.equal(drumMotion(source, 0).footing, 0);
    assert.equal(drumMotion(source, 20).footing, hits.length);
    for (const [index, t] of hits.entries()) {
      const takeoff = drumMotion(source, t - 0.05);
      assert.ok(takeoff.footing > index && takeoff.footing < index + 1);
      assert.ok(takeoff.jumpHeight > 0);
      assert.equal(drumMotion(source, t).footing, index + 1);
      assert.equal(drumMotion(source, t + 0.064).footing, index + 1);
    }
  }
});

test("snap changes the shot times while preserving manual edits, order and quiet gaps", () => {
  const source = "revision";
  assert.deepEqual(shotCuts({ source }, 20), [5.148, 11.048]);
  assert.deepEqual(shotCuts({ source, snapTo: "snare" }, 20), [5.148, 11.048]);
  assert.deepEqual(shotCuts({ source, snapTo: "kick" }, 20), [5.392, 11.292]);
  assert.deepEqual(shotCuts({ source, snapTo: "free", cutTimes: [4.98, 10.8] }, 20), [4.98, 10.8]);
  for (const snapTo of ["kick", "snare", "both"]) {
    const [a, b] = shotCuts({ source, snapTo, cutTimes: [5.05, 5.22] }, 20);
    assert.ok(a >= 0.15 && b - a >= 0.15 && b <= 19.85);
  }
  assert.equal(snapDrum("melody", 4.5), 4.5);
  assert.equal(snapDrum(source, 6.3, "snare", 6.25, 6.35), 6.3);
  const score = suggestScore(Array(160).fill(1), source, 20);
  assert.ok(validScore(score));
  assert.deepEqual(
    score.map((c) => +(c.at * 20).toFixed(3)),
    [0, 5.148, 10.068, 15.968],
  );
});
