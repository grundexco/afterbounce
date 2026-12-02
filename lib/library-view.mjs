import { guestResetKey } from "./producer-profile.mjs";

export const defaultView = Object.freeze({
  query: "",
  tagFilter: "",
  sort: "recent",
});
const storagePrefix = (owner) => "afterbounce.browse." + owner + ".";
const storageKey = (owner, project, view) =>
  storagePrefix(owner) + JSON.stringify([project, view]);
function guestEpoch(owner) {
  return owner === "guest" ? localStorage.getItem(guestResetKey) : null;
}

// Searches belong to this tab and producer. Studio and browser navigation can
// recover the originating view without sending search terms in page URLs.
export function readLibraryView(owner, project, view) {
  try {
    const key = storageKey(owner, project, view);
    const value = JSON.parse(sessionStorage.getItem(key));
    if (value && value.epoch === guestEpoch(owner)) {
      return {
        query: typeof value.query === "string" ? value.query : "",
        tagFilter: typeof value.tagFilter === "string" ? value.tagFilter : "",
        sort: ["title", "tempo"].includes(value.sort) ? value.sort : "recent",
      };
    }
    sessionStorage.removeItem(key);
  } catch {
    // The active page still works when browser storage is disabled.
  }
  return defaultView;
}

export function rememberLibraryView(owner, project, view, options) {
  try {
    const key = storageKey(owner, project, view);
    if (!options.query && !options.tagFilter && options.sort === "recent")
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
