// Freeze the displayed values in the recipe. The source recording stays unchanged.
export function mixMusic(mix, flags = {}) {
  return { bpm: mix?.bpm || null, key: mix?.musical_key || "",
    showBpm: Boolean(flags.showBpm && mix?.bpm), showKey: Boolean(flags.showKey && mix?.musical_key) };
}
export function musicLine(info) {
  if (!info) return "";
  return [info.showBpm && Number.isFinite(info.bpm) && info.bpm>=20 && info.bpm<=300 ? info.bpm+" BPM" : "",
    info.showKey && typeof info.key==="string" ? info.key.trim() : ""].filter(Boolean).join("   /   ");
}
