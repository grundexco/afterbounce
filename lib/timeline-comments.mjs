// Keep one full touch target between markers, including at the ends of the waveform.
export const markerSize = 44;

export function groupTimelineComments(comments, duration, width) {
  if (!(duration > 0 && width > 0)) return [];
  const radius = Math.min(width, markerSize) / 2;
  const groups = [];
  for (const note of [...comments].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id))) {
    const x = Math.min(width - radius, Math.max(radius, width * note.time / duration));
    const previous = groups.at(-1);
    if (previous && x - previous.x < markerSize) previous.notes.push(note);
    else groups.push({ x, notes: [note] });
  }
  return groups;
}

// Playback captions follow timestamps, independent of how a narrow screen groups
// the buttons. Several people can leave a note at the exact same instant.
export function playbackComment(groups, time) {
  if (!Number.isFinite(time)) return null;
  const group = groups.findLast(item => item.notes[0].time <= time);
  if (!group) return null;
  const latest = group.notes.findLast(note => note.time <= time);
  if (time - latest.time >= 4) return null;
  const simultaneous = group.notes.filter(note => note.time === latest.time);
  return { group, note: simultaneous[0], count: simultaneous.length };
}
