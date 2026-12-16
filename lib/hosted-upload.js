"use client";

import { createBrowserSupabase } from "./supabase/browser.js";
import { publicConfig } from "./supabase/config.js";
import { chunkBytes, sendChunks } from "./resumable.mjs";
import { scanAudioFile } from "./audio-scan.js";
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
  if (!response.ok) {
    const error = new Error(
      data.error || "Could not save this upload. Please try again.",
    );
    error.status = response.status;
    throw error;
  }
  return data;
}
export async function uploadHostedAudio(form, progress = () => {}) {
  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function")
    throw new Error("Choose an audio file.");
  const fields = Object.fromEntries(form.entries());
  delete fields.file;
  const info = audioFile({ filename: file.name, size: file.size });
  const trackId = fields.trackId || null;
  let entry = pending.get(file);
  if (entry?.trackId !== trackId) entry = undefined;
  const { duration, peaks } = entry?.waveform || (await scanAudioFile(file));
  const waveform = { duration, peaks };
  const details = uploadMetadata({ ...fields, ...info, ...waveform });
  if (!trackId && fields.projectId) details.projectId = fields.projectId;
  if (!entry) {
    const ticket = await post("prepare", { ...details, trackId });
    entry = { trackId, waveform, ticket, versionId: ticket.versionId };
    pending.set(file, entry);
  }
  if (!entry.sent) {
    const { ticket } = entry;
    progress((entry.offset || 0) / file.size);
    const resumed =
      file.size > chunkBytes &&
      (await sendChunks(file, entry, publicConfig(), progress));
    if (!resumed) {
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
    }
    entry.sent = true;
    progress(1);
  }
  // An unacknowledged completion may already have bound this mix to its source note.
  if (Object.hasOwn(entry, "feedbackOnRetry"))
    details.addressed_comment_id = entry.feedbackOnRetry;
  try {
    const track = await post("complete", {
      ...details,
      trackId,
      versionId: entry.versionId,
    });
    if (!track.versions?.some((mix) => mix.id === entry.versionId))
      throw new Error(
        "The saved mix could not be confirmed. Retry to reopen it.",
      );
    pending.delete(file);
    return { track, versionId: entry.versionId };
  } catch (error) {
    const unknownOutcome =
      !error.status || error.status === 408 || error.status >= 500;
    // An auth or rate-limit response on a retry cannot confirm an earlier write.
    const stillUnconfirmed =
      Object.hasOwn(entry, "feedbackOnRetry") && error.status !== 400;
    if (trackId && (unknownOutcome || stillUnconfirmed)) {
      entry.feedbackOnRetry = details.addressed_comment_id;
      error.feedbackLocked = true;
    } else {
      delete entry.feedbackOnRetry;
      error.feedbackLocked = false;
    }
    throw error;
  }
}
