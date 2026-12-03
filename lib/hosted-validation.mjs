import { AppError } from "./recipe-validation.mjs";

export const bucket = "afterbounce-audio";
export const maxBytes = 50 * 1024 * 1024;
const audioTypes = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  flac: "audio/flac",
  ogg: "audio/ogg",
};

export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function uuid(value) {
  if (typeof value !== "string" || !uuidPattern.test(value)) {
    throw new AppError("This item is unavailable.", 404);
  }
  return value.toLowerCase();
}
export function txt(value, limit, name, required = false) {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length > limit || (required && !text))
    throw new AppError(`Enter a ${name} up to ${limit} characters.`);
  return text;
}
export function musical(fields) {
  const bpm =
    fields.bpm === "" || fields.bpm == null ? null : Number(fields.bpm);
  if (bpm !== null && (!Number.isFinite(bpm) || bpm < 20 || bpm > 300))
    throw new AppError("Tempo must be between 20 and 300 BPM.");
  return { bpm, musical_key: txt(fields.musical_key, 16, "musical key") };
}
export function changeNote(value) {
  if (value != null && typeof value !== "string")
    throw new AppError("Enter the mix note as plain text.");
  return txt(value, 500, "mix note");
}
export function addressedCommentId(value) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !uuidPattern.test(value))
    throw new AppError("Choose feedback from an existing mix of this track.");
  return value.toLowerCase();
}
export function commentPermission(value) {
  if (typeof value !== "boolean")
    throw new AppError("Choose whether listeners can leave notes.");
  return value;
}
export function approvalFields(fields) {
  const version = fields?.version_id;
  const expected = fields?.expected_version_id;
  for (const id of [version, expected]) {
    if (id !== null && (typeof id !== "string" || !uuidPattern.test(id)))
      throw new AppError("Provide both the chosen and previously approved mix, or null.");
  }
  return {
    version_id: version?.toLowerCase() ?? null,
    expected_version_id: expected?.toLowerCase() ?? null,
  };
}

export function expectedChangeNote(fields) {
  if (!Object.hasOwn(fields, "change_note") || !Object.hasOwn(fields, "expected_change_note"))
    return undefined;
  const previous = fields.expected_change_note;
  if (typeof previous !== "string" || [...previous].length > 500)
    throw new AppError("Provide the previous mix note as text up to 500 characters.");
  return previous;
}
export function changeNoteConflict() {
  return new AppError("This mix handoff changed while you were editing. Review the latest note before saving.", 409);
}
export function versionPatch(fields, current) {
  const changes = musical(fields);
  if (!Object.hasOwn(fields, "bpm")) delete changes.bpm;
  if (!Object.hasOwn(fields, "musical_key")) delete changes.musical_key;
  if (Object.hasOwn(fields, "change_note"))
    changes.change_note = changeNote(fields.change_note);
  if (!Object.keys(changes).length)
    throw new AppError("Choose a mix detail to update.");
  if (current) {
    const expected = expectedChangeNote(fields);
    if (expected !== undefined && expected !== current.change_note)
      throw changeNoteConflict();
  }
  return changes;
}
export function audioFile(fields) {
  const filename = txt(fields.filename, 250, "filename", true);
  const ext = /\.(mp3|wav|m4a|flac|ogg)$/i.exec(filename)?.[1].toLowerCase();
  if (!ext) throw new AppError("Use MP3, WAV, M4A, FLAC, or OGG audio.");
  if (
    !Number.isInteger(fields.size) ||
    fields.size < 1 ||
    fields.size > maxBytes
  )
    throw new AppError("Choose an audio file up to 50 MB.");
  return { filename, ext, mime: audioTypes[ext], size: fields.size };
}
export function uploadMetadata(fields) {
  const { duration, peaks } = fields;
  const addressed = addressedCommentId(fields.addressed_comment_id);
  if (addressed && !fields.trackId)
    throw new AppError("Choose feedback from an existing mix of this track.");
  if (!Number.isFinite(duration) || duration <= 0 || duration > 600)
    throw new AppError("Choose a playable mix up to 10 minutes long.");
  if (
    !Array.isArray(peaks) ||
    peaks.length !== 160 ||
    peaks.some((p) => !Number.isFinite(p) || p < 0 || p > 1)
  )
    throw new AppError("Could not read this waveform.");
  return {
    ...audioFile(fields),
    ...musical(fields),
    duration,
    peaks,
    title: txt(fields.title, 200, "title", !fields.trackId),
    tags: txt(fields.tags, 300, "tag list"),
    label: txt(fields.label, 100, "mix name"),
    change_note: changeNote(fields.change_note),
    addressed_comment_id: addressed,
  };
}
export function noteFields(fields) {
  if (!Number.isFinite(fields.time) || fields.time < 0)
    throw new AppError("Choose a time within this mix.");
  return {
    author: txt(fields.author, 60, "name", true),
    body: txt(fields.body, 2000, "note", true),
    time: fields.time,
  };
}
