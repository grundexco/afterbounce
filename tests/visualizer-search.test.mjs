import assert from "node:assert/strict";
import test from "node:test";
import { matchVisualizerQuery, normalizeLookText } from "../lib/visualizer-search.mjs";

test("saved looks match words across the name, preset and source, including the exact mix number", () => {
  const look = { text: normalizeLookText("Étude Halation · 9:16 · Bounce 10 · Earlier mix"), mixNumber: 10 };
  assert.ok(matchVisualizerQuery("  earlier ÉTUDE halation mix 10 ")(look));
  assert.ok(matchVisualizerQuery("9:16")(look));
  assert.ok(matchVisualizerQuery(" ")(look));
  assert.equal(matchVisualizerQuery("mix 1")(look), false);
  assert.equal(matchVisualizerQuery("mix 16")(look), false);
  assert.equal(matchVisualizerQuery("etude current")(look), false);
});
