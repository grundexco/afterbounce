export const roundTime = (n) => Math.round(n * 1000) / 1000;
export function resizeHook(range, edge, value, duration) {
  const minimum = Math.min(0.5, duration);
  if (!Number.isFinite(value) || !(duration > 0)) return range;
  if (edge === "start")
    return {
      ...range,
      start: Math.max(0, Math.min(roundTime(value), range.end - minimum)),
    };
  if (edge === "end")
    return {
      ...range,
      end: Math.min(
        duration,
        Math.max(roundTime(value), range.start + minimum),
      ),
    };
  const length = range.end - range.start;
  const start = Math.max(0, Math.min(roundTime(value), duration - length));
  return { ...range, start, end: Math.min(duration, start + length) };
}
export function presetHook(start, length, duration) {
  const span = Math.min(length, duration);
  const from = Math.max(
    0,
    Math.min(Number.isFinite(start) ? start : 0, duration - span),
  );
  return { start: from, end: Math.min(duration, from + span) };
}
// Keep the note at the start, shortening the default phrase before moving
// the cue. Only the minimum playable selection can push its start earlier.
export function hookFromNote(time, duration) {
  const minimum = Math.min(0.5, duration);
  const start = Math.min(time, duration - minimum);
  return { start, end: Math.min(start + 15, duration) };
}
// BPM belongs to the recorded mix. These are lengths in four-beat bars;
// the producer's chosen start remains the musical anchor.
export function barPresets(bpm, duration) {
  const tempo = Number(bpm);
  if (
    !Number.isFinite(tempo) ||
    tempo < 20 ||
    tempo > 300 ||
    !Number.isFinite(duration) ||
    duration <= 0
  )
    return [];
  const choices = [];
  for (const bars of [1, 2, 4, 8]) {
    const seconds = (bars * 4 * 60) / tempo;
    // An encoded endpoint can fall a fraction of a sample short of a whole bar.
    if (seconds <= duration + 0.00005)
      choices.push({ bars, seconds: Math.min(seconds, duration) });
  }
  return choices;
}
export function preciseTime(n = 0) {
  const total = Math.round(Math.max(0, Number.isFinite(n) ? n : 0) * 100);
  return `${Math.floor(total / 6000)}:${((total % 6000) / 100).toFixed(2).padStart(5, "0")}`;
}
