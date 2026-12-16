import { encodeReply, rootFields } from "./comment-threads.mjs";
import { createHash } from "node:crypto";
import { audioFile, noteFields, txt, uploadMetadata, uuid } from "./hosted-validation.mjs";
import { AppError, validateVisualizer } from "./recipe-validation.mjs";

// Audio is immutable within a guest mix. Retrying the same selection must
// reach the same private object, even in another tab or after a lost response.
function destinationId(owner, track, kind, source) {
  const bytes = createHash("sha256")
    .update(["afterbounce-guest-copy-v1", owner, track, kind, source].join("/"))
    .digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex", 0, 16);
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export function checkCopyAccount(owner, accountId) {
  if (owner !== accountId)
    throw new AppError("Your signed-in account changed. Review the destination before copying.", 409);
}

export function copyDestination(owner, sourceTrackId, sourceMixId, file) {
  const track = uuid(sourceTrackId);
  const mix = uuid(sourceMixId);
  const { ext, mime, size } = audioFile(file);
  const versionId = destinationId(owner, track, "mix", mix);
  return {
    trackId: destinationId(owner, track, "track", track),
    versionId,
    path: owner + "/" + versionId + "." + ext,
    mime,
    size,
  };
}

function invalid() {
  throw new AppError("This guest track has incomplete or inconsistent history. Its original is still in this browser.");
}

function timestamp(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) invalid();
  return new Date(value).toISOString();
}

export function guestCopySnapshot(owner, track) {
  if (!track || !Array.isArray(track.versions) || !track.versions.length) invalid();
  const sourceId = uuid(track.id);
  const seen = new Set();
  function mapId(kind, value) {
    const id = uuid(value);
    if (seen.has(id)) invalid();
    seen.add(id);
    return destinationId(owner, sourceId, kind, id);
  }
  const mixes = new Map();
  const priorNotes = new Map();
  const versions = [];
  // Guest versions are stored newest first. Addressed feedback belongs to
  // an earlier mix, so insert in chronological sequence in one transaction.
  for (const [index, mix] of track.versions.toReversed().entries()) {
    if (!mix || mix.track_id !== sourceId || !Array.isArray(mix.comments) || !Array.isArray(mix.visualizers)) invalid();
    const id = mapId("mix", mix.id);
    const details = uploadMetadata({ ...mix, trackId: sourceId });
    if (!details.label || (mix.mime && mix.mime !== details.mime)) invalid();
    const addressed = details.addressed_comment_id;
    if (addressed && !priorNotes.has(addressed)) invalid();
    details.addressed_comment_id = priorNotes.get(addressed) ?? null;
    mixes.set(mix.id, id);
    const comments = mix.comments.flatMap((note) => {
      if (!note || note.version_id !== mix.id || typeof note.resolved !== "boolean") invalid();
      const value = rootFields(note);
      if (value.time > details.duration) invalid();
      const noteId = mapId("comment", note.id);
      priorNotes.set(note.id, noteId);
      const rows = [{ ...value, id: noteId, resolved: note.resolved, created_at: timestamp(note.created_at) }];
      const targets = new Map([[note.id, noteId]]);
      if (note.replies != null && !Array.isArray(note.replies)) invalid();
      for (const reply of note.replies || []) {
        if (!reply || reply.version_id !== mix.id || reply.time !== note.time || !targets.has(reply.reply_to)) invalid();
        const fields = noteFields(reply);
        const replyId = mapId("comment", reply.id);
        rows.push({ ...fields, body: encodeReply(noteId, targets.get(reply.reply_to), fields.body),
          id: replyId, resolved: false, created_at: timestamp(reply.created_at) });
        targets.set(reply.id, replyId);
      }
      return rows;
    });
    const visualizers = mix.visualizers.map((recipe) => {
      if (!recipe || recipe.version_id !== mix.id || !Number.isInteger(recipe.revision) ||
          recipe.revision < 1 || recipe.revision > 2147483647) invalid();
      return { ...validateVisualizer(mix, recipe), id: mapId("visualizer", recipe.id),
        revision: recipe.revision, created_at: timestamp(recipe.created_at), updated_at: timestamp(recipe.updated_at) };
    });
    versions.push({ ...details, id, history_order: index, created_at: timestamp(mix.created_at), comments, visualizers });
  }
  const approved = track.approved_version_id;
  if (track.current_version_id !== track.versions[0].id || (approved != null && !mixes.has(approved))) invalid();
  return {
    id: destinationId(owner, sourceId, "track", sourceId), source_id: sourceId,
    title: txt(track.title, 200, "title", true), tags: txt(track.tags, 300, "tag list"),
    created_at: timestamp(track.created_at), approved_version_id: mixes.get(approved) ?? null, versions,
  };
}
