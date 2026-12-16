import { sketches } from "./demo-catalog.mjs";

// Small original arrangements rendered only when a public demo take is requested.
// Every version uses the same tempo, voicing and per-layer random seed.
// Integrated LUFS measured before the final fader, in catalog/take order.
// Keep comparisons close to the four Side Street openings, including exports.
const loudness = [
  [-15.9, -17.2, -17.6],
  [-17.2, -17.1],
  [-12.9, -15.1, -17.3, -17.5],
  [-17.9, -17.6, -17.2],
  [-15.8, -16.8, -16.7],
  [-16.9, -16.7],
  [-15.6, -15.8, -16.8, -17.3],
  [-17.6, -17.3],
];
const rate = 24000,
  tau = 2 * Math.PI;
const sine = Float32Array.from({ length: 8192 }, (_, i) =>
  Math.sin((tau * i) / 8192),
);
const sin = (cycles) => sine[Math.floor(cycles * 8192) & 8191];
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const timbres = {
  keys: [1, 0.25, 0.09, 0.045],
  bell: [1, 0.27, 0.11, 0.11, 0.06],
  guitar: [1, 0.65, 0.38, 0.14, 0.21, 0.15, 0.06, 0.035],
  steel: [1, 0.24, 0.09, 0.04],
  bass: [1, 0.23, 0.12],
  organ: [1, 0.65, 0.25, 0.16, 0.12],
  pluck: [1, 0.33, 0.21, 0.12, 0.1, 0.05],
};
function wave(partials) {
  const buffer = new Float32Array(sine.length);
  for (let i = 0; i < buffer.length; i++)
    for (const [n, a] of partials.entries())
      buffer[i] += a * sin(((n + 1) * i) / buffer.length);
  return buffer;
}
const tables = Object.fromEntries(
  Object.entries(timbres).map(([k, v]) => [k, wave(v)]),
);

