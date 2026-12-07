export const appearanceKey = "afterbounce.appearance.v1";
export const defaultMode = "light";
export const palettes = { fern: "Fern", graphite: "Graphite", amber: "Amber" };
export const modes = ["dark", "light", "system"];
export const lightMediaQuery = "(prefers-color-scheme: light)";

export function appearance(value) {
  return {
    mode: modes.includes(value?.mode) ? value.mode : defaultMode,
    palette: Object.hasOwn(palettes, value?.palette) ? value.palette : "fern",
    intensity: typeof value?.intensity === "number" && Number.isFinite(value.intensity) && value.intensity >= 0 && value.intensity <= 1
      ? Math.round(value.intensity * 20) / 20 : .85,
    motion: value?.motion === "reduce" ? "reduce" : "system",
  };
}

export function newHookIntensity() {
  try { return appearance(JSON.parse(localStorage.getItem(appearanceKey))).intensity; }
  catch { return appearance().intensity; }
}

export function applyAppearance(value, documentRoot, systemIsLight = false) {
  const { mode, palette, motion } = appearance(value);
  documentRoot.dataset.modePreference = mode;
  documentRoot.dataset.mode = mode === "system" ? (systemIsLight ? "light" : "dark") : mode;
  documentRoot.dataset.theme = palette;
  documentRoot.dataset.motion = motion;
}

// Keep the stored palette and set the resolved mode before the first paint.
export const initialAppearanceScript = `{
  let v;
  try{v=JSON.parse(localStorage.getItem(${JSON.stringify(appearanceKey)}));}catch{}
  const r=document.documentElement.dataset;
  const mode=${JSON.stringify(modes)}.includes(v?.mode)?v.mode:${JSON.stringify(defaultMode)};
  r.modePreference=mode;
  r.mode=mode==="system"?(matchMedia(${JSON.stringify(lightMediaQuery)}).matches?"light":"dark"):mode;
  r.theme=${JSON.stringify(Object.keys(palettes))}.includes(v?.palette)?v.palette:"fern";
  r.motion=v?.motion==="reduce"?"reduce":"system";
}`;
