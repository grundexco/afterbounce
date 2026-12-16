import { titleFromFilename } from "./project-titles.mjs";

export const stages = ["Idea", "In progress", "Mixing", "Finished", "Released"];
export const takeOf = (t) =>
  t.versions.find(
    (v) => v.id === (t.approved_version_id || t.current_version_id),
  ) || t.versions[0];
export const normalize = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/♯/g, "#")
    .replace(/♭/g, "b")
    .replace(/(\d)\s*bpm\b/g, "$1")
    .trim();

export function matches(t, group, info = {}, query = "") {
  const index = normalize(
    [
      t.title,
      group?.name,
      group?.genre,
      info.people,
      info.genre,
      info.collection,
      info.stage || stages[0],
      t.tags,
      ...t.versions.flatMap((v) => [
        v.filename,
        v.label,
        v.bpm,
        v.musical_key,
        ...(v.comments || []).map((c) => c.author),
      ]),
    ]
      .filter(Boolean)
      .join(" "),
  );
  return normalize(query)
    .split(/\s+/)
    .every((word) => index.includes(word));
}
export function versionHint(name, tracks) {
  const title = titleFromFilename(name);
  const suffix =
    /^(.+?)[\s._-]+((?:v(?:er(?:sion)?)?|mix|rev|bounce|master|final)[ ._-]*\d+(?:\.\d+)?|master|final)$/i;
  const match = title.match(suffix);
  if (!match) return null;
  const root = normalize(match[1]);
  let found = tracks.filter((t) => normalize(t.title) === root);
  // A producer may have started by importing "Song V1". Never infer a
  // destination from two competing numbered tracks or from plain numbers.
  if (!found.length)
    found = tracks.filter((t) => {
      const earlier = t.title.match(suffix);
      return earlier && normalize(earlier[1]) === root && normalize(t.title) !== normalize(title);
    });
  return found.length === 1
    ? { id: found[0].id, title: found[0].title, label: match[2] }
    : null;
}
export function libraryUsage(tracks) {
  const all = tracks.flatMap((t) => t.versions),
    fingerprints = new Map();
  for (const v of all) {
    if (!v.size || !v.duration || !v.peaks?.length) continue;
    const fingerprint = [v.size, v.duration.toFixed(3), ...v.peaks].join("/");
    if (!fingerprints.has(fingerprint)) fingerprints.set(fingerprint, []);
    fingerprints.get(fingerprint).push(v);
  }
  return {
    bytes: all.reduce((sum, v) => sum + (v.size || 0), 0),
    versions: all.length,
    duplicates: [...fingerprints.values()].filter((g) => g.length > 1),
  };
}
export function restoreIndex(data, tracks) {
  if (data?.format !== "afterbounce-1" || !data.items)
    throw new Error("Choose an Afterbounce library backup.");
  const items = {};
  for (const { id } of tracks) {
    const row = data.items[id];
    if (!row) continue;
    const result = {};
    for (const field of ["genre", "people", "collection", "stage", "bin"])
      if (typeof row[field] === "string")
        result[field] = row[field].slice(0, 100);
    items[id] = result;
  }
  return items;
}

export function backupIndex(selected, items, groups) {
  const ids = new Set(selected.map((t) => t.id));
  const format = "afterbounce-1";
  return {
    format,
    items: restoreIndex({ format, items }, selected),
    projects: groups
      .map(({ id, name, track_ids }) => ({
        id,
        name,
        track_ids: track_ids.filter((id) => ids.has(id)),
      }))
      .filter((g) => g.track_ids.length),
    tracks: [],
  };
}
