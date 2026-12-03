import { test } from "node:test";
import assert from "node:assert/strict";
import { audioFile, uploadMetadata, versionPatch } from "../lib/hosted-validation.mjs";
import { GET, POST } from "../app/api/[...path]/route.js";

const id = "00000000-0000-4000-8000-000000000001";
const query = (path, method = "GET", data) => {
  const req = new Request(`https://studio.example/api/${path}`, {
    method,
    headers: { host: "studio.example", "content-type": "application/json" },
    body: data ? JSON.stringify(data) : undefined,
  });
  return (method === "POST" ? POST : GET)(req, {
    params: Promise.resolve({ path: path.split("?")[0].split("/") }),
  });
};

test("hosted storage metadata accepts canonical audio and validates a decoded waveform", () => {
  const metadata = {
    filename: "TEST.WAV",
    size: 12,
    duration: 2.000625,
    peaks: Array(160).fill(0.42),
    title: "A",
    bpm: "135",
  };
  assert.equal(uploadMetadata(metadata).change_note, "");
  assert.equal(uploadMetadata(metadata).mime, "audio/wav");
  assert.equal(uploadMetadata(metadata).duration, 2.000625);
  assert.throws(() => uploadMetadata({ ...metadata, peaks: [0.1] }));
  assert.throws(() => uploadMetadata({ ...metadata, duration: 601 }));
  assert.throws(() => audioFile({ ...metadata, size: 52428801 }));
});

test("mix note edits validate text without replacing other version details", () => {
  const limit = "a".repeat(500);
  assert.deepEqual(versionPatch({ change_note: "  " + limit + "\n" }), { change_note: limit });
  assert.deepEqual(versionPatch({ change_note: "" }), { change_note: "" });
  assert.deepEqual(versionPatch({ bpm: 90 }), { bpm: 90 });
  assert.throws(() => versionPatch({ change_note: limit + "x" }), /500/);
  assert.throws(() => versionPatch({ change_note: {} }), /plain text/);
});

test("hosted API fails closed without platform credentials, without initializing a local library", async (t) => {
  t.mock.method(console, "error", () => {});
  process.env.AFTERBOUNCE_MODE = "hosted";
  delete process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await query("library");
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /configuration/);
});

test("listening links check download permission before requesting a signed URL and keep guest reads scoped", async (t) => {
  process.env.AFTERBOUNCE_MODE = "hosted";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:65431";
  process.env.SUPABASE_SECRET_KEY = "fake-server-only-test-key";
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url || input);
    calls.push(url);
    if (url.pathname === "/rest/v1/ab_versions")
      return Response.json([
        {
          media_key: "test/object.wav",
          filename: "mix.wav",
          track: { downloads: false },
        },
      ]);
    if (url.pathname === "/rest/v1/ab_tracks")
      return Response.json([{ id, title: "Test", versions: [] }]);
    throw new Error("Unexpected remote request");
  });
  let response = await query(`audio/${id}?share=${id}&download=1`);
  assert.equal(response.status, 403);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].searchParams.get("track.share_token"), `eq.${id}`);
  response = await query(`shared/${id}`);
  assert.equal(response.status, 200);
  assert.equal(calls[1].searchParams.get("share_token"), `eq.${id}`);
  assert.match(calls[1].searchParams.get("select"), /,change_note,/);
  assert.doesNotMatch(
    calls[1].searchParams.get("select"),
    /owner_id,|media_key|visualizers|share_token/,
  );
});
