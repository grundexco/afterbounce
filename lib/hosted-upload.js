"use client";

import { createBrowserSupabase } from "./supabase/browser.js";
import { audioFile, bucket, uploadMetadata } from "./hosted-validation.mjs";

// Preserve a completed byte transfer if the final database request loses its response.
const pending = new WeakMap();
async function post(action, body) {
  const response = await fetch(`/api/uploads/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      data.error || "Could not save this upload. Please try again.",
    );
  return data;
}
async function readWaveform(file) {
  // An offline 8 kHz decode provides enough detail for waveform peaks while keeping
  // long stereo mixes smaller in memory. The original file is uploaded unchanged.
  const context = new OfflineAudioContext(1, 1, 8000);
  let audio;
  try {
    audio = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error(
      "This browser could not read the audio. Try a WAV or MP3 export.",
    );
  }
  if (!(audio.duration > 0 && audio.duration <= 600))
    throw new Error("Choose a playable mix up to 10 minutes long.");
  const peaks = Array(160).fill(0);
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const samples = audio.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) {
      const bin = Math.floor((i * peaks.length) / samples.length);
      peaks[bin] = Math.max(peaks[bin], Math.abs(samples[i]));
    }
  }
  const max = Math.max(...peaks, 0.001);
  return {
    duration: audio.duration,
    peaks: peaks.map((n) => Math.round((n / max) * 1000) / 1000),
  };
}
export async function uploadHostedAudio(form) {
  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function")
    throw new Error("Choose an audio file.");
  const fields = Object.fromEntries(form.entries());
  delete fields.file;
  const info = audioFile({ filename: file.name, size: file.size });
  const trackId = fields.trackId || null;
  let entry = pending.get(file);
  if (entry?.trackId !== trackId) entry = undefined;
  const waveform = entry?.waveform || (await readWaveform(file));
  const details = uploadMetadata({ ...fields, ...info, ...waveform });
  if (!entry) {
    const ticket = await post("prepare", { ...details, trackId });
    const storage = createBrowserSupabase().storage.from(bucket);
    const { error } = await storage.uploadToSignedUrl(
      ticket.path,
      ticket.token,
      file.slice(0, file.size, ticket.mime),
      { contentType: ticket.mime, cacheControl: "0" },
    );
    if (error)
      throw new Error(
        "The audio transfer failed. Check your connection and try again.",
      );
    entry = { trackId, waveform, versionId: ticket.versionId };
    pending.set(file, entry);
  }
  const track = await post("complete", {
    ...details,
    trackId,
    versionId: entry.versionId,
  });
  pending.delete(file);
  return track;
}
