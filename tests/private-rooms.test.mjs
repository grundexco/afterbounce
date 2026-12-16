import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  roomSpec,
  roomSummary,
  liveRoom,
  roomPath,
  checkInvite,
  checkPermission,
  passwordMatches,
  throttle,
  canReadRoom,
  roomCookie,
} from "../lib/private-rooms.mjs";
import { needsChallenge } from "../lib/supabase/assurance.mjs";
const owner = randomUUID(),
  id = randomUUID(),
  base = {
    ids: [id],
    title: "Mix check",
    slug: "mix-check",
    role: "listener",
    days: 1,
    password: "",
  };
test("A snapshot never grants a later upload or a role upgrade", async () => {
  const r = await roomSpec(owner, base, 100);
  checkPermission(r, id, "audio");
  assert.throws(() => checkPermission(r, randomUUID(), "audio"), {
    status: 404,
  });
  for (const action of ["comments", "download"])
    assert.throws(() => checkPermission(r, id, action), { status: 403 });
  assert.equal(liveRoom(r, r.key, 86400099), r);
  assert.throws(() => liveRoom(r, r.key, 86400100), { status: 404 });
  assert.throws(() => roomPath("../private/room"));
  assert.throws(() => checkPermission(r, id, "resolve"), { status: 403 });
  await assert.rejects(roomSpec(owner, { ...base, role: "producer" }));
  assert.throws(() => liveRoom(null, r.key));
  await assert.rejects(roomSpec(owner, { ...base, role: "engineer" }));
  await assert.rejects(roomSpec(owner, { ...base, days: 365 }));
});
test("Passphrase, email and access proof are independent and omitted from public fields", async () => {
  const password = "just-a-fixture",
    email = "test@example.invalid";
  const r = await roomSpec(owner, {
    ...base,
    email,
    password,
    role: "engineer",
  });
  assert(
    !JSON.stringify(r).includes(password) && !JSON.stringify(r).includes(email),
  );
  for (const k of ["invite", "salt", "proof", "owner", "digest"])
    assert(!Object.hasOwn(roomSummary(r), k));
  assert.throws(() => checkInvite(r, { email }), { status: 401 });
  checkInvite(r, { verifiedEmail: email.toUpperCase() });
  assert(await passwordMatches(r, password));
  assert(!(await passwordMatches(r, "incorrect")));
  const cookie = roomCookie(r, true);
  assert.match(cookie, /HttpOnly; SameSite=Strict; Max-Age=21600; Secure/);
  const req = new Request("https://example.invalid/", {
    headers: { cookie: cookie.split(";")[0] },
  });
  assert(canReadRoom(req, r));
  assert(!canReadRoom(req, { ...r, key: "other" }));
  checkPermission(r, id, "download");
});
test("The write budget expires, and only a server-verified second factor completes sign-in", async () => {
  const key = randomUUID();
  throttle(key, 1, 0);
  assert.throws(() => throttle(key, 1, 1), { status: 429 });
  throttle(key, 1, 60000);
  const user = { id: owner, factors: [{ status: "verified" }] };
  const auth = (aal, sub = owner) => ({
    getClaims: async () => ({ data: { claims: { sub, aal } } }),
  });
  assert(await needsChallenge(auth("aal1"), user));
  assert(await needsChallenge(auth("aal2", "other"), user));
  assert(!(await needsChallenge(auth("aal2"), user)));
});