export function bounceSketch(
  index,
  takeIndex = sketches[index].takes.length - 1,
) {
  const song = sketches[index],
    { root, chords, melody, bpm, album } = song;
  const { layers } = song.takes[takeIndex];
  const country = album === 1,
    house = album === 2,
    beat = 60 / bpm;
  const length = Math.round(rate * beat * 32);
  const left = new Float32Array(length),
    right = new Float32Array(length);
  function hit(at, seconds, level, pan, render, fade = 0.004) {
    const start = Math.round(at * beat * rate),
      count = Math.round(seconds * rate);
    const l = level * Math.sqrt(1 - pan),
      r = level * Math.sqrt(1 + pan);
    for (let j = 0; j < count && start + j < length; j++) {
      const sample =
        render(j / rate) *
        Math.min(1, j / (fade * rate), (count - j) / Math.min(1000, count / 3));
      left[start + j] += sample * l;
      right[start + j] += sample * r;
    }
  }
  function note(at, midi, beats, kind, level, pan = 0, slide = 0) {
    const table = tables[kind],
      pitch = hz(midi);
    const decay = {
      keys: 2.6,
      bell: 4.2,
      guitar: 3.5,
      steel: 1.7,
      bass: 2,
      organ: 1.4,
      pluck: 6.5,
    }[kind];
    const slideAmount = slide ? (1 - 2 ** (-slide / 12)) * pitch * 0.062 : 0;
    const sustain = Math.exp(-decay / rate),
      darken = Math.exp(-6 / rate);
    let gain = 1,
      brightness = 1;
    hit(
      at,
      beat * beats,
      level,
      pan,
      (t) => {
        let phase = pitch * t;
        if (slide) phase -= slideAmount * (1 - Math.exp(-t / 0.062));
        if (kind === "steel") phase += 0.042 * sin(t * 5.1);
        const tone = table[Math.floor(phase * 8192) & 8191];
        const fundamental = sin(phase);
        const body =
          fundamental + (tone - fundamental) * (0.27 + 0.73 * brightness);
        const color =
          kind === "bell"
            ? 0.15 * sin(phase * 3.52) * brightness
            : kind === "keys"
              ? 0.19 * sin(phase * 1.002)
              : 0;
        gain *= sustain;
        brightness *= darken;
        return gain * (body + color);
      },
      kind === "steel" ? 0.048 : kind === "guitar" ? 0.0014 : 0.004,
    );
  }
  function kit(at, voice, amp, pan = 0) {
    let seed = 3419 + index * 55 + Math.round(at * 100),
      prior = 0;
    const kick = voice === "kick",
      snare = voice === "snare",
      open = voice === "open";
    hit(
      at,
      kick ? 0.42 : snare ? 0.22 : open ? 0.25 : 0.085,
      amp,
      pan,
      (t) => {
        if (kick)
          return (
            sin((house ? 49 : 55) * t + 2.4 * (1 - Math.exp(-36 * t))) *
            Math.exp(-10 * t)
          );
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = seed / 2147483648 - 1,
          diff = noise - prior;
        prior = noise;
        if (snare)
          return (
            ((country ? 0.8 : 1) * noise +
              (country ? 0.23 : 0.5) * sin(188 * t)) *
            Math.exp(-(country ? 15 : 23) * t)
          );
        return diff * Math.exp(-(open ? 18 : 56) * t);
      },
      0.0009,
    );
  }
  for (let bar = 0; bar < 8; bar++) {
    const start = bar * 4,
      degree = chords[bar % 4],
      base = root + degree;
    const major = country ? degree !== -3 : [3, 8, 10, -4, -2].includes(degree);
    const third = major ? 4 : 3;
    const kicks = country
      ? [0, 2]
      : house
        ? index === 7
          ? [0, 1.75, 2.5]
          : [0, 1, 2, 3]
        : [
            [0, 1.75, 2.5],
            [0, 0.75, 2.5, 3.25],
            [0, 1.5, 3.25],
          ][index];
    if (layers.includes("chords")) {
      if (country) {
        // Alternating downstrokes and lighter, reversed upstrokes.
        const strings = [0, 7, 12, 12 + third, 19];
        for (const step of [0, 1, 1.65, 2.65, 3, 3.65]) {
          const up = step % 1 !== 0;
          const notes = up ? strings.slice(2).reverse() : strings;
          notes.forEach((n, i) =>
            note(
              start + step + i * 0.019,
              base + n,
              up ? 0.46 : 1.22,
              "guitar",
              up ? 0.036 : 0.059,
              (i - 2) * 0.2,
            ),
          );
        }
      } else if (house) {
        for (const step of index === 6 ? [0, 2] : [0.5, 1.5, 2.5, 3.5]) {
          [0, third, 7, major ? 11 : 10].forEach((n, i) =>
            note(
              start + step,
              base + 12 + n,
              index === 6 ? 1.95 : 0.44,
              "organ",
              0.043,
              (i - 1.5) * 0.28,
            ),
          );
        }
      } else {
        [0, third, 7, major ? 11 : 10].forEach((n, i) =>
          note(
            start + i * 0.022,
            base + n + 12,
            3.85,
            "keys",
            0.072,
            (i - 1) * 0.22,
          ),
        );
      }
    }
    if (layers.includes("drums")) {
      for (const step of kicks)
        kit(start + step, "kick", country ? 0.23 : 0.43);
      for (const step of index === 2 ? [2] : [1, 3])
        kit(
          start + step + (house ? 0 : 0.026),
          "snare",
          country ? 0.115 : 0.22,
          -0.05,
        );
      for (let n = 0; n < 8; n++) {
        const swing =
          n % 2 === 0
            ? 0
            : index === 5
              ? 0.15
              : index === 7
                ? 0.085
                : house
                  ? 0
                  : 0.044;
        kit(
          start + n / 2 + swing,
          n % 2 === 1 && house ? "open" : "hat",
          n % 2 === 1 ? 0.059 : 0.025,
          n % 2 === 1 ? 0.32 : -0.28,
        );
      }
      if (bar % 4 === 3 && !country)
        for (const step of [3.25, 3.75]) kit(start + step, "hat", 0.06, 0.35);
    }
    if (layers.includes("bass")) {
      const pattern = house ? [0.5, 1.5, 2.5, 3.5] : kicks;
      pattern.forEach((step, i) => {
        const midi = base - 12 + (country && i === 1 ? 7 : 0);
        note(
          start + step,
          midi,
          country ? 1.54 : house ? 0.47 : 0.83,
          "bass",
          0.18,
          0,
          index === 2 ? 3 : 0,
        );
      });
    }
    if (layers.includes("hook")) {
      const steps = country
        ? index === 4
          ? [0.45, 2.5]
          : [0, 0.66, 1, 1.66, 2, 3]
        : index === 6
          ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]
          : index === 2
            ? [0.75, 2.5]
            : [0.5, 1.25, 2.5, 3.5];
      const kind = country
        ? index === 4
          ? "steel"
          : "guitar"
        : house
          ? "pluck"
          : index === 1
            ? "bell"
            : "keys";
      for (const [i, step] of steps.entries()) {
        if (!country && !house && (bar + i + index) % 5 === 0) continue;
        const pitch = root + 12 + melody[(bar * 3 + i) % 8];
        note(
          start + step,
          pitch,
          kind === "steel" ? 1.55 : house ? 0.68 : 1.1,
          kind,
          0.1,
          0.15,
          kind === "steel" ? 2 : 0,
        );
        if (!country) note(start + step + 0.75, pitch, 0.8, kind, 0.026, -0.57);
      }
    }
  }
  // Short stereo reflections and a bounded level across sparse and full takes.
  let power = 0;
  for (let i = 0; i < length; i++) {
    if (i > 1181) {
      left[i] += 0.115 * right[i - 1181];
      right[i] += 0.09 * left[i - 797];
    }
    power += left[i] ** 2 + right[i] ** 2;
  }
  const level = 0.132 / Math.sqrt(power / (2 * length));
  const bytes = new Uint8Array(44 + length * 4),
    v = new DataView(bytes.buffer);
  const put = (i, t) => bytes.set(new TextEncoder().encode(t), i);
  put(0, "RIFF");
  v.setUint32(4, bytes.length - 8, true);
  put(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  put(36, "data");
  v.setUint32(40, length * 4, true);
  const fader = 10 ** ((-18 - loudness[index][takeIndex]) / 20);
  const peaks = Array(160).fill(0);
  for (let i = 0; i < length; i++) {
    const fade = fader * Math.min(1, (length - i) / (rate * 0.115));
    const a = 0.92 * Math.tanh(left[i] * level) * fade,
      b = 0.92 * Math.tanh(right[i] * level) * fade;
    v.setInt16(44 + i * 4, Math.round(a * 32767), true);
    v.setInt16(46 + i * 4, Math.round(b * 32767), true);
    const j = Math.floor((i * 160) / length);
    peaks[j] = Math.max(peaks[j], Math.abs(a), Math.abs(b));
  }
  return { bytes, peaks, duration: length / rate };
}
