import { snapDrum } from "./drum-timing.mjs";
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const pads = [
  { name: "Wire", look: 6, accent: "#8cdee1" },
  { name: "Halo", look: 5, accent: "#ff6949" },
  { name: "Press", look: 10, accent: "#e8a3fc" },
  { name: "Grid", look: 11, accent: "#eece53" },
];
export const openingScore = [0, 0.25, 0.5, 0.8].map((at, i) => ({ at, pad: [0, 1, 3, 2][i] }));
export const signalNames = { bass: "Bass", attack: "Attack", treble: "Highs" };
// Prefer actual drum attacks for the published excerpts. For other sources,
// use separated rises in the waveform overview as suggestions.
export function suggestScore(peaks, source, duration) {
  if (!Array.isArray(peaks) || peaks.length < 40 || !peaks.every(Number.isFinite)) return openingScore;
  return openingScore.map((cue, index) => {
    if (!index) return cue;
    if (duration > 0 && (source === "revision" || source === "original")) {
      const target = cue.at * duration;
      return { ...cue, at: snapDrum(source, target) / duration };
    }
    let best = 0,
      at = cue.at;
    for (let i = 3; i < peaks.length; i++) {
      if (Math.abs(i / peaks.length - cue.at) > 0.1) continue;
      const rise = peaks[i] - (peaks[i - 3] + peaks[i - 2] + peaks[i - 1]) / 3;
      if (rise > best) {
        best = rise;
        at = i / peaks.length;
      }
    }
    return { ...cue, at };
  });
}

export function validCuts(cuts) {
  return (
    Array.isArray(cuts) &&
    cuts.length === 2 &&
    cuts.every(Number.isFinite) &&
    cuts[0] >= 0.05 &&
    cuts[1] <= 0.95 &&
    cuts[1] - cuts[0] >= 0.05 - 1e-9
  );
}
export function nearestPoint(points, target) {
  let closest = 0,
    distance = Infinity;
  points.forEach(([x, y], i) => {
    const d = (x - target[0]) ** 2 + ((y - target[1]) * 0.5) ** 2;
    if (d < distance) {
      closest = i;
      distance = d;
    }
  });
  return closest / Math.max(1, points.length - 1);
}

export function validScore(score) {
  return (
    Array.isArray(score) &&
    score.length > 0 &&
    score.length <= 8 &&
    score[0]?.at === 0 &&
    score.every(
      (cue, i) =>
        Number.isFinite(cue?.at) &&
        cue.at >= 0 &&
        cue.at <= 0.99 &&
        (!i || cue.at - score[i - 1].at >= 0.01 - 1e-9) &&
        Number.isInteger(cue.pad) &&
        !!pads[cue.pad],
    )
  );
}
export function cueIndex(cues, at) {
  // Seeking in either direction must recall the same scene.
  return cues.findLastIndex((c) => c.at <= at + 1e-6);
}
export function insertCue(cues, at, pad) {
  if (cues.length >= 8 || at >= 0.99 || cues.some((c) => Math.abs(c.at - at) < 0.01)) return cues;
  const next = [...cues, { at, pad }].sort((a, b) => a.at - b.at);
  return validScore(next) ? next : cues;
}
export function validTake(events) {
  return (
    Array.isArray(events) &&
    events.length <= 320 &&
    events.every(
      (event, i) =>
        Number.isFinite(event?.at) &&
        event.at >= 0 &&
        event.at <= 1 &&
        (!i || events[i - 1].at <= event.at) &&
        Number.isInteger(event.pad) &&
        !!pads[event.pad] &&
        Number.isFinite(event.gain) &&
        event.gain >= 0 &&
        event.gain <= 1,
    )
  );
}
export function insertEvent(events, event) {
  // A new live take may cross a loop boundary or be punched in after a seek.
  const earlier = events.filter((e) => e.at < event.at - 0.003);
  return [...earlier.slice(-319), event];
}
export function readInstrument(value) {
  if (
    value?.format !== "afterbounce-instrument-1" ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 45 ||
    typeof value.credit !== "string" ||
    !value.credit.trim() ||
    value.credit.length > 45 ||
    typeof value.signal !== "string" ||
    !Object.hasOwn(signalNames, value.signal) ||
    (value.terms !== undefined && (typeof value.terms !== "string" || value.terms.length > 80)) ||
    !Number.isInteger(value.pad) ||
    !pads[value.pad] ||
    !Number.isFinite(value.gain) ||
    value.gain < 0 ||
    value.gain > 1
  )
    return null;
  const { format, name, credit, signal, pad, gain } = value;
  return { format, name, credit, signal, pad, gain, ...(value.terms ? { terms: value.terms } : {}) };
}
export function validStroke(points) {
  return (
    Array.isArray(points) &&
    points.length >= 2 &&
    points.length <= 256 &&
    points.every(
      (p) =>
        Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
    )
  );
}
export function cueUrl(origin, idea, time) {
  return new URL("/lab?idea=" + idea + "&t=" + Math.max(0, Number(time) || 0).toFixed(2), origin).href;
}
