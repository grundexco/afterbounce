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
export function preciseTime(n = 0) {
  const total = Math.round(Math.max(0, Number.isFinite(n) ? n : 0) * 100);
  return `${Math.floor(total / 6000)}:${((total % 6000) / 100).toFixed(2).padStart(5, "0")}`;
}
