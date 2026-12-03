import { uuidPattern } from "./hosted-validation.mjs";

export function trackLinkTarget({ mix, at }) {
  if (mix === undefined && at === undefined) return null;
  if (typeof mix !== "string" || !uuidPattern.test(mix))
    return { mix: null, at: null, message: "This link doesn’t identify a mix. The latest mix is open from the start." };
  if (at === undefined) return { mix: mix.toLowerCase(), at: null, message: "" };
  if (typeof at !== "string" || !/^\d{1,10}(?:\.\d{1,2})?$/.test(at))
    return { mix: mix.toLowerCase(), at: null, message: "This link has an invalid timestamp. The mix is open from the start." };
  return { mix: mix.toLowerCase(), at: Number(at), message: "" };
}

export function linkPlayhead(seconds, duration) {
  const lastPlayableTick = Math.max(0, Math.ceil(duration * 100) - 1);
  return Math.min(lastPlayableTick, Math.max(0, Math.round(seconds * 100))) / 100;
}
