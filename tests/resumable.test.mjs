import test from "node:test";
import assert from "node:assert/strict";
import { sendChunks, chunkBytes } from "../lib/resumable.mjs";
test("A lost chunk response resumes from Storage's offset without sending bytes twice", async (t) => {
  const config = { key: "fixture", url: "https://storage.invalid" },
    entry = {
      ticket: { mime: "audio/wav", token: "fixture", path: "qa/test.wav" },
    };
  const file = new Blob([new Uint8Array(chunkBytes + 12)]),
    progress = [],
    calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const target = new URL(url);
    assert.equal(target.origin, config.url);
    assert.equal(options.headers["x-signature"], entry.ticket.token);
    calls.push(options.method);
    if (options.method === "POST") {
      assert.equal(target.pathname, "/storage/v1/upload/resumable/sign");
      return new Response(null, {
        status: 201,
        headers: { location: "/storage/v1/upload/resumable/sign/fixture" },
      });
    }
    if (options.method === "HEAD")
      return new Response(null, {
        headers: { "Upload-Offset": String(chunkBytes) },
      });
    if (options.headers["Upload-Offset"] === "0") throw Error("Lost response");
    assert.equal(options.body.size, 12);
    return new Response(null, {
      status: 204,
      headers: { "Upload-Offset": String(file.size) },
    });
  });
  assert(await sendChunks(file, entry, config, (p) => progress.push(p)));
  assert.deepEqual(calls, ["POST", "PATCH", "HEAD", "PATCH"]);
  assert.equal(progress.at(-1), 1);
});
