const prefix = "data:image/jpeg;base64,";
export const profileImageMaxBytes = Object.freeze({
  avatar: 96 * 1024,
  banner: 256 * 1024,
});

export function profileImage(value, kind) {
  if (value === null || value === "") return null;
  const limit = profileImageMaxBytes[kind];
  const label = kind === "avatar" ? "profile photo" : "profile banner";
  if (
    !limit ||
    typeof value !== "string" ||
    !value.startsWith(prefix) ||
    value.length > prefix.length + Math.ceil(limit / 3) * 4
  )
    throw new Error(`Choose a smaller JPEG for your ${label}.`);
  const encoded = value.slice(prefix.length);
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) && encoded.length % 4 === 0) {
    const bytes = atob(encoded);
    if (
      bytes.length <= limit &&
      bytes.startsWith("\xff\xd8\xff") &&
      bytes.endsWith("\xff\xd9")
    )
      return value;
  }
  throw new Error(`Choose a valid JPEG for your ${label}.`);
}
