import test from "node:test";
import assert from "node:assert/strict";
import { uploadHostedAudio } from "../lib/hosted-upload.js";

// Simulated service endpoints exercise the real Storage SDK's multipart request.
// A fixed decoded buffer keeps this test focused on transfer and retry behavior.
test("large audio bypasses Next and retrying completion reuses the signed upload", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:65431";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
    "fake-publishable-test-key";
  const original = globalThis.OfflineAudioContext;
  globalThis.OfflineAudioContext = class {
    async decodeAudioData() {
      return {
        duration: 3.25,
        numberOfChannels: 1,
        getChannelData: () => new Float32Array([0, 0.1, -0.5, 0.4]),
      };
    }
  };
  t.after(() => {
    if (original) globalThis.OfflineAudioContext = original;
    else delete globalThis.OfflineAudioContext;
  });
  let transfers = 0,
    preparations = 0,
    finalizations = 0;
  const size = 5 * 1024 * 1024,
    versionId = "10000000-0000-4000-8000-000000000001";
  const originalNote = "10000000-0000-4000-8000-000000000002";
  const replacementNote = "10000000-0000-4000-8000-000000000003";
  const newerMix = "10000000-0000-4000-8000-000000000005";
  const savedTrack = {
    id: "10000000-0000-4000-8000-000000000004",
    current_version_id: newerMix,
    versions: [{ id: newerMix }, { id: versionId, addressed_comment_id: replacementNote }],
  };
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = String(input);
    if (url === "/api/uploads/prepare") {
      preparations++;
      assert.equal(JSON.parse(init.body).addressed_comment_id, originalNote);
      assert.ok(init.body.length < 1024);
      return Response.json({
        versionId,
        path: `test/${versionId}.wav`,
        token: "fake-signed-ticket",
        mime: "audio/wav",
      });
    }
    if (
      url.startsWith("http://127.0.0.1:65431/storage/v1/object/upload/sign/")
    ) {
      transfers++;
      const parts = [...init.body.values()];
      const audio = parts.find((value) => value instanceof Blob);
      assert.equal(audio.type, "audio/wav");
      assert.equal(audio.size, size);
      return Response.json({ Key: `afterbounce-audio/test/${versionId}.wav` });
    }
    assert.equal(url, "/api/uploads/complete");
    const details = JSON.parse(init.body);
    assert.equal(details.duration, 3.25);
    assert.equal(details.change_note, "Drier snare");
    assert.equal(details.versionId, versionId);
    assert.equal(details.peaks.length, 160);
    assert.ok(init.body.length < 1500);
    finalizations++;
    if (finalizations === 1) {
      assert.equal(details.addressed_comment_id, originalNote);
      return Response.json({ error: "Note unavailable" }, { status: 400 });
    }
    assert.equal(details.addressed_comment_id, replacementNote);
    if (finalizations === 2)
      return Response.json({ error: "Transient failure" }, { status: 503 });
    if (finalizations === 3)
      return Response.json({ error: "Retry later" }, { status: 429 });
    assert.equal(details.title, "Corrected title");
    return Response.json(savedTrack);
  });
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array(size)], "hook.wav", { type: "audio/x-wav" }),
  );
  await assert.rejects(uploadHostedAudio(form), /title/);
  assert.equal(preparations, 0);
  form.set("title", "Test upload");
  form.set("trackId", "10000000-0000-4000-8000-000000000004");
  form.set("addressed_comment_id", originalNote);
  form.set("change_note", "  Drier snare  ");
  await assert.rejects(uploadHostedAudio(form), /Note unavailable/);
  form.set("addressed_comment_id", replacementNote);
  await assert.rejects(uploadHostedAudio(form), { message: "Transient failure", feedbackLocked: true });
  form.delete("addressed_comment_id");
  await assert.rejects(uploadHostedAudio(form), { message: "Retry later", feedbackLocked: true });
  form.set("title", "Corrected title");
  assert.deepEqual(await uploadHostedAudio(form), { track: savedTrack, versionId });
  assert.deepEqual(
    { preparations, transfers, finalizations },
    { preparations: 1, transfers: 1, finalizations: 4 },
  );
});
