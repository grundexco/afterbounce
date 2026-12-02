export const appearanceKey = "afterbounce.appearance.v1";
export const palettes = { fern: "Fern", graphite: "Graphite", amber: "Amber" };

export function appearance(value) {
  return {
    palette: Object.hasOwn(palettes, value?.palette) ? value.palette : "fern",
    motion: value?.motion === "reduce" ? "reduce" : "system",
  };
}
export function applyAppearance(value, documentRoot) {
  const { palette, motion } = appearance(value);
  documentRoot.dataset.theme = palette;
  documentRoot.dataset.motion = motion;
}

// Runs before first paint. Always validate values from browser storage.
export const initialAppearanceScript =
  "try{const v=JSON.parse(localStorage.getItem(" +
  JSON.stringify(appearanceKey) +
  ")||'{}'),r=document.documentElement;" +
  "if(" +
  JSON.stringify(Object.keys(palettes)) +
  ".includes(v?.palette))r.dataset.theme=v.palette;" +
  "if(v?.motion==='reduce')r.dataset.motion='reduce'}catch{}";
