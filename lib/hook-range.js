export const roundTime = (n) => Math.round(n * 1000) / 1000;
export function resizeHook(range, edge, value, duration) {
  const minimum = Math.min(0.5, duration);
  if (!Number.isFinite(value) || !(duration > 0)) return range;
  if (edge === "start")
    return {
      ...range,
      start: roundTime(Math.max(0, Math.min(value, range.end - minimum))),
    };
  if (edge === "end")
    return {
      ...range,
      end: roundTime(
        Math.min(duration, Math.max(value, range.start + minimum)),
      ),
    };
  const length = range.end - range.start;
  const start = Math.max(0, Math.min(value, duration - length));
  return { ...range, start: roundTime(start), end: roundTime(start + length) };
}
export function presetHook(start, length, duration) {
  const span = Math.min(length, duration);
  const from = Math.max(0, Math.min(start, duration - span));
  return { start: roundTime(from), end: roundTime(from + span) };
}
export const preciseTime = (n = 0) =>
  `${Math.floor(n / 60)}:${(n % 60).toFixed(2).padStart(5, "0")}`;
