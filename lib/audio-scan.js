import { audioFile } from "./hosted-validation.mjs";
import { fileTitle, readAudioTags } from "./audio-metadata.mjs";

const cache = new WeakMap();
const rate = 11025;
export function validateImport(file) {
  audioFile({ filename: file.name, size: file.size });
  if (
    file.type &&
    !file.type.startsWith("audio/") &&
    ![
      "application/octet-stream",
      "application/ogg",
      "application/x-ogg",
      "application/mp4",
    ].includes(file.type)
  )
    throw new Error(
      "Choose audio only. Export the soundtrack as a WAV or MP3.",
    );
}

async function runAnalysis(channels, sampleRate, signal, onProgress) {
  if (typeof Worker === "undefined") {
    const { analyzeSamples } = await import("../public/audio-analysis.mjs");
    signal?.throwIfAborted();
    return analyzeSamples(channels, sampleRate, (stage, progress) =>
      onProgress({ stage, progress }),
    );
  }
  const worker = new Worker("/audio-analysis-worker.mjs", { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      const abort = () => reject(signal.reason);
      function settle(callback, value) {
        signal?.removeEventListener("abort", abort);
        callback(value);
      }
      signal?.addEventListener("abort", abort, { once: true });
      worker.onerror = () =>
        settle(
          reject,
          new Error("The audio scan stopped. Try scanning again."),
        );
      worker.onmessage = ({ data }) => {
        if (data.result) settle(resolve, data.result);
        else if (data.error) settle(reject, new Error(data.error));
        else onProgress(data);
      };
      worker.postMessage(
        { channels, rate: sampleRate },
        channels.map((samples) => samples.buffer),
      );
    });
  } finally {
    worker.terminate();
  }
}

export async function scanAudioFile(
  file,
  { signal, onProgress = () => {} } = {},
) {
  signal?.throwIfAborted();
  if (cache.has(file)) return cache.get(file);
  validateImport(file);
  onProgress({ stage: "Reading file tags", progress: 0.08 });
  const bytes = await file.arrayBuffer();
  signal?.throwIfAborted();
  const tags = readAudioTags(bytes);
  if (tags.hasVideo)
    throw new Error("Choose an audio-only export of this file.");
  onProgress({ stage: "Decoding audio", progress: 0.22 });
  let audio;
  try {
    const decoder = new OfflineAudioContext(1, 1, rate);
    audio = await decoder.decodeAudioData(bytes);
  } catch {
    throw new Error(
      "This browser could not read the audio. Try a WAV or MP3 export.",
    );
  }
  signal?.throwIfAborted();
  if (!(audio.duration > 0 && audio.duration <= 600))
    throw new Error("Choose a playable mix up to 10 minutes long.");
  onProgress({ stage: "Building waveform", progress: 0.38 });
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) =>
    audio.getChannelData(i).slice(),
  );
  const signalDetails = await runAnalysis(
    channels,
    audio.sampleRate || rate,
    signal,
    onProgress,
  );
  signal?.throwIfAborted();
  const fileBpm=Number(file.name.replaceAll("_"," ").match(/\b(\d{2,3}(?:\.\d+)?)\s*bpm\b/i)?.[1]);
  const result = {
    ...signalDetails,
    title: fileTitle(file.name),
    ...(fileBpm>=20 && fileBpm<=300 ? {bpm:fileBpm}:{}),
    ...tags,
    duration: audio.duration,
  };
  cache.set(file, result);
  onProgress({ stage: "Ready", progress: 1 });
  return result;
}
