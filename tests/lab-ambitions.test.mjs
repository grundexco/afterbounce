import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  cueIndex,
  cueUrl,
  insertCue,
  insertEvent,
  openingScore,
  readInstrument,
  nearestPoint,
  suggestScore,
  validCuts,
  validScore,
  validStroke,
  validTake,
} from "../app/lab/ambition-score.mjs";
import { cueMatrix, paintCueCode } from "../app/lab/ambition-print.mjs";
import { drawAmbitionOverlay } from "../app/lab/ambition-render.mjs";

test("director recalls the correct scene on a boundary or after seeking back", () => {
  const score = insertCue(openingScore, 0.72, 3);
  assert.equal(validScore(score), true);
  assert.deepEqual(
    score.map((c) => c.at),
    [0, 0.25, 0.5, 0.72, 0.8],
  );
  assert.deepEqual(
    [0, 0.5, 0.72, 1, 0.4].map((t) => cueIndex(score, t)),
    [0, 2, 3, 4, 1],
  );
  assert.equal(insertCue(score, 0.721, 3), score);
  assert.equal(insertCue(score, 1, 3), score);
  assert.equal(insertCue(score, 0.3, 99), score);
  assert.equal(validScore([null]), false);
  assert.equal(validScore([{ at: 0.2, pad: 2 }]), false);
  const full = [0.13, 0.18, 0.33].reduce((s, t) => insertCue(s, t, 1), score);
  assert.equal(insertCue(full, 0.94, 1), full);
});

test("pad recorder prunes later hits on punch-in and bounds stored material", () => {
  const hit = (at) => ({ at, pad: 1, gain: 0.53 });
  const punched = insertEvent([hit(0.05), hit(0.25), hit(0.52)], hit(0.21));
  assert.deepEqual(punched, [hit(0.05), hit(0.21)]);
  assert.equal(validTake(punched), true);
  assert.equal(validTake([null]), false);
  assert.equal(validTake([hit(0.4), hit(0.2)]), false);
  assert.equal(validTake([{ ...hit(0.4), gain: 1.01 }]), false);
  assert.equal(validTake([hit(NaN)]), false);
  assert.equal(insertEvent(Array(320).fill(hit(0)), hit(0.3)).length, 320);
  assert.equal(validTake(Array(321).fill(hit(0))), false);
});

test("instrument import whitelists data and never imports a URL or executable", () => {
  const file = {
    format: "afterbounce-instrument-1",
    name: "Silver",
    credit: "Studio",
    pad: 2,
    signal: "treble",
    gain: 0.9,
  };
  assert.deepEqual(readInstrument({ ...file, src: "unknown", script: "untrusted" }), file);
  for (const fields of [
    { pad: -1 },
    { credit: " " },
    { gain: Infinity },
    { signal: "prototype" },
    { signal: ["bass"] },
    { name: "a".repeat(46) },
  ])
    assert.equal(readInstrument({ ...file, ...fields }), null);
  assert.equal(readInstrument(null), null);
});

test("drawn strokes require two or more bounded 2D points", () => {
  assert.equal(
    validStroke([
      [0, 0.5],
      [0.35, 1],
      [1, 0.2],
    ]),
    true,
  );
  for (const s of [
    null,
    [[0, 1]],
    [
      [0, 1],
      [1, 2],
    ],
    [
      [0, 1],
      ["1", 0.5],
    ],
    Array(257).fill([0.1, 0.2]),
  ])
    assert.equal(validStroke(s), false);
});

test("printed code matches the independently decoded public cue and includes a white quiet zone", () => {
  const link = cueUrl("https://afterbounce.vercel.app", 42, 12.341);
  assert.equal(link, "https://afterbounce.vercel.app/lab?idea=42&t=12.34");
  const matrix = cueMatrix(link);
  assert.equal(matrix.length, 33);
  assert.ok(matrix.every((row) => row.length === 33 && row.every((cell) => typeof cell === "boolean")));
  const bytes = matrix.map((row) => row.map(Number).join("")).join("\n");
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    "236d486be4a0db09b8961067c93614c489ca7e9466d47357ee31233c715226ea",
  );
  const blocks = [];
  paintCueCode(
    {
      fillRect(...rect) {
        blocks.push([this.fillStyle, ...rect]);
      },
    },
    matrix,
    0,
    0,
    4,
  );
  assert.deepEqual(blocks[0], ["#fff", 0, 0, 164, 164]);
  assert.deepEqual(blocks[1], ["#000", 16, 16, 4, 4]);
  assert.ok(blocks.slice(1).every(([, x, y]) => x >= 16 && x <= 144 && y >= 16 && y <= 144));
  assert.equal(cueMatrix("a".repeat(79)), null);
  assert.equal(cueMatrix("é".repeat(40)), null);
});

test("instrument responds to the assigned signal and softens movement in reduced motion", () => {
  function radius(signal, frame) {
    const rings = [];
    const ctx = {
      save() {},
      restore() {},
      translate() {},
      beginPath() {},
      stroke() {},
      arc(x, y, r) {
        rings.push(r);
      },
    };
    drawAmbitionOverlay(
      ctx,
      { width: 450, height: 800, bass: 0, attack: 1, treble: 0.45, ...frame },
      { ambitionGain: 1, ambitionSignal: signal },
      40,
    );
    assert.equal(rings.length, 7);
    return rings[0];
  }
  assert.ok(radius("attack") > radius("treble"));
  assert.ok(radius("treble") > radius("bass"));
  assert.ok(radius("attack", { reducedMotion: true }) < radius("treble"));
});

test("director suggestions use peak rises without changing the opening scene", () => {
  const peaks = Array(100).fill(0.2);
  peaks[19] = 0.65;
  peaks[53] = 0.78;
  peaks[84] = 1;
  const cues = suggestScore(peaks);
  assert.equal(validScore(cues), true);
  assert.deepEqual(
    cues.map((c) => c.at),
    [0, 0.19, 0.53, 0.84],
  );
  assert.deepEqual(suggestScore(Array(100).fill(0)), openingScore);
  assert.equal(suggestScore(null), openingScore);
});

test("the film preserves three visible shots and the drawing focus follows the closest point", () => {
  assert.equal(validCuts([0.22, 0.89]), true);
  for (const v of [null, [0, 0.4], [0.4, 0.41], [0.5, 1], [0.4, 0.6, 0.8], [0.32, NaN]])
    assert.equal(validCuts(v), false);
  const stroke = [
    [0, 0],
    [0.33, 0.45],
    [0.78, 0.86],
    [1, 0.1],
  ];
  assert.equal(nearestPoint(stroke, [0.79, 0.87]), 2 / 3);
  assert.equal(nearestPoint(stroke, [0.05, 0.01]), 0);
});
