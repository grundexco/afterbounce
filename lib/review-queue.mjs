import { preciseTime } from "./hook-range.js";

export function formatCueTime(seconds = 0) {
  const whole = Math.floor(seconds || 0);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

export function formatNoteTime(seconds) {
  return preciseTime(seconds).replace(/\.00$/, "");
}

export function feedbackMixLabel(versions, mix) {
  const repeated = versions.some((other) => other.id !== mix.id && other.label === mix.label);
  if (!repeated) return mix.label;
  // The full history is newest-first, including revisions with no feedback.
  const index = versions.findIndex((other) => other.id === mix.id);
  if (index < 0) return mix.label;
  const ordinal = "Mix " + (versions.length - index);
  return mix.label === ordinal ? ordinal : mix.label + " · " + ordinal;
}

export function reviewQueue(tracks, { query = "", tagFilter = "", sort = "recent" } = {}) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const tag = tagFilter.trim().toLowerCase();
  const rows = [];
  for (const track of tracks) {
    const tags = track.tags.toLowerCase().split(",").map((item) => item.trim());
    if (tag && !tags.includes(tag)) continue;
    const mixes = [...track.versions].sort((a, b) =>
      Number(b.id === track.current_version_id) - Number(a.id === track.current_version_id),
    );
    for (const mix of mixes) {
      const notes = mix.comments.filter((note) => !note.resolved);
      notes.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
      const source = [track.title, track.tags, mix.label, mix.musical_key];
      if (mix.bpm) source.push(mix.bpm + " BPM");
      for (const note of notes) {
        if (words.length) {
          const searchable = [...source, note.author, note.body, formatNoteTime(note.time), formatCueTime(note.time)]
            .join(" ").toLowerCase();
          if (!words.every((word) => searchable.includes(word))) continue;
        }
        rows.push({ track, mix, note });
      }
    }
  }
  // Stable sorting keeps track, mix and cue order within each group.
  if (sort === "title") {
    rows.sort((a, b) => a.track.title.localeCompare(b.track.title, undefined, { numeric: true }));
  } else if (sort === "tempo") {
    rows.sort((a, b) => {
      const first = a.mix.bpm || Infinity;
      const second = b.mix.bpm || Infinity;
      return first === second ? 0 : first - second;
    });
  }
  return rows;
}
