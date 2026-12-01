import assert from "node:assert/strict";
import test from "node:test";
import { verifyAccountOwner } from "../lib/supabase/account-owner.js";

test("a previously displayed producer cannot obtain the switched account's mutation client", async () => {
  const auth = { getUser: async () => ({ data: { user: { id: "current" } } }) };
  for (const displayed of [undefined, "", "previous"]) {
    const result = await verifyAccountOwner(auth, displayed);
    assert.equal(result.status, 409);
    assert.equal(result.auth, undefined);
  }
  const own = await verifyAccountOwner(auth, "current");
  assert.equal(own.auth, auth);
  assert.equal(own.user.id, "current");
});

test("account changes stop when authentication has expired or the service cannot verify it", async () => {
  for (const [failure, status] of [
    [{ status: 401 }, 409],
    [{ status: 503 }, 503],
  ]) {
    const auth = {
      getUser: async () => ({ data: { user: null }, error: failure }),
    };
    const result = await verifyAccountOwner(auth, "previous");
    assert.equal(result.status, status);
    assert.equal(result.auth, undefined);
  }
});
