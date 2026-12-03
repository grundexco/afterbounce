import assert from "node:assert/strict";
import { test } from "node:test";
import { copyGuestTrack } from "../lib/guest-copy-client.mjs";

const accountId = "10000000-0000-4000-8000-000000000001";
const trackId = "10000000-0000-4000-8000-000000000002";
const hostedTrack = "20000000-0000-4000-8000-000000000001";
const ids = [3, 4, 5].map((n) => `10000000-0000-4000-8000-00000000000${n}`);
const hostedIds = [3, 4, 5].map((n) => `20000000-0000-4000-8000-00000000000${n}`);

function fixture() {
  const blobs = new Map(ids.map((id, i) => [id, new Blob([Uint8Array.of(0, i, 255)], { type: "audio/wav" })]));
  const versions = ids.map((id, i) => ({
    id, track_id: trackId, label: "Mix", filename: "mix.wav", size: blobs.get(id).size,
    comments: [{ id: `note-${i}`, time: i, body: "Tighten drums" }], visualizers: [],
  }));
  return { blobs, snapshot: { track: { id: trackId, title: "Relay", current_version_id: ids[0], versions } } };
}

function ticket(index, uploaded = false, owner = accountId) {
  const versionId = hostedIds[index];
  return { trackId: hostedTrack, versionId, path: owner + "/" + versionId + ".wav",
    mime: "audio/wav", token: uploaded ? null : "test-ticket", alreadyUploaded: uploaded };
}
const serverReceipt = { trackId: hostedTrack, versionId: hostedIds[0], alreadyCopied: true };

function mockEndpoints(t, handle) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:65431";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fake-publishable-test-key";
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = String(input);
    if (url.startsWith("/api/guest-copy/")) {
      assert.equal(init.method, "POST");
      const body = JSON.parse(init.body);
      assert.equal(body.accountId, accountId);
      return handle(url.slice("/api/guest-copy/".length), body);
    }
    const path = new URL(url).pathname;
    const prefix = "/storage/v1/object/upload/sign/afterbounce-audio/" + accountId + "/";
    assert.ok(path.startsWith(prefix), path);
    assert.equal(init.method, "PUT");
    assert.equal(new Headers(init.headers).get("x-upsert"), "false");
    const blob = [...init.body.values()].find((item) => item instanceof Blob);
    assert.equal(blob.type, "audio/wav");
    return handle("upload", { versionId: path.slice(prefix.length, -4), bytes: [...new Uint8Array(await blob.arrayBuffer())] });
  });
}

test("an interrupted copy reuses acknowledged bytes, retains the reviewed history and reopens a lost completion", async (t) => {
  const { blobs, snapshot } = fixture();
  const reviewed = structuredClone(snapshot.track);
  const stored = new Set();
  const uploaded = [];
  const read = [];
  let completed = false;
  let failSecond = true;
  let finalizations = 0;
  const readAudio = async (id) => { read.push(id); return blobs.get(id); };
  mockEndpoints(t, (action, body) => {
    if (action === "prepare") {
      assert.equal(body.sourceTrackId, trackId);
      const i = ids.indexOf(body.sourceMixId);
      assert.ok(i >= 0);
      return Response.json(completed ? serverReceipt : ticket(i, stored.has(i)));
    }
    if (action === "upload") {
      const i = hostedIds.indexOf(body.versionId);
      assert.deepEqual(body.bytes, [0, i, 255]);
      uploaded.push(i);
      if (i === 1 && failSecond) {
        failSecond = false;
        return Response.json({ message: "lost connection" }, { status: 400 });
      }
      stored.add(i);
      // Server stored this object. Losing its acknowledgement should trigger one lookup.
      if (i === 2) return Response.json({ message: "conflict" }, { status: 409 });
      return Response.json({ Key: "ok" });
    }
    assert.equal(action, "complete");
    assert.equal(stored.size, 3);
    assert.deepEqual(body.track, reviewed);
    finalizations++;
    completed = true;
    return Response.json({ error: "Completion response was interrupted" }, { status: 503 });
  });
  const progress = [];
  const options = { accountId, trackId, snapshot, onProgress: (step) => progress.push(step) };
  await assert.rejects(copyGuestTrack(options, readAudio), /transfer was interrupted/);
  assert.equal(finalizations, 0);
  await assert.rejects(copyGuestTrack(options, readAudio), /response was interrupted/);
  assert.ok(progress.some(({ phase, completed, total }) => phase === "finalizing" && completed === 3 && total === 3));
  assert.deepEqual(await copyGuestTrack(options, readAudio), serverReceipt);
  assert.equal(finalizations, 1);
  assert.deepEqual(uploaded, [0, 1, 1, 2]);
  assert.deepEqual(read, [ids[0], ids[1], ids[1], ids[2]]);
  assert.deepEqual(snapshot.track, reviewed);
  for (const [i, id] of ids.entries()) assert.deepEqual([...new Uint8Array(await blobs.get(id).arrayBuffer())], [0, i, 255]);
});

