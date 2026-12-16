import { readyTitleFont } from "./visualizer-titles.mjs";
import { audioFrames } from "./audio-response.mjs";
import { drawVisualizer } from "./visualizer-renderer.js";

export const frameSizes = {
  "9:16": [720, 1280],
  "1:1": [900, 900],
  "16:9": [1280, 720],
};

export function recordingFormat() {
  if (
    !globalThis.MediaRecorder ||
    !globalThis.AudioContext ||
    !globalThis.HTMLCanvasElement?.prototype.captureStream
  )
    return null;
  return [
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/mp4",
    "video/webm",
  ].find((type) => MediaRecorder.isTypeSupported(type));
}

const offlineMp4 = "video/mp4;encoder=webcodecs";

export async function preferredFormat() {
  const native = recordingFormat();
  if (
    native?.startsWith("video/mp4") ||
    !globalThis.VideoEncoder ||
    !globalThis.AudioContext
  )
    return native;
  try {
    const { supported } = await VideoEncoder.isConfigSupported({
      codec: "avc1.42001f",
      width: 720,
      height: 1280,
      framerate: 30,
      bitrate: 3500000,
    });
    return supported ? offlineMp4 : native;
  } catch {
    return native;
  }
}

// The buffer source stops on the audio clock at the selected out point.
// The export has its own muted graph and never changes the preview playhead.
export async function exportHook(
  recipe,
  mimeType,
  signal,
  onProgress,
  sourceUrl,
) {
  const context = new AudioContext();
  const stream = new MediaStream();
  let frame;
  try {
    await context.resume();
    const response = await fetch(sourceUrl, { signal });
    if (!response.ok)
      throw new Error(
        "Could not load the source mix. Reopen it and try again.",
      );
    const audio = await context.decodeAudioData(await response.arrayBuffer());
    signal.throwIfAborted();
    const duration = Math.min(audio.duration, recipe.end) - recipe.start;
    if (!(duration > 0))
      throw new Error("The selected range is outside the source mix.");
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = frameSizes[recipe.settings.aspect];
    await readyTitleFont(recipe.settings.font);
    signal.throwIfAborted();
    if (mimeType === offlineMp4) {
      const { encodeMp4 } = await import("./mp4-clip.js");
      return await encodeMp4({
        canvas,
        audio,
        recipe,
        duration,
        signal,
        onProgress,
      });
    }
    const graphics = canvas.getContext("2d");
    const source = context.createBufferSource();
    source.buffer = audio;
    const analyser = context.createAnalyser();
    const readFrame = audioFrames(analyser);
    const destination = context.createMediaStreamDestination();
    source.connect(analyser).connect(destination);
    stream.addTrack(destination.stream.getAudioTracks()[0]);
    stream.addTrack(canvas.captureStream(30).getVideoTracks()[0]);
    const render = (elapsed) => {
      drawVisualizer(graphics, {
        width: canvas.width,
        height: canvas.height,
        settings: recipe.settings,
        time: recipe.start + elapsed,
        elapsed,
        progress: Math.min(1, elapsed / duration),
        ...readFrame(elapsed, recipe.settings.response === "dynamic"),
      });
    };
    render(0);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 3500000,
    });
    return await new Promise((resolve, reject) => {
      const chunks = [];
      let lastProgress = -1;
      const stop = () => {
        if (recorder.state !== "inactive") recorder.stop();
      };
      const abort = () => {
        stop();
        reject(signal.reason);
      };
      signal.addEventListener("abort", abort, { once: true });
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => {
        stop();
        reject(new Error("Video encoding stopped. Try another browser."));
      };
      recorder.onstop = () => {
        signal.removeEventListener("abort", abort);
        if (signal.aborted) return reject(signal.reason);
        const blob = new Blob(chunks, { type: recorder.mimeType });
        if (blob.size) resolve(blob);
        else
          reject(new Error("No video frames were recorded. Please try again."));
      };
      source.onended = stop;
      recorder.start(500);
      const startTime = context.currentTime;
      source.start(startTime, recipe.start, duration);
      let lastDraw = -1;
      function tick() {
        const elapsed = Math.min(duration, context.currentTime - startTime);
        if (elapsed - lastDraw >= 1 / 30 - 0.001) {
          render(elapsed);
          lastDraw = elapsed;
        }
        const progress = Math.min(99, Math.floor((elapsed / duration) * 100));
        if (progress !== lastProgress) {
          onProgress(progress);
          lastProgress = progress;
        }
        frame = requestAnimationFrame(tick);
      }
      tick();
    });
  } finally {
    cancelAnimationFrame(frame);
    stream.getTracks().forEach((track) => track.stop());
    await context.close();
  }
}
