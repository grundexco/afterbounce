import { uuidPattern } from "./hosted-validation.mjs";

// The fragment identifies a moment only within the room's current, authorized manifest.
export function resolveProjectMoment(hash, tracks) {
  if (!hash) return { moment: null, message: "" };
  const chooseMix = tracks.length ? " Choose a current mix below." : "";
  const invalid = { moment: null, message: "This moment link is incomplete." + chooseMix };
  if (hash.length > 256) return invalid;
  const params = new URLSearchParams(hash.slice(1));
  const trackId = params.get("track");
  const versionId = params.get("mix");
  const time = params.get("t");
  if (params.size !== 3 || !uuidPattern.test(trackId) || !uuidPattern.test(versionId) ||
      !/^\d+(?:\.\d{1,2})?$/.test(time)) return invalid;
  const row = tracks.find(item => item.id === trackId.toLowerCase() && item.version_id === versionId.toLowerCase());
  if (!row) return { moment: null, message: "This linked mix is no longer in this project." + chooseMix };
  const seconds = Number(time);
  if (!Number.isFinite(seconds) || seconds >= row.duration)
    return { moment: null, message: "This moment is outside the mix. Choose a new position." };
  return { moment: { trackId: row.id, versionId: row.version_id, seconds }, message: "" };
}

export function projectMomentLink(roomUrl, trackId, mix, position) {
  const url = new URL(roomUrl);
  // A finished track has no more audio at duration itself. Link its last playable hundredth.
  const durationTick = Math.floor(mix.duration * 100);
  const lastTick = durationTick / 100 < mix.duration ? durationTick : durationTick - 1;
  const seconds = Math.max(0, Math.min(Math.round(position * 100), lastTick)) / 100;
  url.search = "";
  url.hash = new URLSearchParams({ track: trackId, mix: mix.id, t: String(seconds) }).toString();
  return { href: url.href, seconds };
}
