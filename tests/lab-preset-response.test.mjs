import test from "node:test";
import assert from "node:assert/strict";
import { presetResponse } from "../app/lab/preset-response.mjs";
import { revisions } from "../app/lab/worlds.mjs";
import { initialConfig, cleanReviews } from "../app/lab/lab-core.mjs";

const spectrum = (volume) => new Uint8Array(1024).fill(volume);
test("a hit produces one complete jump, then a landing even under sustained sound", () => {
  const sample = presetResponse();
  assert.equal(sample(spectrum(0), 0, 0).impact, 0);
  const onset = sample(spectrum(204), 0.05, 0.9);
  assert.ok(onset.impact > 0.8);
  assert.equal(onset.jumpHeight, 0);
  const top = sample(spectrum(204), 0.215, 0.9);
  assert.ok(top.jumpHeight > 0.95);
  const landing = sample(spectrum(204), 0.38, 0.9);
  assert.equal(landing.jumpHeight, 0);
  assert.ok(landing.landing > 0.95);
  assert.ok(landing.impact < 0.1);
  assert.equal(sample(spectrum(204), 0.51, 0.9).jumpHeight, 0);
  assert.equal(sample(spectrum(204), 0.56, 0.9).landing, 0);
});
test("quiet inputs, pause and seeking do not create extra hits", () => {
  const sample = presetResponse();
  const first = sample(spectrum(250), 1, 0.96);
  assert.equal(first.impact, 0);
  sample(spectrum(0), 1.03, 0);
  assert.equal(sample(spectrum(211), 1.06, 0).impact, 0);
  sample(spectrum(0), 1.1, 0);
  const strike = sample(spectrum(234), 1.15, 0.93);
  assert.ok(strike.impact > 0.8);
  assert.deepEqual(sample(spectrum(234), 1.15, 0.93), strike);
  assert.equal(sample(spectrum(220), 0.7, 0.9).impact, 0);
  assert.equal(sample(spectrum(234), 7, 0.91).jumpHeight, 0);
});
test("frequency bands separate low notes and upper harmonics", () => {
  const bins = spectrum(0);
  bins.fill(250, 1, 20);
  const sample = presetResponse();
  const { bands } = sample(bins, 0, 0.9);
  assert.equal(bands.length, 24);
  assert.ok(bands[0] > 0.9);
  assert.equal(bands[23], 0);
  bins.fill(0);
  bins.fill(250, 480, 670);
  const next = sample(bins, 0.1, 0.9);
  assert.ok(next.bands[23] > 0.9);
  assert.equal(next.bands[0], 0);
});
test("the revised collection keeps original ID ownership and default typography", () => {
  assert.equal(new Set(revisions).size, 20);
  for (const id of revisions) {
    assert.equal(initialConfig(id).look, id);
    assert.equal(initialConfig(id).intensity, 0.85);
    const row = { [id]: { vote: "Keep", note: "Feedback on " + id } };
    assert.deepEqual(cleanReviews(row), row);
  }
  assert.equal(initialConfig(14).font, "silkscreen");
  assert.equal(initialConfig(10).font, "anton");
});
