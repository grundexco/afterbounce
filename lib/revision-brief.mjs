import { formatNoteTime } from "./review-queue.mjs";

const oneLine = value => String(value ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]+/gu, " ").trim();

export function mixNumber(track, mix) {
  return track.versions.length - track.versions.findIndex(v => v.id === mix.id);
}

export function mixCaption(track, mix) {
  const ordinal = "Mix " + mixNumber(track, mix);
  return mix.label && mix.label !== ordinal ? ordinal + " · " + oneLine(mix.label) : ordinal;
}

export function briefNotes(mix) {
  return mix.comments.filter(n => !n.resolved && Number.isFinite(n.time) && n.time >= 0)
    .sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
}

export function briefFile(track, mix, labels = false) {
  const notes = briefNotes(mix);
  const caption = mixCaption(track, mix);
  const contact = note => oneLine(note.author) || "Reviewer";
  const body = labels
    ? notes.map(n => [n.time.toFixed(6), n.time.toFixed(6), contact(n) + " — " + oneLine(n.body)].join("\t")).join("\n")
    : [oneLine(track.title), caption, notes.length + (notes.length === 1 ? " open note" : " open notes"), "",
      ...notes.map(n => "[ ] " + formatNoteTime(n.time) + "  " + contact(n) + " — " + oneLine(n.body))].join("\n");
  const stem = oneLine(track.title).replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "Track";
  return { text: body + "\n", name: stem + "-mix-" + mixNumber(track, mix) + (labels ? "-labels.txt" : "-revision-brief.txt") };
}

// Versions arrive newest first. Respect the revision being inspected, even if a newer one exists.
export function briefTarget(track, source, opened) {
  const versions = track.versions;
  const a = versions.findIndex(v => v.id === source.id);
  const b = versions.findIndex(v => v.id === opened.id);
  if (a < 0 || b < 0) return null;
  if (b < a) return opened;
  const current = versions.findIndex(v => v.id === track.current_version_id);
  return current >= 0 && current < a ? versions[current] : null;
}

export function earlierBriefCue(track, revision) {
  const index = track.versions.findIndex(v => v.id === revision.id);
  if (index < 0) return null;
  let next = null;
  for (const source of track.versions.slice(index + 1)) {
    const notes = briefNotes(source);
    const linked = notes.find(n => n.id === revision.addressed_comment_id);
    if (linked) return { source, cue: linked };
    if (!next && notes.length) next = { source, cue: notes[0] };
  }
  return next;
}

export function linkedComparisonTarget(note, returnMix, latest) {
  return note && returnMix?.addressed_comment_id === note.id ? returnMix : latest;
}
