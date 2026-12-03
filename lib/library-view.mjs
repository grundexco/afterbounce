import { guestResetKey } from "./producer-profile.mjs";

export const defaultView = Object.freeze({
  query: "",
  tagFilter: "",
  sort: "recent",
});
const projectView = Object.freeze({ ...defaultView, sort: "project" });
export function defaultLibraryView(project, view) {
  return project && view === "all" ? projectView : defaultView;
}
const storagePrefix = (owner) => "afterbounce.browse." + owner + ".";
const storageKey = (owner, project, view) =>
  storagePrefix(owner) + JSON.stringify([project, view]);
function guestEpoch(owner) {
  return owner === "guest" ? localStorage.getItem(guestResetKey) : null;
}

// Searches belong to this tab and producer. Studio and browser navigation can
// recover the originating view without sending search terms in page URLs.
export function readLibraryView(owner, project, view) {
  const fallback = defaultLibraryView(project, view);
  try {
    const key = storageKey(owner, project, view);
    const value = JSON.parse(sessionStorage.getItem(key));
    if (value && value.epoch === guestEpoch(owner)) {
      return {
        query: typeof value.query === "string" ? value.query : "",
        tagFilter: typeof value.tagFilter === "string" ? value.tagFilter : "",
        sort: ["recent", "title", "tempo"].includes(value.sort) ? value.sort : fallback.sort,
      };
    }
    sessionStorage.removeItem(key);
  } catch {
    // The active page still works when browser storage is disabled.
  }
  return fallback;
}

export function rememberLibraryView(owner, project, view, options) {
  try {
    const key = storageKey(owner, project, view);
    if (!options.query && !options.tagFilter && options.sort === defaultLibraryView(project, view).sort)
      sessionStorage.removeItem(key);
    else
      sessionStorage.setItem(
        key,
        JSON.stringify({ ...options, epoch: guestEpoch(owner) }),
      );
  } catch {
    // In-page controls do not depend on persistent storage.
  }
}

export function clearLibraryViews(owner) {
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(storagePrefix(owner))) sessionStorage.removeItem(key);
  } catch {
    // The browser can disable storage between opening and clearing a workspace.
  }
}

export const trackLayoutKey = (owner) => "afterbounce.track-layout." + owner;

export function readTrackLayout(owner) {
  try {
    const saved = JSON.parse(localStorage.getItem(trackLayoutKey(owner)));
    if (saved?.layout === "list" && saved.epoch === guestEpoch(owner)) return "list";
  } catch {
    // Storage is optional in private browsing.
  }
  return "sheet";
}

export function rememberTrackLayout(owner, layout) {
  try {
    if (layout === "list") {
      localStorage.setItem(trackLayoutKey(owner), JSON.stringify({ layout, epoch: guestEpoch(owner) }));
    } else {
      localStorage.removeItem(trackLayoutKey(owner));
    }
  } catch {
    // The selected layout still works for this visit.
  }
}
