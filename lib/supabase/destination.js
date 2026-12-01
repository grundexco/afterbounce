// Keep only same-origin library and editor destinations after authentication.
export function workspaceDestination(value) {
  if (typeof value !== "string") return "/";
  try {
    const base = "https://afterbounce.invalid";
    const url = new URL(value, base);
    if (url.origin !== base || !value.startsWith("/")) return "/";
    if (
      url.pathname !== "/" &&
      url.pathname !== "/account" &&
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
  for (const name of ["track", "mix", "start", "recipe"]) {
    if (typeof params?.[name] === "string") query.set(name, params[name]);
  }
  return pathname + (query.size ? "?" + query.toString() : "");
}
