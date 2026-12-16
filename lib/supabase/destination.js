import { uuidPattern } from "../hosted-validation.mjs";

export function guestMixId(value) {
  return typeof value === "string" && uuidPattern.test(value) ? value.toLowerCase() : undefined;
}

// Keep only recognized same-origin destinations after authentication.
export function workspaceDestination(value) {
  if (typeof value !== "string") return "/";
  try {
    const base = "https://afterbounce.invalid";
    const url = new URL(value, base);
    if (url.origin !== base || !value.startsWith("/")) return "/";
    if (url.pathname.startsWith("/guest-copy/")) {
      const source = url.pathname.slice("/guest-copy/".length);
      if (!uuidPattern.test(source)) return "/";
      const mixes = url.searchParams.getAll("mix");
      return workspacePath("/guest-copy/" + source.toLowerCase(), {
        mix: mixes.length === 1 ? guestMixId(mixes[0]) : undefined,
      });
    }
    if (
      url.pathname !== "/" &&
      url.pathname !== "/account" &&
      url.pathname !== "/profile" &&
      !/^\/hear\/[0-9a-f]{32}_[0-9a-f-]{36}\/[a-z0-9-]{1,55}$/.test(url.pathname) &&
      !/^\/settings\/(account|appearance|subscription|privacy|language|links)$/.test(url.pathname) &&
      !/^\/visualizer\/[\da-f-]{36}$/i.test(url.pathname)
    )
      return "/";
    return url.pathname + url.search;
  } catch {
    return "/";
  }
}

export function workspacePath(pathname, params) {
  const query = new URLSearchParams();
  for (const name of ["project", "view", "track", "mix", "start", "recipe", "fromRecipe", "note", "returnNote", "returnRecipe", "returnMix"]) {
    if (typeof params?.[name] === "string") query.set(name, params[name]);
  }
  return pathname + (query.size ? "?" + query.toString() : "");
}

export function onboardingPath(destination, replay = false) {
  const next = workspaceDestination(destination);
  const query = new URLSearchParams();
  if (replay) query.set("replay", "1");
  if (next !== "/") query.set("next", next);
  return "/onboarding" + (query.size ? "?" + query.toString() : "");
}

// An explicit replay can span a sign-in. Its own return path must still
// belong to the library, account, or studio, so nested replays cannot loop.
export function authDestination(value) {
  if (typeof value === "string" && value.startsWith("/onboarding?")) {
    const query = new URLSearchParams(value.slice("/onboarding?".length));
    if (query.get("replay") === "1") {
      return onboardingPath(query.get("next"), true);
    }
  }
  return workspaceDestination(value);
}

export function confirmationDestination(redirectTo, origin) {
  try {
    const callback = new URL(redirectTo);
    if (callback.origin === origin && callback.pathname === "/auth/callback")
      return authDestination(callback.searchParams.get("next"));
  } catch {
    // A confirmation email without a return address still opens the library.
  }
  return "/";
}
