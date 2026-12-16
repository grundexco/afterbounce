import { spectrum } from "../public/audio-analysis.mjs";
import { createResponse } from "./audio-response.mjs";

// Read the same audio window for a given video timestamp, even on a slow laptop.
// Use the Web Audio analyser defaults for the dB scale and the preview envelope.
export function clipSignal(buffer, dynamic) {
  const size = 2048;
  const window = Float32Array.from({ length: size }, (_, i) => {
    const phase = (2 * Math.PI * i) / size;
    return 0.42 - 0.5 * Math.cos(phase) + 0.08 * Math.cos(2 * phase);
  });
  const source = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  const samples = new Float32Array(size),
    real = new Float32Array(size),
    imag = new Float32Array(size);
  const timeData = new Uint8Array(size),
    frequencyData = new Uint8Array(size / 2);
  const envelope = createResponse(buffer.sampleRate, size);
  return (at, elapsed) => {
    for (let i = 0; i < size; i++) {
      const j = at + i - size / 2;
      let sample = 0;
      if (j >= 0 && j < buffer.length)
        for (const channel of source) sample += channel[j] / source.length;
      samples[i] = sample;
      timeData[i] = Math.min(255, Math.max(0, 128 + 128 * sample));
    }
    spectrum(samples, 0, window, real, imag);
    for (let i = 0; i < frequencyData.length; i++) {
      const db = 20 * Math.log10(real[i] / size);
      frequencyData[i] = Math.max(0, Math.min(255, (255 * (db + 100)) / 70));
    }
    return {
      timeData,
      frequencyData,
      response: dynamic
        ? envelope(frequencyData, timeData, elapsed)
        : undefined,
    };
  };
}
