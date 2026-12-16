import { test } from "node:test";
import assert from "node:assert/strict";
import { clipSignal } from "../lib/clip-signal.mjs";

test("offline video responds to the selected passage and ignores samples beyond the source", () => {
  const sampleRate = 48000,
    pcm = Float32Array.from({ length: sampleRate }, (_, i) =>
      i < 24000 ? 0 : 0.52 * Math.sin((2 * Math.PI * 95 * i) / sampleRate),
    );
  const frame = clipSignal(
    {
      length: pcm.length,
      numberOfChannels: 1,
      sampleRate,
      getChannelData: () => pcm,
    },
    true,
  );
  assert.equal(frame(4000, 0).response.bass, 0);
  const active = frame(30000, 1 / 30);
  assert.ok(active.response.bass > active.response.treble);
  assert.ok(active.frequencyData[4] > 200);
  assert.ok(frame(50000, 2 / 30).timeData.every((v) => v === 128));
});
