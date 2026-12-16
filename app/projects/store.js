export async function libraryRequest(path, method = "GET", data) {
  const response = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body)
    throw new Error(body?.error || "Couldn’t open the library. Try again.");
  return body;
}
export function groupProjects(tracks, projects) {
  const filed = new Set(projects.flatMap((p) => p.track_ids));
  const loose = tracks.filter((t) => !filed.has(t.id));
  return loose.length
    ? [
        ...projects,
        {
          id: "unfiled",
          name: "Unfiled tracks",
          track_ids: loose.map((t) => t.id),
        },
      ]
    : projects;
}
export const activeMix = (t) =>
  t?.versions.find(
    (v) => v.id === (t.approved_version_id || t.current_version_id),
  ) || t?.versions[0];

export const wholeMark = "[Whole track] ";
export const wholeNote = (n) => n.time === 0 && n.body.startsWith(wholeMark);
export const clock = (t) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
export function stamp(time) {
  const ticks = Math.round(time * 100);
  return clock(ticks / 100) + "." + String(ticks % 100).padStart(2, "0");
}
