import test from "node:test";
import assert from "node:assert/strict";
import { drawLabLook } from "../app/lab/look-renderer.mjs";
import { material } from "../app/lab/look-tools.mjs";
import { worlds } from "../app/lab/worlds.mjs";

const posterIds = [
  ...Array.from({ length: 14 }, (_, index) => index + 1),
  ...worlds.map((world) => world.id),
];

const sizes = [
  [450, 800],
  [640, 640],
  [800, 450],
];
const track = {
  title: "Northbound after the last train",
  artist: "Michelangelo & The Long Midnight Orchestra",
  bpm: 123,
  key: "D♭ minor",
  progress: 0.46,
  peaks: [0.1, 0.6, 0.9, 0.28, 0.03],
  history: [0.08, 0.15, 0.24],
};
const hit = {
  bass: 0.92,
  mid: 0.63,
  treble: 0.75,
  attack: 0.97,
  wave: Uint8Array.from([128, 221, 36, 74, 129, 201, 64, 127]),
};

// Capture drawing operations in Node without depending on native canvas binaries.
function draw(look, options = {}, [width, height] = sizes[0]) {
  const text = [],
    state = [];
  let sum = 0;
  function record(...args) {
    for (const arg of args) {
      // Keep the order of the vertices. Symmetric motion can preserve their sum.
      if (typeof arg === "number") {
        assert.ok(Number.isFinite(arg), "Invalid coordinate on look " + look);
        sum = (Math.imul(sum, 31) + Math.round(arg * 1000)) | 0;
      }
    }
  }
  const target = {
    globalAlpha: 1,
    save() {
      state.push(this.globalAlpha);
    },
    restore() {
      assert.ok(state.length);
      this.globalAlpha = state.pop();
    },
    measureText(value) {
      return { width: value.length * Number(this.font.match(/([.\d]+)px/)[1]) * 0.57 };
    },
    fillText(value, ...coords) {
      text.push({ value, font: this.font });
      record(...coords);
    },
    createLinearGradient(...args) {
      record(...args);
      return { addColorStop: record };
    },
    createRadialGradient(...args) {
      record(...args);
      return { addColorStop: record };
    },
  };
  const ctx = new Proxy(target, {
    get(object, key) {
      return key in object ? object[key] : record;
    },
    set(object, key, value) {
      record(value);
      object[key] = value;
      return true;
    },
  });
  drawLabLook(ctx, { look, width, height, ...track, ...options });
  assert.equal(state.length, 0, "Unbalanced canvas state for look " + look);
  assert.ok(Number.isFinite(sum), "Non-finite drawing coordinate for look " + look);
  return { text, sum };
}

test("all posters preserve complete credits and type settings across three aspect ratios", () => {
  for (const look of posterIds) {
    for (const size of sizes) {
      const { text } = draw(look, { ...hit, font: "barlow", accent: "#fc5", paper: "#036" }, size);
      assert.ok(text.every((row) => row.font.includes("AB Barlow")));
      assert.ok(text.some((row) => row.value === track.artist));
      assert.ok(text.some((row) => row.value === "123 BPM / D♭ minor"));
      const joined = text
        .map((row) => row.value)
        .join("")
        .replace(/\s+/g, "");
      assert.ok(
        joined.includes(track.title.toUpperCase().replace(/\s+/g, "")),
        "Missing title on look " + look,
      );
    }
  }
});

test("each live poster responds to a hit, repeats at a paused frame and respects zero intensity", () => {
  for (const look of posterIds) {
    const quiet = draw(look);
    const loud = draw(look, hit);
    assert.notEqual(loud.sum, quiet.sum, "No audio response for look " + look);
    assert.deepEqual(draw(look, hit), loud, "Non-repeatable frame for look " + look);
    assert.deepEqual(draw(look, { ...hit, intensity: 0 }), draw(look, { intensity: 0 }));
    assert.notEqual(draw(look, { ...hit, reducedMotion: true }).sum, loud.sum);
  }
});

test("the CRT traces the live signal and the frog rests when motion is disabled", () => {
  const wave = hit.wave;
  assert.notEqual(draw(9, { wave }).sum, draw(9).sum);
  assert.deepEqual(draw(9, { wave, intensity: 0 }), draw(9, { intensity: 0 }));
  const travel = { footing: 1.5, jumpHeight: 0.7 };
  assert.notEqual(draw(66, travel).sum, draw(66).sum);
  for (const stop of [{ reducedMotion: true }, { intensity: 0 }]) {
    assert.deepEqual(draw(66, { ...travel, ...stop }), draw(66, stop));
  }
});

test("missing credits and an empty analyzer do not invent track details", () => {
  for (const look of posterIds) {
    const empty = { title: "", artist: "", bpm: null, key: "", wave: [], history: [], peaks: [] };
    assert.deepEqual(draw(look, empty).text, []);
  }
});

test("photo material uses a centered crop without stretching tall or wide shots", () => {
  const calls = [];
  const ctx = {
    drawImage(image, ...dimensions) {
      calls.push(dimensions);
    },
  };
  assert.equal(material(ctx, null, 0, 0, 48, 48), false);
  material(ctx, { width: 200, height: 400 }, 0, 0, 48, 48);
  material(ctx, { naturalWidth: 400, naturalHeight: 200 }, 0, 0, 48, 48);
  assert.deepEqual(calls, [
    [0, 100, 200, 200, 0, 0, 48, 48],
    [100, 0, 200, 200, 0, 0, 48, 48],
  ]);
});
