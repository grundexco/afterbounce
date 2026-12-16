import {
  randomUUID,
  randomBytes,
  scrypt,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
import { uuid, txt } from "./hosted-validation.mjs";
import { AppError } from "./recipe-validation.mjs";
const derive = promisify(scrypt);
const hash = (value) => createHash("sha256").update(value).digest("hex");
export const folderFor = (owner) =>
  hash("afterbounce/private-room/" + owner).slice(0, 32);
export const unavailable = () =>
  new AppError("This listening link is unavailable.", 404);
export const unavailableStorage = () =>
  new AppError(
    "Private links are unavailable right now. Existing sharing settings are unchanged.",
    503,
  );
export function roomPath(key) {
  if (!/^[a-f0-9]{32}_[a-f0-9-]{36}$/.test(key)) throw unavailable();
  const [folder, id] = key.split("_");
  return folder + "/" + uuid(id) + ".json";
}
export function roomSummary(r) {
  return {
    key: r.key,
    title: r.title,
    slug: r.slug,
    artist: r.artist,
    created: r.created,
    expires: r.expires,
    role: r.role,
    inviteOnly: !!r.invite,
    protected: !!r.digest,
    count: r.ids.length,
    labels: r.labels,
  };
}
export async function roomSpec(owner, input, now = Date.now()) {
  if (
    !Array.isArray(input.ids) ||
    input.ids.length < 1 ||
    input.ids.length > 30
  )
    throw new AppError("Pick between 1 and 30 versions.");
  const ids = [...new Set(input.ids.map(uuid))];
  const title = txt(input.title, 100, "link name", true);
  const artist = txt(input.artist, 80, "credit");
  const slug = txt(input.slug, 55, "URL ending", true).toLowerCase();
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
    throw new AppError(
      "Use letters, numbers and single hyphens for the URL ending.",
    );
  const role = input.role;
  if (
    !["listener", "reviewer", "engineer", "producer", "artist"].includes(role)
  )
    throw new AppError("Choose a role.");
  const days = input.days;
  if (![0, 1, 7, 30].includes(days))
    throw new AppError("Choose when the link expires.");
  const email = txt(input.email, 254, "invited email").toLowerCase();
  if (
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    (!email && ["engineer", "producer", "artist"].includes(role))
  )
    throw new AppError("Invite a verified email for collaborator access.");
  const password = input.password;
  if (
    typeof password !== "string" ||
    (password &&
      (password.length < 10 || password.length > 128 || !password.trim()))
  )
    throw new AppError("Use 10 to 128 characters for a passphrase.");
  const key = folderFor(owner) + "_" + randomUUID(),
    salt = randomBytes(20).toString("hex");
  const digest = password
    ? (await derive(password, salt, 32)).toString("hex")
    : null;
  return {
    owner,
    key,
    ids,
    title,
    artist,
    slug,
    role,
    created: now,
    expires: days ? now + days * 86400000 : 0,
    invite: email ? hash(salt + email) : null,
    salt,
    digest,
    proof: randomBytes(32).toString("hex"),
  };
}
export function liveRoom(r, key, now = Date.now()) {
  if (
    !r ||
    r.key !== key ||
    folderFor(r.owner) !== key.split("_")[0] ||
    (r.expires && now >= r.expires)
  )
    throw unavailable();
  return r;
}
export function checkInvite(r, account) {
  if (
    r.invite &&
    (!account?.verifiedEmail ||
      hash(r.salt + account.verifiedEmail.trim().toLowerCase()) !== r.invite)
  )
    throw new AppError(
      "Sign in with the invited, verified email to open this link.",
      401,
    );
}
export function checkPermission(r, id, action) {
  if (!r.ids.includes(id)) throw unavailable();
  if (
    (action === "comments" && r.role === "listener") ||
    (action === "download" && r.role !== "engineer") ||
    (action === "resolve" && (r.role !== "producer" || !r.invite))
  )
    throw new AppError("This role does not allow that action.", 403);
}
export async function passwordMatches(room, pass) {
  if (typeof pass !== "string" || !room.digest || pass.length > 128)
    return false;
  return timingSafeEqual(
    await derive(pass, room.salt, 32),
    Buffer.from(room.digest, "hex"),
  );
}
// No persistent identifiers or addresses. Backstop the hosting provider’s
// request limits with short, bounded per-instance write and unlock budgets.
const limits = new Map();
export function throttle(key, limit, now = Date.now()) {
  let bucket = limits.get(key);
  if (!bucket || bucket.end <= now) {
    if (limits.size > 4096) limits.delete(limits.keys().next().value);
    bucket = { end: now + 60000, count: 0 };
    limits.set(key, bucket);
  }
  if (++bucket.count > limit)
    throw new AppError("Too many attempts. Try again in a minute.", 429);
}
export function canReadRoom(req, r) {
  const cookie = "ab-room-" + r.key + "=";
  const proof = (req.headers.get("cookie") || "")
    .split(/;\s*/)
    .find((k) => k.startsWith(cookie))
    ?.slice(cookie.length);
  return !r.digest || proof === r.proof;
}
export function roomCookie(r, secure) {
  return (
    "ab-room-" +
    r.key +
    "=" +
    r.proof +
    "; Path=/api/rooms/" +
    r.key +
    "; HttpOnly; SameSite=Strict; Max-Age=21600" +
    (secure ? "; Secure" : "")
  );
}
