import {
  Output,
  BufferTarget,
  Mp4OutputFormat,
  CanvasSource,
  AudioBufferSource,
  canEncodeAudio,
} from "mediabunny";
import { clipSignal } from "./clip-signal.mjs";
import { drawVisualizer } from "./visualizer-renderer.js";

// Browsers such as Firefox on macOS expose H.264 in WebCodecs even though
// MediaRecorder only offers WebM. No upload, transcoding service or playback.
export async function encodeMp4({
  canvas,
  audio,
  recipe,
  duration,
  signal,
  onProgress,
}) {
  const { sampleRate, numberOfChannels } = audio;
  if (
    !(await canEncodeAudio("aac", {
      sampleRate,
      numberOfChannels,
      bitrate: 160000,
    }))
  ) {
    const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
    registerAacEncoder();
  }
  signal.throwIfAborted();
  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target,
  });
  const video = new CanvasSource(canvas, {
    codec: "avc",
    bitrate: 3500000,
    keyFrameInterval: 2,
  });
  const sound = new AudioBufferSource({ codec: "aac", bitrate: 160000 });
  const fps = 30;
  output.addVideoTrack(video, { frameRate: fps });
  output.addAudioTrack(sound);
  const read = clipSignal(audio, recipe.settings.response === "dynamic");
  const graphics = canvas.getContext("2d");
  const start = Math.round(recipe.start * sampleRate),
    end = Math.min(
      audio.length,
      Math.round((recipe.start + duration) * sampleRate),
    );
  let progress = -1;
  try {
    await output.start();
    for (let frame = 0; frame < Math.ceil(duration * fps); frame++) {
      signal.throwIfAborted();
      const elapsed = frame / fps;
      const position = start + Math.round(elapsed * sampleRate);
      // Feed one second at a time so a ten-minute cut doesn't need a second
      // full copy of the decoded audio, and cancellation stays responsive.
      if (frame % fps === 0 && end > position) {
        const length = Math.min(sampleRate, end - position);
        const chunk = new AudioBuffer({ sampleRate, numberOfChannels, length });
        for (let c = 0; c < numberOfChannels; c++)
          chunk.copyToChannel(
            audio.getChannelData(c).subarray(position, position + length),
            c,
          );
        await sound.add(chunk);
      }
      drawVisualizer(graphics, {
        width: canvas.width,
        height: canvas.height,
        settings: recipe.settings,
        time: recipe.start + elapsed,
        elapsed,
        progress: elapsed / duration,
        ...read(position, elapsed),
      });
      await video.add(elapsed, Math.min(1 / fps, duration - elapsed));
      const percent = Math.floor((99 * elapsed) / duration);
      if (percent !== progress) {
        progress = percent;
        onProgress(percent);
      }
      if (frame % 6 === 5)
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    signal.throwIfAborted();
    await output.finalize();
    return new Blob([target.buffer], { type: "video/mp4" });
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
}
