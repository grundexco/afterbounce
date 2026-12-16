import { AppError } from "./recipe-validation.mjs";

// Each URL grants access independently. A track may still be audible through
// a project after its own link is revoked. Never group records by title.
export function linkDirectory(projects, tracks, profile) {
  const byId = new Map(tracks.map((track) => [track.id, track]));
  const folder = new Map();
  const links = [];
  for (const project of projects) {
    for (const id of project.track_ids) folder.set(id, project);
    if (!project.share_token) continue;
    const members = project.track_ids.map((id) => byId.get(id)).filter(Boolean);
    links.push({
      kind: "project",
      id: project.id,
      title: project.name,
      token: project.share_token,
      revision: project.share_revision,
      members: members.map((t) => ({
        title: t.title,
        mix: t.mix,
        direct: Boolean(t.share_token),
      })),
    });
  }
  for (const t of tracks) {
    if (!t.share_token) continue;
    const project = folder.get(t.id);
    links.push({
      kind: "track",
      id: t.id,
      title: t.title,
      token: t.share_token,
      project: project?.name,
      inSharedProject: Boolean(project?.share_token),
      featured: Boolean(
        profile?.published && profile.featured_token === t.share_token,
      ),
      added: t.created_at,
      versions: t.versions,
      mix: t.mix,
      allow_comments: Boolean(t.allow_comments),
      downloads: Boolean(t.downloads),
    });
  }
  return links.sort(
    (a, b) =>
      a.title.localeCompare(b.title) ||
      a.kind.localeCompare(b.kind) ||
      a.id.localeCompare(b.id),
  );
}

// This screen can only change an existing link. A stale tab must never edit
// a replacement link, or turn sharing back on.
export function linkChange(fields) {
  if (typeof fields?.token !== "string" || !fields.token)
    throw new AppError("Refresh the link list and try again.", 409);
  const keys = Object.keys(fields).filter((k) => k !== "token");
  const [field] = keys;
  if (keys.length === 1) {
    if (field === "enabled" && fields.enabled === false)
      return { share_token: null };
    if (
      ["allow_comments", "downloads"].includes(field) &&
      typeof fields[field] === "boolean"
    )
      return { [field]: fields[field] };
  }
  throw new AppError("Choose one link setting at a time.");
}

export function linkChanged() {
  return new AppError(
    "This link changed. Refresh the list to see its current settings.",
    409,
  );
}
