// Original guest tracks rendered on demand in the public audio route.
export const sketches = [
  {
    title: "Window Seat",
    key: "D minor",
    bpm: 94,
    root: 50,
    chords: [0, 8, 3, 10],
    melody: [0, 7, 10, 14, 12, 7, 5, 3],
    tag: "Dusty keys",
  },
  {
    title: "Out of Focus",
    key: "F minor",
    bpm: 112,
    root: 53,
    chords: [0, 5, 8, 7],
    melody: [15, 12, 7, 5, 10, 7, 3, 0],
    tag: "House",
  },
  {
    title: "Blue Hour",
    key: "E minor",
    bpm: 80,
    root: 52,
    chords: [0, 3, 8, 5],
    melody: [7, 10, 14, 15, 19, 17, 10, 5],
    tag: "Half time",
  },
  {
    title: "Exit 9",
    key: "A minor",
    bpm: 124,
    root: 57,
    chords: [0, 10, 8, 10],
    melody: [0, 3, 7, 12, 10, 5, 3, 7],
    tag: "Garage",
  },
];
const tau = 2 * Math.PI;
const frequency = (n) => 440 * 2 ** ((n - 69) / 12);
export function bounceSketch(index) {
  const { root, chords, melody, bpm } = sketches[index];
  const rate = 22050,
    beat = 60 / bpm,
    length = Math.round(rate * beat * 32);
  const samples = new Float32Array(length);
  let seed = 193 + index;
  function hit(at, duration, amp, render) {
    const start = Math.round(at * beat * rate),
      n = Math.round(duration * rate);
    for (let j = 0; j < n && start + j < length; j++) {
      const t = j / rate;
      samples[start + j] +=
        amp * Math.min(1, j / 70, (n - j) / 260) * render(t);
    }
  }
  function note(at, midi, seconds, amp, decay, shine) {
    const phase = tau * frequency(midi);
    hit(
      at,
      seconds,
      amp,
      (t) =>
        Math.exp(-decay * t) *
        (Math.sin(phase * t) +
          shine * Math.sin(phase * t * 2.003) * Math.exp(-5 * t)),
    );
  }
  for (let bar = 0; bar < 8; bar++) {
    const offset = bar * 4,
      chord = chords[bar % 4],
      bass = root + chord - 12;
    const third = [3, 8, 10].includes(chord) ? 4 : 3;
    for (const n of [0, third, 7, third === 4 ? 11 : 10]) {
      note(
        offset + (0.035 * n) / 3,
        bass + 12 + n,
        beat * 3.8,
        0.074,
        1.6,
        0.25,
      );
    }
    for (const step of [
      [0, 1.75, 2.5],
      [0, 1, 2, 3],
      [0, 1.5, 3.25],
      [0, 1.5, 2.75],
    ][index]) {
      hit(
        offset + step,
        0.36,
        0.32,
        (t) =>
          Math.sin(tau * (49 * t + 2.1 * (1 - Math.exp(-37 * t)))) *
          Math.exp(-10 * t),
      );
      note(offset + step + 0.08, bass - 12, beat * 0.8, 0.15, 3, 0.34);
    }
    for (let j = 0; j < 8; j++) {
      const snare = index === 2 ? j === 4 : j === 2 || j === 6;
      let prior = 0;
      hit(
        offset + j / 2 + (j % 2 ? 0.038 : 0),
        snare ? 0.2 : 0.09,
        snare ? 0.18 : j % 2 ? 0.06 : 0.026,
        (t) => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const noise = seed / 2147483648 - 1,
            delta = noise - prior;
          prior = noise;
          return (
            (snare ? noise + 0.45 * Math.sin(tau * 191 * t) : delta) *
            Math.exp(-(snare ? 21 : 47) * t)
          );
        },
      );
    }
    for (const [i, step] of [0.5, 1.25, 2.5, 3.5].entries()) {
      if ((bar + i + index) % 5 === 0) continue;
      const pitch = root + 12 + melody[(bar * 3 + i) % 8];
      note(offset + step, pitch, beat * 1.6, 0.105, 3 + index, 0.45);
      note(offset + step + 0.75, pitch, beat, 0.029, 5, 0.25);
    }
  }
  const bytes = new Uint8Array(44 + length * 2),
    v = new DataView(bytes.buffer);
  const put = (i, t) => bytes.set(new TextEncoder().encode(t), i);
  put(0, "RIFF");
  v.setUint32(4, bytes.length - 8, true);
  put(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  put(36, "data");
  v.setUint32(40, length * 2, true);
  const peaks = Array(160).fill(0);
  for (let i = 0; i < length; i++) {
    const sample = Math.max(
      -1,
      Math.min(1, samples[i] * Math.min(1, (length - i) / 3500)),
    );
    v.setInt16(44 + i * 2, Math.round(sample * 32767), true);
    const bar = Math.floor((i * 160) / length);
    peaks[bar] = Math.max(peaks[bar], Math.abs(sample));
  }
  return { bytes, peaks, duration: length / rate };
}
