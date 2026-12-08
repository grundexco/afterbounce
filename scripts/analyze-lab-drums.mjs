// Rebuild the timing data only when the two published drum excerpts change.
// Run from the repo root with node scripts/analyze-lab-drums.mjs.
import { readFileSync, writeFileSync } from "node:fs";
import { dataChunk } from "./qa-pcm.cjs";
import { pathToFileURL } from "node:url";

const rate = 32000;
const hop = 128; // 4 ms

// Centered windows keep the filters from delaying the measured attack.
function average(pcm, width) {
  const result = new Float32Array(pcm.length);
  let sum = 0;
  for (let i = -width / 2; i < pcm.length; i++) {
    sum += (pcm[i + width / 2] ?? 0) - (pcm[i - width / 2] ?? 0);
    if (i >= 0) result[i] = sum / width;
  }
  return result;
}

// Compare 16 ms of signal on either side of the candidate, ignoring the
// 4 ms in the middle. A loud sustained note has almost no positive rise.
function rises(a, b) {
  const power = new Float64Array(Math.floor(a.length / hop) + 1);
  for (let i = 1; i < power.length; i++) {
    let sum = 0;
    for (let j = (i - 1) * hop; j < i * hop; j++) sum += (a[j] - b[j]) ** 2;
    power[i] = power[i - 1] + sum / (hop * 4);
  }
  const delta = [];
  for (let i = 4; i + 5 < power.length; i++) {
    delta[i] = Math.max(0, Math.sqrt(power[i + 5] - power[i + 1]) - Math.sqrt(power[i] - power[i - 4]));
  }
  return delta;
}

function peaks(signal) {
  // Gate each band relative to its loudest attack and keep one event per tail.
  const threshold = Math.max(0.025, Math.max(...signal.slice(4)) * 0.46);
  const times = [];
  for (let i = 4; i < signal.length; i++) {
    if (signal[i] < threshold) continue;
    const start = Math.max(4, i - 20);
    const window = signal.slice(start, i + 21);
    if (window.indexOf(Math.max(...window)) === i - start) times.push(((i + 1) * hop) / rate);
  }
  return times;
}

export function analyzeDrums(pcm, bpm) {
  // Kick body vs sub, and snare body coincident with a noisy top.
  // A hat alone lacks the snare body. A held 808 lacks the kick attack.
  const low = average(pcm, 212);
  const body = average(pcm, 48);
  const upper = average(pcm, 16);
  const thud = rises(body, low);
  const crack = rises(upper, body);
  const air = rises(pcm, upper);
  const kick = peaks(thud);
  const snare = peaks(crack.map((v, i) => Math.min(v, air[i])));
  // Infer the phase independently for each edit. The grid validates detections,
  // never fills empty beats or moves a played hit to a metronome tick.
  const step = 60 / bpm / 4;
  let x = 0,
    y = 0;
  for (const t of [...kick, ...snare]) {
    x += Math.cos((2 * Math.PI * t) / step);
    y += Math.sin((2 * Math.PI * t) / step);
  }
  const phase = Math.atan2(y, x) / (2 * Math.PI);
  const onGrid = (t) => Math.abs(t / step - phase - Math.round(t / step - phase)) * step <= 0.035;
  const kicks = kick.filter(onGrid);
  // A layered kick and snare can peak one analysis frame apart. Give the
  // shared cut a single timestamp so it cannot fire twice.
  const snares = snare.filter(onGrid).map((t) => kicks.find((k) => Math.abs(k - t) < 0.012) ?? t);
  return { kick: kicks, snare: snares };
}

export function publishedDrums() {
  const maps = {};
  for (const [source, name] of [
    ["original", "drum-arrangement"],
    ["revision", "final-master"],
  ]) {
    const bytes = readFileSync(new URL("../samples/" + name + ".wav", import.meta.url));
    if (
      bytes.readUInt16LE(20) !== 1 ||
      bytes.readUInt16LE(22) !== 2 ||
      bytes.readUInt32LE(24) !== rate ||
      bytes.readUInt16LE(34) !== 16
    )
      throw new Error("Expected the 32 kHz stereo PCM16 Lab excerpt.");
    const { offset, size } = dataChunk(bytes);
    const mono = new Float32Array(size / 4);
    for (let i = 0; i < mono.length; i++) {
      const pos = offset + i * 4;
      mono[i] = (bytes.readInt16LE(pos) + bytes.readInt16LE(pos + 2)) / 65536;
    }
    maps[source] = analyzeDrums(mono, 61);
  }
  return maps;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  writeFileSync("app/lab/drum-hits.json", JSON.stringify(publishedDrums()) + "\n");