test("a changed account, unexpected storage destination or mismatched selection never reads guest audio", async (t) => {
  const { snapshot } = fixture();
  let accountChanged = true;
  let requests = 0;
  const readAudio = () => assert.fail("audio read without a confirmed destination");
  mockEndpoints(t, (action) => {
    assert.equal(action, "prepare");
    requests++;
    if (accountChanged) return Response.json({ error: "Your signed-in account changed." }, { status: 409 });
    return Response.json(ticket(0, false, "another-account"));
  });
  await assert.rejects(copyGuestTrack({ accountId, trackId: ids[1], snapshot }, readAudio), /Review the selected/);
  assert.equal(requests, 0);
  await assert.rejects(copyGuestTrack({ accountId, trackId, snapshot }, readAudio), { status: 409 });
  accountChanged = false;
  await assert.rejects(copyGuestTrack({ accountId, trackId, snapshot }, readAudio), /upload destination/);
  assert.equal(requests, 2);
});

test("missing guest bytes or leaving the confirmation screen cannot finalize a partial copy", async (t) => {
  const { snapshot, blobs } = fixture();
  let requests = 0;
  mockEndpoints(t, (action) => {
    assert.equal(action, "prepare");
    requests++;
    return Response.json(ticket(0));
  });
  await assert.rejects(copyGuestTrack({ accountId, trackId, snapshot }, () => undefined), /recording.*missing/i);
  const controller = new AbortController();
  const readAudio = (id) => { controller.abort(); return blobs.get(id); };
  await assert.rejects(copyGuestTrack({ accountId, trackId, snapshot, signal: controller.signal }, readAudio), { name: "AbortError" });
  assert.equal(requests, 2);
});

test("finalization stays bound to the reviewed account and metadata even if the view changes", async (t) => {
  const { snapshot } = fixture();
  const reviewed = structuredClone(snapshot.track);
  const options = { accountId, trackId, snapshot };
  let changedAccount = true;
  mockEndpoints(t, (action, body) => {
    if (action === "prepare") {
      // The object is already staged for the confirmed account. Edits in another
      // view cannot alter the metadata submitted by this in-progress confirmation.
      snapshot.track.title = "New title";
      return Response.json(ticket(ids.indexOf(body.sourceMixId), true));
    }
    assert.equal(action, "complete");
    assert.deepEqual(body.track, reviewed);
    if (changedAccount) return Response.json({ error: "Review the destination again." }, { status: 409 });
    return Response.json({ ...serverReceipt, alreadyCopied: false });
  });
  const readAudio = () => assert.fail("acknowledged audio was read again");
  await assert.rejects(copyGuestTrack(options, readAudio), { status: 409 });
  changedAccount = false;
  options.snapshot = { track: reviewed };
  assert.deepEqual(await copyGuestTrack(options, readAudio), { ...serverReceipt, alreadyCopied: false });
});
