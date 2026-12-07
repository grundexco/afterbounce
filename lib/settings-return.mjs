import { guestResetKey } from "./producer-profile.mjs";

// Keep this in the same per-owner namespace that is cleared when leaving an account.
const storageKey = (owner) => "afterbounce.browse." + owner + ".settings-return";
const epoch = (owner) => owner === "guest" ? localStorage.getItem(guestResetKey) : null;
const id = (value) => typeof value === "string" && /^[\w-]{1,128}$/.test(value) ? value : null;
const seconds = (value) => Number.isFinite(value) && value >= 0 ? value : null;

export function settingsReturnId(value) {
  return typeof value === "string" &&
    /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value)
    ? value : null;
}

function workspacePlace(value) {
  const project = id(value?.project) || "";
  const view = ["shared", "review"].includes(value?.view) ? value.view : "all";
  const track = id(value?.track);
  const mix = track && id(value.mix);
  const note = mix && id(value.note);
  const origin = value?.sheetOrigin;
  const preview = value?.sheetPreview;
  return {
    project, view, track, mix, note,
    fromMix: note && id(value.fromMix),
    time: mix && seconds(value.time),
    sheetOrigin: track && origin?.trackId === track && origin.folder === project &&
      origin.view === view && id(origin.noteId)
      ? { folder: project, view, trackId: track, noteId: origin.noteId } : null,
    reviewRow: view === "review" ? id(value?.reviewRow) : null,
    sheetPreview: !track && id(preview?.trackId) && id(preview.mixId) && seconds(preview.time) !== null
      ? { trackId: preview.trackId, mixId: preview.mixId, time: preview.time } : null,
  };
}

export function saveSettingsReturn(owner, value) {
  if (!id(owner)) return null;
  try {
    const token = crypto.randomUUID();
    const record = { token, epoch: epoch(owner), place: workspacePlace(value) };
    sessionStorage.setItem(storageKey(owner), JSON.stringify(record));
    return token;
  } catch {
    return null;
  }
}

export function readSettingsReturn(owner, token) {
  if (!id(owner) || !settingsReturnId(token)) return null;
  try {
    const key = storageKey(owner);
    const record = JSON.parse(sessionStorage.getItem(key));
    if (!record || record.token !== token || !record.place) return null;
    if (record.epoch !== epoch(owner)) {
      sessionStorage.removeItem(key);
      return null;
    }
    return workspacePlace(record.place);
  } catch {
    return null;
  }
}

export function workspaceReturnHref(owner, snapshot) {
  const place = workspacePlace(snapshot);
  const params = new URLSearchParams();
  for (const key of ["project", "view", "track", "mix", "note", "fromMix"]) {
    if (place[key] && !(key === "view" && place.view === "all")) params.set(key, place[key]);
  }
  const path = owner === "guest" ? "/try" : "/";
  return params.size ? path + "?" + params : path;
}

// Settings use a visit alone. The welcome guide also carries a bookmarkable mix as a fallback.
export function workspaceResumePlace(owner, query) {
  const saved = readSettingsReturn(owner, query.get("resume"));
  if (!["project", "view", "track", "mix", "note"].some(key => query.has(key))) return saved;
  const explicit = workspacePlace(Object.fromEntries(query));
  return saved && workspaceReturnHref(owner, saved) === workspaceReturnHref(owner, explicit)
    ? saved : explicit;
}
