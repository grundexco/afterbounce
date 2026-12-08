import { artistSampleUrl } from "../../lib/demo-master.mjs";
import { firstWorld, lastIdea, worldFor, revisions } from "./worlds.mjs";

export const sampleLabels = {
  melody: "Melody",
  percussion: "Percussion",
  original: "Drum arrangement",
  revision: "Final master",
};
export const isSource = (s) => Object.hasOwn(sampleLabels, s);
export const sampleURL = (s) =>
  s === "melody" || s === "percussion" ? "/lab-audio/" + s + ".mp3" : artistSampleUrl(s !== "original");
export const defaultIdea = 65;
export const groups = [
  { name: "Painting & record sleeves", short: "Presets", first: defaultIdea, last: 77 },
  { name: "Games, screens & cameras", short: "Presets", first: 78, last: lastIdea },
  { name: "Posters, materials & motion", short: "Presets", first: firstWorld, last: 64 },
  { name: "Visual directions", short: "Looks", first: 1, last: 14 },
  { name: "Music and motion", short: "Motion", first: 15, last: 22 },
  { name: "Editor ideas", short: "Editor", first: 23, last: 29 },
  { name: "From mix to release", short: "Release", first: 30, last: 36 },
  { name: "Bigger experiments", short: "Explore", first: 37, last: 44 },
];
export const groupOf = (id) =>
  groups.find((g) => g.first <= id && id <= g.last) || groups.find((g) => g.first === 1);
export const validIdea = (n) =>
  Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= lastIdea ? Number(n) : 1;
export const clamp = (v, min, max) => Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
const initialLooks = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 5, 4, 6, 7, 8, 10, 3, 5, 1, 4, 8, 3, 6, 7, 12, 1, 2, 8,
  3, 5, 1, 8, 6, 5, 8, 4, 14, 3, 6, 1,
];
export function initialConfig(id) {
  const world = worldFor(id);
  return {
    look: world?.id ?? initialLooks[validIdea(id) - 1],
    title: "Melody to master",
    artist: "Michelangelo",
    bpm: 61,
    key: "",
    intensity: world || revisions.includes(id) ? 0.85 : id === 38 ? 0.6 : 0.7,
    gesture: 0.5,
    font: world
      ? ""
      : id === 10
        ? "anton"
        : id === 14
          ? "silkscreen"
          : [2, 6, 7, 9, 12, 14].includes(initialLooks[id - 1])
            ? "barlow"
            : [4, 13].includes(initialLooks[id - 1])
              ? "bodoni"
              : [5, 8].includes(initialLooks[id - 1])
                ? "manrope"
                : "bricolage",
    source: "revision",
    aspect: "9:16",
    safeGuides: false,
    mode: "",
    materialImage: null,
  };
}
// Review rounds share permanent artwork IDs but own separate browser notes.
export const reviewSets = [
  {
    key: "round3",
    round: 3,
    ids: revisions.filter((id) => id !== 79),
    file: "Afterbounce round 3 review.md",
  },
  { key: "remix", round: 2, ids: revisions, file: "Afterbounce revision review.md" },
];
export function reviewSet(key, id) {
  return reviewSets.find((set) => set.key === key && (id === undefined || set.ids.includes(id))) ?? null;
}
export const decisions = ["Keep", "Maybe", "Pass"];
export function cleanReviews(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (let i = 1; i <= lastIdea; i++) {
    const r = raw[i];
    if (!r || typeof r !== "object") continue;
    const vote = decisions.includes(r.vote) ? r.vote : "",
      note = typeof r.note === "string" ? r.note.slice(0, 1200) : "";
    if (vote || note) out[i] = { vote, note };
  }
  return out;
}
export function reviewText(rows, ideas, collection = null) {
  const r = cleanReviews(rows);
  return [
    collection
      ? "# Afterbounce revision review · Round " + collection.round
      : "# Afterbounce idea review",
    "",
    ...[...decisions, "Notes without a decision"].flatMap((k) => [
      "## " + k,
      "",
      ...ideas
        .filter((i) => r[i.id] && (r[i.id].vote || "Notes without a decision") === k)
        .map(
          (i) =>
            "- " +
            String(i.id).padStart(2, "0") +
            ". " +
            i.name +
            " · https://afterbounce.vercel.app/lab?idea=" +
            i.id +
            (collection ? "&set=" + collection.key : "") +
            (r[i.id].note ? " — " + r[i.id].note : ""),
        ),
      "",
    ]),
  ].join("\n");
}
export function downloadFile(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
export function stereoWidth(left, right) {
  let m = 0,
    s = 0;
  const n = Math.min(left.length, right.length);
  for (let i = 0; i < n; i++) {
    const l = left[i],
      r = right[i];
    m += (l + r) ** 2;
    s += (l - r) ** 2;
  }
  return m + s > n * 0.000001 ? Math.sqrt(s / (m + s)) : 0;
}
export function gestureAt(points, time, otherwise = 0.5) {
  if (!points?.length) return otherwise;
  if (time <= points[0].t) return points[0].v;
  for (let i = 1; i < points.length; i++)
    if (points[i].t >= time) {
      const a = points[i - 1],
        b = points[i];
      return a.v + (b.v - a.v) * clamp((time - a.t) / Math.max(0.001, b.t - a.t), 0, 1);
    }
  return points.at(-1).v;
}

// Some browsers defer asynchronous canvas encoding while the preview is paused.
// These user-triggered prints are capped at 1600 × 2200. Encode just that frame
// on the original click, preserving the download gesture on mobile browsers.
export function savePNG(canvas, filename) {
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  if (!link.href.startsWith("data:image/png")) throw new Error("Couldn’t encode this image.");
  link.download = filename;
  link.click();
}

export function nearestRise(peaks, seconds, duration) {
  const index = Math.round((seconds * peaks.length) / duration);
  const radius = Math.ceil((0.65 * peaks.length) / duration);
  let strongest = 0,
    best = seconds;
  for (let i = Math.max(2, index - radius); i < Math.min(peaks.length, index + radius + 1); i++) {
    const rise = peaks[i] - (peaks[i - 1] + peaks[i - 2]) * 0.5;
    if (rise > strongest) {
      strongest = rise;
      best = (i * duration) / peaks.length;
    }
  }
  return best;
}
export function seamLevels(peaks, start, end, duration) {
  const at = (t) => peaks[clamp(Math.floor((t * peaks.length) / duration), 0, peaks.length - 1)] || 0;
  const difference = Math.abs(at(start) - at(end));
  return difference > 0.16
    ? "The peak levels jump across this cut."
    : "The endpoint peaks are close in level.";
}
