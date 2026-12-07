import { settingsReturnId } from "./settings-return.mjs";
import { workspaceDestination } from "./supabase/destination.js";

// Only the replay exit uses this label. First-run completion keeps its own actions.
export function replayBackLabel(next) {
  const url = new URL(workspaceDestination(next), "https://afterbounce.invalid");
  if (url.pathname !== "/") return "workspace";
  if (url.searchParams.has("track") && url.searchParams.has("mix")) return "mix";
  if (url.searchParams.has("project")) return "project";
  if (url.searchParams.get("view") === "review") return "Needs review";
  if (url.searchParams.get("view") === "shared") return "shared tracks";
  return "library";
}

// The server can render the complete exit link before the guide becomes interactive.
export function replayReturnHref(next, token) {
  const path = workspaceDestination(next);
  if (!settingsReturnId(token) || !(path === "/" || path.startsWith("/?"))) return path;
  const url = new URL(path, "https://afterbounce.invalid");
  url.searchParams.set("resume", token);
  return url.pathname + url.search;
}
