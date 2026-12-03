"use client";

import { guestAudio } from "./guest-library.mjs";
import { audioFile, bucket, uuidPattern } from "./hosted-validation.mjs";
import { createBrowserSupabase } from "./supabase/browser.js";

async function post(action, body, signal) {
  signal?.throwIfAborted();
  const response = await fetch(`/api/guest-copy/${action}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error || "The copy could not be confirmed. Try again.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function receipt(data) {
  if (!uuidPattern.test(data.trackId) || !uuidPattern.test(data.versionId) ||
      typeof data.alreadyCopied !== "boolean") {
    throw new Error("The saved track could not be confirmed. Try again to reopen it.");
  }
  return { trackId: data.trackId, versionId: data.versionId, alreadyCopied: data.alreadyCopied };
}

function checkUploadTicket(ticket, accountId, file) {
  if (!uuidPattern.test(ticket.versionId) || ticket.mime !== file.mime ||
      ticket.path !== `${accountId}/${ticket.versionId}.${file.ext}`) {
    throw new Error("The upload destination could not be confirmed.");
  }
}

// Only the explicit confirmation action calls this. The reviewed mix IDs always refer
// to the same audio, even when another tab adds a revision between review and upload.
export async function copyGuestTrack({ accountId, trackId, snapshot, onProgress, signal }, readAudio = guestAudio) {
  if (!uuidPattern.test(accountId) || !uuidPattern.test(trackId) || snapshot?.track?.id !== trackId) {
    throw new Error("Review the selected guest track and destination account again.");
  }
  const track = structuredClone(snapshot.track);
  if (!track.versions?.length || track.versions.some((mix) => mix.track_id !== trackId || !uuidPattern.test(mix.id))) {
    throw new Error("This guest track has incomplete mix history.");
  }
  const total = track.versions.length;
  let completed = 0;
  for (const mix of track.versions) {
    signal?.throwIfAborted();
    onProgress?.({ phase: "uploading", completed, total });
    const file = audioFile(mix);
    const request = { accountId, sourceTrackId: trackId, sourceMixId: mix.id, filename: file.filename, size: file.size };
    const prepare = () => post("prepare", request, signal);
    let ticket = await prepare();
    if (ticket.alreadyCopied) return receipt(ticket);
    checkUploadTicket(ticket, accountId, file);
    if (!ticket.alreadyUploaded) {
      if (!ticket.token) throw new Error("The upload permission is missing. Try the copy again.");
      signal?.throwIfAborted();
      const audio = await readAudio(mix.id);
      if (!(audio instanceof Blob) || audio.size !== file.size) {
        throw new Error("A recording from this guest track is missing or incomplete.");
      }
      signal?.throwIfAborted();
      try {
        const storage = createBrowserSupabase().storage.from(bucket);
        const { error } = await storage.uploadToSignedUrl(
          ticket.path, ticket.token, audio.slice(0, audio.size, file.mime),
          { contentType: file.mime, cacheControl: "0", upsert: false },
        );
        if (error) throw error;
      } catch {
        // A competing copy or a lost upload response may have already stored the bytes.
        // The owner-scoped prepare endpoint checks the object before we proceed.
        ticket = await prepare();
        if (ticket.alreadyCopied) return receipt(ticket);
        checkUploadTicket(ticket, accountId, file);
        if (!ticket.alreadyUploaded) {
          throw new Error("The audio transfer was interrupted. Retry to continue copying.");
        }
      }
    }
    completed++;
  }
  signal?.throwIfAborted();
  onProgress?.({ phase: "finalizing", completed, total });
  return receipt(await post("complete", { accountId, track }, signal));
}
