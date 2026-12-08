// Pure, local-only transformations used by the release experiments.
import { sampleLabels as demoNames } from "./lab-core.mjs";
export const swatches = [
  { name: "Carmine", accent: "#ff4467", paper: "#faf2e3" },
  { name: "Marine", accent: "#406dff", paper: "#f7eed2" },
  { name: "Acid", accent: "#bded56", paper: "#dbe4df" },
  { name: "Tangerine", accent: "#ff8945", paper: "#f8e7dc" },
];
export const typefaces = [
  ["bricolage", "Bricolage Grotesque"],
  ["manrope", "Manrope"],
  ["barlow", "Barlow Semi Condensed"],
  ["bodoni", "Bodoni Moda Italic"],
];
export const formats = [
  { name: "Vertical teaser", aspect: "9:16", width: 720, height: 1280 },
  { name: "Square sleeve", aspect: "1:1", width: 1000, height: 1000 },
  { name: "Wide thumbnail", aspect: "16:9", width: 1280, height: 720 },
];
export const inkFields = ["look", "accent", "paper", "intensity", "font"];
const clipFields = [...inkFields, "artist", "title", "key", "bpm", "aspect", "source"];
export function snapshot(config, fields = clipFields) {
  // Never persist a file, URL, image, audio buffer, lab note, or a player instance.
  const result = {};
  for (const key of fields) {
    if (!clipFields.includes(key)) continue;
    const value = config[key];
    if (key === "accent" || key === "paper") {
      // Empty ink means the built-in look's palette. Clearing it matters on undo.
      result[key] = typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : "";
    } else if (typeof value === "string" || (typeof value === "number" && Number.isFinite(value))) {
      result[key] = value;
    }
  }
  return result;
}
export function variation(config, locked, step) {
  const result = {};
  const options = {
    look: Array.from({ length: 14 }, (_, i) => i + 1),
    accent: swatches.map((s) => s.accent),
    intensity: [0.22, 0.46, 0.71, 0.95],
    font: typefaces.map((t) => t[0]),
  };
  for (const [key, values] of Object.entries(options)) {
    if (locked.includes(key)) continue;
    const choices = values.filter((v) => v !== config[key]);
    result[key] = choices[step % choices.length];
    if (key === "accent") result.paper = swatches.find((s) => s.accent === result.accent).paper;
  }
  return result;
}
export function hookWindow(seconds, duration = 20, width = 4) {
  const length = Math.max(0, Math.min(duration, width));
  const start = Math.max(0, Math.min(duration - length, Number(seconds) || 0));
  return { start, end: start + length };
}
export function secondsLabel(time) {
  const rounded = Math.round(Math.max(0, Number(time) || 0) * 10);
  return (
    Math.floor(rounded / 600) +
    ":" +
    String(Math.floor(rounded / 10) % 60).padStart(2, "0") +
    "." +
    (rounded % 10)
  );
}
export function kitList(kits, artist, config) {
  const name = artist.trim();
  if (!name) return kits;
  return [
    { artist: name, ...snapshot(config, inkFields) },
    ...kits.filter((k) => k.artist.toLowerCase() !== name.toLowerCase()),
  ].slice(0, 12);
}
export function updateCampaign(clips, choice, offset) {
  return clips.map((item, i) =>
    choice.includes(i) && item.source === "original"
      ? { ...item, source: "revision", start: hookWindow(item.start + offset).start }
      : item,
  );
}
export function compareSlices(first, second, cut = 3) {
  const split = Math.max(1, Math.min(5, cut));
  const range = (source, time, length) => ({
    source,
    start: hookWindow(time, 20, length).start,
    length,
  });
  return [
    { ...range("original", first, split), label: "A / Drum arrangement" },
    { ...range("revision", second, 6 - split), label: "B / Final master" },
  ];
}
export function cropRegion(w, h, x, y, zoom) {
  const size = Math.max(1, Math.floor(Math.min(w, h) / Math.max(1, zoom)));
  return {
    x: Math.round((w - size) * Math.max(0, Math.min(1, x))),
    y: Math.round((h - size) * Math.max(0, Math.min(1, y))),
    size,
  };
}

// Measured integrated LUFS of the four shipped 20-second excerpts (FFmpeg ebur128).
// The quietest excerpt peaks at -18.5 dBFS, leaving 3.8 dB after this gain.
export function matchGain(source) {
  const lufs = { melody: -30.7, percussion: -13.9, original: -11, revision: -9.9 };
  return Object.hasOwn(lufs, source) ? 10 ** ((-16 - lufs[source]) / 20) : 1;
}
export function filmSlices(length = 3) {
  return Object.keys(demoNames).map((source, i) => ({
    source,
    start: i * length,
    length,
    look: [1, 11, 7, 8][i],
    label: "0" + (i + 1) + " / " + demoNames[source],
  }));
}
