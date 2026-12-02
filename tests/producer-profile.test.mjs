import assert from "node:assert/strict";
import test from "node:test";
import {
  blankProfile,
  clearGuestProfile,
  guestProfileKey,
  guestResetKey,
  profileValues,
  safeWebsite,
} from "../lib/producer-profile.mjs";

test("profiles begin private, normalize handles, and require a valid handle before publishing", () => {
  const draft = blankProfile("Night Signal");
  assert.equal(profileValues(draft).published, false);
  assert.equal(profileValues(draft).handle, null);
  assert.throws(() => profileValues({ ...draft, published: true }));
  assert.equal(
    profileValues({ ...draft, handle: " Night-SIGNAL ", published: true })
      .handle,
    "night-signal",
  );
  assert.throws(() => profileValues({ ...draft, handle: "wrong/name" }));
  assert.throws(() => profileValues({ ...draft, artist_name: "  " }));
  assert.throws(() => profileValues({ ...draft, sleeve: "constructor" }));
  assert.throws(() =>
    profileValues({ ...draft, featured_token: "unrecognized" }),
  );
});
test("public links only render well-formed HTTPS addresses without credentials", () => {
  for (const entry of [
    "javascript:alert(1)",
    "data:text/html,a",
    "https://user:pw@music.example",
    "https://example.com\\@another.example",
    "foo bar.com",
  ])
    assert.equal(safeWebsite(entry), "");
  assert.equal(safeWebsite("music.example/sets"), "https://music.example/sets");
});

test("clearing the guest workspace removes the guest identity and signals open editors on every clear", () => {
  const localKey = "afterbounce.producerProfile.local.v1";
  const data = new Map([
    [localKey, "Local name"],
    [guestProfileKey, "Guest name"],
  ]);
  const storage = {
    removeItem: (key) => data.delete(key),
    setItem: (key, value) => data.set(key, value),
  };
  clearGuestProfile(storage);
  assert.equal(data.has(guestProfileKey), false);
  assert.equal(data.get(localKey), "Local name");
  const first = data.get(guestResetKey);
  assert.ok(first);
  clearGuestProfile(storage);
  assert.notEqual(data.get(guestResetKey), first);
});
