// An original eight-bar synth sketch. Both mixes share the arrangement so a
// listener can compare the bass and percussion at the same musical position.
const rate = 22050;
const beat = 60 / 108;
const tau = 2 * Math.PI;
const roots = [41, 37, 44, 39];
const frequency = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
export function demoWav(revised) {
  const length = Math.round(32 * beat * rate);
  const bytes = Buffer.alloc(44 + 2 * length);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(length * 2, 40);
  let seed = 9,
    previousNoise = 0;
  const pulse = (at, decay) => Math.min(1, at * 350) * Math.exp(-at * decay);
  for (let i = 0; i < length; i++) {
    const time = i / rate,
      step = Math.floor((time / beat) * 4),
      pos = step % 16;
    const sub = time - (step * beat) / 4,
      sinceBeat = time % beat,
      bar = Math.floor(step / 16);
    const root = roots[bar % roots.length],
      chord = frequency(root + 24);
    const kick =
      pos < 2 || pos === 10 || pos === 11
        ? 0.62 *
          pulse(((pos % 2) * beat) / 4 + sub, 13) *
          Math.sin(
            tau *
              (53 * (((pos % 2) * beat) / 4 + sub) +
                1.4 * (1 - Math.exp(-38 * (((pos % 2) * beat) / 4 + sub)))),
          )
        : 0;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1,
      bright = noise - previousNoise;
    previousNoise = noise;
    const snare =
      Math.floor(step / 4) % 2 === 1
        ? 0.22 *
          pulse(sinceBeat, 24) *
          (noise + 0.5 * Math.sin(tau * 185 * sinceBeat))
        : 0;
    const hats =
      pos % 2 === 0 || (revised && pos >= 14)
        ? (pos % 4 === 2 ? 0.085 : 0.046) * pulse(sub, 65) * bright
        : 0;
    const bass =
      0.18 *
      (revised ? 1.7 : 0.65) *
      pulse(sinceBeat, 4) *
      Math.sin(tau * frequency(root) * sinceBeat);
    const eighth = Math.floor(step / 2),
      at = time % (beat / 2);
    const note = [0, 7, 12, 3, 10, 7, 3, 7][eighth % 8];
    const melodicPhase = tau * frequency(root + 12 + note) * at;
    const keys =
      0.14 *
      pulse(at, 8) *
      (Math.sin(melodicPhase) + 0.26 * Math.sin(melodicPhase * 2));
    const swell =
      0.045 *
      Math.min(1, (time % (beat * 4)) * 4) *
      (Math.sin(tau * chord * time) + Math.sin(tau * chord * 1.1892 * time));
    const fade = Math.min(1, (length - i) / (rate * 0.08));
    bytes.writeInt16LE(
      Math.round(
        28500 * Math.tanh(kick + snare + hats + bass + keys + swell) * fade,
      ),
      44 + i * 2,
    );
  }
  return bytes;
}
