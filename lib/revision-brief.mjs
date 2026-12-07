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
