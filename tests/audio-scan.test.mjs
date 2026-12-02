import assert from "node:assert/strict";
import test from "node:test";
import { analyzeSamples } from "../public/audio-analysis.mjs";
import {
  fileTitle,
  readAudioTags,
  splitMood,
  withMood,
} from "../lib/audio-metadata.mjs";
import { validateImport, scanAudioFile } from "../lib/audio-scan.js";

const rate = 11025;
const synth = (fn) =>
  Float32Array.from({ length: rate * 8 }, (_, i) => fn(i / rate));
test("analyzes the active stereo channel and distinguishes pulse, sustained harmony and silence", () => {
  const quiet = synth(() => 0);
  const pulse = synth(
    (t) => Math.exp(-((t % 0.5) * 44)) * Math.sin(2 * Math.PI * 65 * t),
  );
  const beat = analyzeSamples([quiet, pulse], rate);
  assert.equal(beat.bpm, 120);
  assert.equal(beat.peaks.length, 160);
  assert.equal(beat.mood, "Driving");
  assert.equal(beat.musical_key, "");
  const chord = synth((t) =>
    [130.813, 164.81, 196].reduce(
      (v, f, i) => v + (4 - i) * 0.08 * Math.sin(2 * Math.PI * f * t),
      0,
    ),
  );
  const tonal = analyzeSamples([chord], rate);
  assert.equal(tonal.musical_key, "C major");
  assert.equal(tonal.bpm, null);
  assert.equal(tonal.mood, "Bright");
  const articulated = Float32Array.from(
    chord,
    (sample, i) => sample * (0.18 + 0.82 * Math.exp(-((i / rate) % 0.5) * 12)),
  );
  const groove = analyzeSamples([articulated], rate);
  assert.equal(groove.bpm, 120);
  assert.equal(groove.musical_key, "C major");
  assert.equal(groove.mood, "Bright");
  const slow = synth(
    (t) => Math.exp(-((t % 1) * 44)) * Math.sin(2 * Math.PI * 65 * t),
  );
  assert.equal(analyzeSamples([slow], rate).bpm, 60);
  const silence = analyzeSamples([quiet], rate);
  assert.deepEqual(silence, {
    peaks: Array(160).fill(0),
    bpm: null,
    musical_key: "",
    mood: "",
  });
});

test("extracts title and musical tags from an ID3-tagged export; bounded parsing tolerates damaged tags", () => {
  const frames = Object.entries({
    TIT2: "Unreleased Hook",
    TBPM: "108",
    TKEY: "Fm",
    TMOO: "Dreamy",
  }).map(([key, value]) => {
    const data = Buffer.from("\x03" + value);
    const header = Buffer.alloc(10);
    header.write(key);
    header.writeUInt32BE(data.length, 4);
    return Buffer.concat([header, data]);
  });
  const fields = Buffer.concat(frames);
  const header = Buffer.from([73, 68, 51, 3, 0, 0, 0, 0, 0, fields.length]);
  const bytes = Uint8Array.from(Buffer.concat([header, fields])).buffer;
  assert.deepEqual(readAudioTags(bytes), {
    title: "Unreleased Hook",
    bpm: 108,
    musical_key: "Fm",
    mood: "Dreamy",
  });
  assert.doesNotThrow(() => readAudioTags(bytes.slice(0, 22)));
  assert.equal(fileTitle("New_hook_V2.WAV"), "New hook V2");
  assert.equal(
    withMood("late night, Mood: Old", "Dreamy"),
    "late night, Mood: Dreamy",
  );
  assert.deepEqual(splitMood("Mood: Dreamy, late night"), {
    tags: "late night",
    mood: "Dreamy",
  });
});

test("validates selection, respects cancellation and reuses analysis across save attempts", async (t) => {
  assert.throws(
    () => validateImport(new File(["a"], "film.wav", { type: "video/mp4" })),
    /audio only/,
  );
  assert.throws(() => validateImport(new File(["a"], "image.png")), /MP3/);
  let decodes = 0;
  const old = globalThis.OfflineAudioContext;
  globalThis.OfflineAudioContext = class {
    async decodeAudioData() {
      decodes++;
      return {
        duration: 1,
        numberOfChannels: 1,
        sampleRate: rate,
        getChannelData: () => new Float32Array(rate),
      };
    }
  };
  t.after(() => {
    if (old) globalThis.OfflineAudioContext = old;
    else delete globalThis.OfflineAudioContext;
  });
  const file = new File(["a"], "Snare.wav", { type: "audio/wav" });
  const progress = [];
  assert.equal(
    (
      await scanAudioFile(file, {
        onProgress: (event) => progress.push(event.progress),
      })
    ).title,
    "Snare",
  );
  assert.equal(progress.at(-1), 1);
  assert.equal((await scanAudioFile(file)).duration, 1);
  assert.equal(decodes, 1);
  await assert.rejects(scanAudioFile(file, { signal: AbortSignal.abort() }), {
    name: "AbortError",
  });
});
