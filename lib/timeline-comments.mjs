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
