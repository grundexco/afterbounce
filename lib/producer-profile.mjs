import { profileImage } from "./profile-image.mjs";

export const sleeves = {
  fern: "Fern",
  clay: "Clay",
  ink: "Slate",
  ochre: "Ochre",
};
export const localProfileKey = "afterbounce.producerProfile.local.v1";
export const photoChangeChannel = "afterbounce.profilePhotoChanged";
export const guestProfileKey = "afterbounce.producerProfile.guest.v1";
export const guestResetKey = "afterbounce.guest.lastReset";

export function clearGuestProfile(storage) {
  storage.removeItem(guestProfileKey);
  // Notify open editors even when a draft was typed but never saved.
  storage.setItem(guestResetKey, crypto.randomUUID());
}

export const handlePattern = /^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$/;

export function blankProfile(name = "") {
  return {
    artist_name: name,
    handle: "",
    role: "",
    location: "",
    bio: "",
    website: "",
    sleeve: "fern",
    avatar_image: null,
    banner_image: null,
    featured_token: "",
    published: false,
    revision: 0,
  };
}

export function safeWebsite(value) {
  const input = typeof value === "string" ? value.trim() : "";
  if (!input) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(input) && !/^https:\/\//i.test(input))
    return "";
  try {
    const url = new URL(
      /^https:\/\//i.test(input) ? input : "https://" + input,
    );
    if (
      !url.hostname.includes(".") ||
      url.username ||
      url.password ||
      /[\s\\]/.test(input) ||
      url.href.length > 500
    )
      return "";
    return url.href;
  } catch {
    return "";
  }
}

export function profileValues(input) {
  if (!input || typeof input !== "object")
    throw new Error("Enter your profile details.");
  const values = {};
  for (const [field, max] of Object.entries({
    artist_name: 80,
    role: 60,
    location: 80,
    bio: 360,
  })) {
    const value = input[field];
    if (typeof value !== "string" || value.trim().length > max)
      throw new Error("Check the length of your profile details.");
    values[field] = value.trim();
  }
  if (!values.artist_name)
    throw new Error("Enter an artist name for your profile.");
  const handle =
    typeof input.handle === "string" ? input.handle.trim().toLowerCase() : "";
  if ((handle || input.published) && !handlePattern.test(handle)) {
    throw new Error(
      "Use 3–30 letters, numbers, hyphens or underscores for your handle. Start and end with a letter or number.",
    );
  }
  const website = safeWebsite(input.website);
  if (input.website?.trim() && !website)
    throw new Error(
      "Use a valid HTTPS website, such as https://music.example.com.",
    );
  if (!Object.hasOwn(sleeves, input.sleeve))
    throw new Error("Choose a sleeve color.");
  const token = input.featured_token || null;
  if (token && !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(token))
    throw new Error("Choose a shared track from your library.");
  if (typeof input.published !== "boolean")
    throw new Error("Choose your profile visibility.");
  for (const kind of ["avatar", "banner"]) {
    const field = kind + "_image";
    if (Object.hasOwn(input, field))
      values[field] = profileImage(input[field], kind);
  }
  return {
    ...values,
    handle: handle || null,
    website,
    sleeve: input.sleeve,
    published: input.published,
    featured_token: token,
  };
}
