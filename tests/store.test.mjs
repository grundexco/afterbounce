import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
const testDirectory = mkdtempSync(path.join(tmpdir(), "afterbounce-test-"));
process.env.AFTERBOUNCE_DATA_DIR = testDirectory;
const store = await import("../lib/store.mjs");
const { GET, POST, PATCH, PUT } = await import("../app/api/[...path]/route.js");
after(() => rmSync(testDirectory, { recursive: true, force: true }));
function wav(frequency = 440) {
  const rate = 8000,
    samples = rate * 2,
    bytes = Buffer.alloc(44 + samples * 2);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++)
    bytes.writeInt16LE(
      Math.round(Math.sin((2 * Math.PI * frequency * i) / rate) * 9000),
      44 + i * 2,
    );
  return bytes;
}
const make = (title = "Test track") =>
  store.addAudio({ title, bytes: wav(), filename: "original.wav", bpm: 100 });
const context = (p) => ({ params: Promise.resolve({ path: p.split("/") }) });
const request = (p, options = {}) =>
  new Request("http://localhost:3250/api/" + p, {
    ...options,
    headers: { host: "localhost:3250", ...options.headers },
  });
test("revision preserves immutable source, old comments, and a stable share link", () => {
  const track = make(),
    v1 = track.current_version_id;
  const shared = store.shareTrack(track.id);
  const sourceNote = store.commentOnVersion(v1, {
    author: "Artist",
    body: "Change this intro",
    time: 1,
  });
  const revised = store.addAudio({
    trackId: track.id,
    bytes: wav(880),
    filename: "revision.wav",
    label: "Short intro",
    change_note: "  Cut two bars from the intro.  ",
    addressed_comment_id: sourceNote.id,
  });
  assert.notEqual(v1, revised.current_version_id);
  assert.equal(revised.versions.length, 2);
  assert.equal(revised.share_token, shared.share_token);
  assert.equal(
    revised.versions.find((v) => v.id === v1).comments[0].body,
    "Change this intro",
  );
  store.commentOnVersion(v1, {
    author: "Artist still listening",
    body: "This is still about the original",
    time: 0.5,
  });
  const reopened = store.getShared(shared.share_token);
  assert.equal(reopened.current_version_id, revised.current_version_id);
  assert.equal(reopened.versions.find((v) => v.id === v1).comments.length, 2);
  assert.equal(reopened.versions[0].comments.length, 0);
  assert.deepEqual(
    reopened.versions.map((mix) => mix.addressed_comment_id),
    [sourceNote.id, null],
  );
  const originalNote = reopened.versions[1].comments.find((c) => c.id === sourceNote.id);
  assert.equal(originalNote.resolved, 0);
  store.resolveComment(sourceNote.id, true);
  assert.equal(store.getShared(shared.share_token).versions[0].addressed_comment_id, sourceNote.id);
  assert.deepEqual(
    reopened.versions.map((mix) => mix.change_note),
    ["Cut two bars from the intro.", ""],
  );
  assert.notEqual(
    store.versionById(v1).media_key,
    store.versionById(revised.current_version_id).media_key,
  );
});
test("an invalid feedback reference leaves the library and media files untouched", async () => {
  const track = make("Mix being revised");
  const other = make("Different track");
  const note = store.commentOnVersion(other.current_version_id, {
    author: "Artist", body: "Try this", time: 1,
  });
  const beforeLibrary = store.library();
  const beforeMedia = readdirSync(store.MEDIA_DIR).sort();
  for (const [trackId, noteId] of [[track.id, note.id], [track.id, randomUUID()], [null, note.id]]) {
    const form = new FormData();
    form.set("file", new File([wav(733)], "candidate.wav", { type: "audio/wav" }));
    form.set("title", "Candidate");
    form.set("addressed_comment_id", noteId);
    if (trackId) form.set("trackId", trackId);
    const response = await POST(request("upload", { method: "POST", body: form }), context("upload"));
    assert.equal(response.status, 400);
  }
  assert.deepEqual(store.library(), beforeLibrary);
  assert.deepEqual(readdirSync(store.MEDIA_DIR).sort(), beforeMedia);
});
test("approval stays with the chosen mix through uploads, retries, reassignment, and clearing", async () => {
  const track = make("Approval");
  const first = track.current_version_id;
  const { share_token } = store.shareTrack(track.id);
  const path = "tracks/" + track.id + "/approval";
  const put = (fields, endpoint = path) => PUT(request(endpoint, {
    method: "PUT", body: JSON.stringify(fields),
  }), context(endpoint));
  const approve = (version_id, expected_version_id) => put({ version_id, expected_version_id });

  assert.equal(track.approved_version_id, null);
  assert.deepEqual(await (await approve(first, null)).json(), { approved_version_id: first });
  const revision = store.addAudio({ trackId: track.id, bytes: wav(880), filename: "next.wav" });
  const next = revision.current_version_id;
  assert.equal(revision.approved_version_id, first);
  assert.equal(store.getShared(share_token).current_version_id, next);
  assert.equal(store.getShared(share_token).approved_version_id, first);
  assert.deepEqual(await (await approve(first, null)).json(), { approved_version_id: first });

  for (const fields of [null, {}, { version_id: null }, { expected_version_id: first },
    { version_id: "", expected_version_id: first }, { version_id: null, expected_version_id: 0 }]) {
    assert.equal((await put(fields)).status, 400);
  }
  assert.equal((await approve(make("Other approval").current_version_id, first)).status, 400);
  assert.equal((await put({ version_id: null, expected_version_id: first }, "shared/" + share_token + "/approval")).status, 404);
  assert.equal((await approve(next, null)).status, 409);
  assert.equal(store.getTrack(track.id).approved_version_id, first);
  assert.deepEqual(await (await approve(next, first)).json(), { approved_version_id: next });
  assert.equal((await approve(null, first)).status, 409);
  assert.deepEqual(await (await approve(null, next)).json(), { approved_version_id: null });
  assert.equal((await approve(null, next)).status, 200);
  assert.equal(store.getShared(share_token).approved_version_id, null);
});

test("failed revision does not change the current mix", () => {
  const track = make("Failure test");
  assert.throws(() =>
    store.addAudio({
      trackId: track.id,
      bytes: Buffer.from("bad audio"),
      filename: "broken.wav",
    }),
  );
  assert.equal(
    store.getTrack(track.id).current_version_id,
    track.current_version_id,
  );
  assert.equal(store.getTrack(track.id).versions.length, 1);
});
test("invalid timestamps and invalid metadata are rejected", () => {
  const track = make("Validation");
  for (const time of [-1, 3, "NaN"])
    assert.throws(() =>
      store.commentOnVersion(track.current_version_id, {
        author: "A",
        body: "B",
        time,
      }),
    );
  assert.throws(() =>
    store.editVersion(track.current_version_id, { bpm: 400 }),
  );
  assert.throws(() => store.editTrack(track.id, { title: " " }));
});
test("shared comments must reference a mix belonging to that link", async () => {
  const track = store.shareTrack(make("Shared track").id),
    other = make("Other track");
  const p = "shared/" + track.share_token + "/comments";
  const response = await POST(
    request(p, {
      method: "POST",
      body: JSON.stringify({
        version_id: other.current_version_id,
        author: "A",
        body: "No access",
        time: 1,
      }),
    }),
    context(p),
  );
  assert.equal(response.status, 404);
  assert.equal(store.getTrack(other.id).versions[0].comments.length, 0);
  store.shareTrack(track.id, false);
  assert.throws(() => store.getShared(track.share_token), /unavailable/);
});
test("audio supports ranges; explicit downloads respect share setting", async () => {
  const track = store.shareTrack(make("Streaming").id),
    p = "audio/" + track.current_version_id;
  const range = await GET(
    request(p + "?share=" + track.share_token, {
      headers: { range: "bytes=0-43" },
    }),
    context(p),
  );
  assert.equal(range.status, 206);
  assert.equal((await range.arrayBuffer()).byteLength, 44);
  const suffix = await GET(
    request(p, { headers: { range: "bytes=-20" } }),
    context(p),
  );
  assert.equal(suffix.status, 206);
  assert.equal((await suffix.arrayBuffer()).byteLength, 20);
  const invalid = await GET(
    request(p, { headers: { range: "bytes=999999-" } }),
    context(p),
  );
  assert.equal(invalid.status, 416);
  const download = await GET(
    request(p + "?share=" + track.share_token + "&download=1"),
    context(p),
  );
  assert.equal(download.status, 403);
  store.editTrack(track.id, { downloads: true });
  const enabled = await GET(
    request(p + "?share=" + track.share_token + "&download=1"),
    context(p),
  );
  assert.equal(enabled.status, 200);
  await enabled.arrayBuffer();
});
test("cross-origin requests and non-local hosts are rejected", async () => {
  const response = await GET(
    request("library", { headers: { host: "outside.example" } }),
    context("library"),
  );
  assert.equal(response.status, 403);
  const foreign = await POST(
    request("upload", {
      method: "POST",
      headers: { origin: "https://outside.example" },
    }),
    context("upload"),
  );
  assert.equal(foreign.status, 403);
});
test("multipart upload creates a playable track; metadata and resolution persist", async () => {
  const form = new FormData();
  form.set("file", new File([wav()], "upload.wav", { type: "audio/wav" }));
  form.set("title", "Uploaded from form");
  form.set("bpm", "120");
  const response = await POST(
    request("upload", { method: "POST", body: form }),
    context("upload"),
  );
  assert.equal(response.status, 200);
  const t = await response.json();
  assert.equal(t.versions[0].peaks.length, 160);
  const note = store.commentOnVersion(t.current_version_id, {
    author: "Producer",
    body: "Keep this",
    time: 0,
  });
  await PATCH(
    request("comments/" + note.id, {
      method: "PATCH",
      body: JSON.stringify({ resolved: true }),
    }),
    context("comments/" + note.id),
  );
  assert.equal(store.getTrack(t.id).versions[0].comments[0].resolved, 1);
  store.editVersion(t.current_version_id, { bpm: 121, musical_key: "C minor" });
  assert.equal(store.getTrack(t.id).versions[0].bpm, 121);
  const mixPath = "versions/" + t.current_version_id;
  const edit = (fields) => PATCH(
    request(mixPath, { method: "PATCH", body: JSON.stringify(fields) }),
    context(mixPath),
  );
  assert.equal((await edit({ change_note: "  A little less low end.  " })).status, 200);
  assert.equal((await edit({ bpm: 122, expected_change_note: "" })).status, 200);
  assert.equal((await edit({ bpm: 99, change_note: "", expected_change_note: "" })).status, 409);
  assert.equal((await edit({ change_note: "", expected_change_note: " A little less low end." })).status, 409);
  assert.equal((await edit({ change_note: "", expected_change_note: null })).status, 400);
  assert.equal((await edit({ bpm: 100, change_note: "x".repeat(501) })).status, 400);
  const saved = store.getTrack(t.id).versions[0];
  assert.equal(saved.change_note, "A little less low end.");
  assert.equal(saved.bpm, 122);
  assert.equal(saved.musical_key, "C minor");
  assert.equal((await edit({ change_note: "", expected_change_note: saved.change_note })).status, 200);
  assert.equal(store.getTrack(t.id).versions[0].change_note, "");
});

test("project filing survives revisions and moving a track preserves its exact source mix", () => {
  const first = store.saveProject("  Side A  ");
  const second = store.saveProject("Side B");
  const track = store.addAudio({
    title: "First cut",
    bytes: wav(),
    filename: "cut.wav",
    projectId: first.id,
  });
  const files = (id) =>
    store.listProjects().find((project) => project.id === id).track_ids;
  assert.deepEqual(files(first.id), [track.id]);
  store.addAudio({
    trackId: track.id,
    projectId: second.id,
    bytes: wav(554),
    filename: "cut2.wav",
  });
  assert.deepEqual(files(first.id), [track.id]);
  store.fileTrack(second.id, track.id);
  store.fileTrack(first.id, track.id, true);
  store.saveProject("Side B masters", second.id);
  assert.deepEqual(files(first.id), []);
  assert.deepEqual(files(second.id), [track.id]);
  assert.equal(
    store.getTrack(track.id).versions.at(-1).id,
    track.current_version_id,
  );
  store.fileTrack(second.id, track.id, true);
  assert.deepEqual(files(second.id), []);
  assert.throws(() => store.saveProject(" "));
  assert.throws(() => store.fileTrack("missing", track.id));
});

test("project order allows exact retries and keeps membership, revisions and other projects intact", async () => {
  const p = store.saveProject("Album sequence"), other = store.saveProject("Outtakes");
  const add = (title) => store.addAudio({ title, filename: "mix.wav", bytes: wav(), projectId: p.id }).id;
  const a = add("Intro"), b = add("Tune"), c = add("Outro");
  const path = "projects/" + p.id + "/order";
  const put = (expected_track_ids, track_ids) => PUT(request(path, {
    method: "PUT", body: JSON.stringify({ expected_track_ids, track_ids }),
  }), context(path));
  const order = (id = p.id) => store.listProjects().find((row) => row.id === id).track_ids;

  assert.deepEqual(order(), [a, b, c]);
  assert.deepEqual(await (await put([a, b, c], [c, a, b])).json(), { track_ids: [c, a, b] });
  assert.equal((await put([a, b, c], [c, a, b])).status, 200);
  assert.equal((await put([a, b, c], [b, c, a])).status, 409);
  for (const invalid of [[a, b, b], [a, b], [a, b, randomUUID()], null])
    assert.equal((await put([c, a, b], invalid)).status, 400);
  store.fileTrack(p.id, a);
  store.addAudio({ trackId: a, filename: "revision.wav", bytes: wav(220) });
  assert.deepEqual(order(), [c, a, b]);
  store.fileTrack(other.id, c);
  assert.equal((await put([c, a, b], [a, c, b])).status, 409);
  assert.deepEqual(order(), [a, b]);
  assert.deepEqual(order(other.id), [c]);
  store.fileTrack(p.id, c);
  assert.deepEqual(order(), [a, b, c]);
  assert.deepEqual(order(other.id), []);
});

test("a project link streams only current filed recordings in saved order and can be revoked independently", async () => {
  const project = store.saveProject("Listening session");
  const mutate = (enabled, expected_revision) => {
    const route = "projects/" + project.id + "/share";
    return PUT(request(route, { method: "PUT", body: JSON.stringify({ enabled, expected_revision }) }), context(route));
  };
  const read = (token, version, headers) => {
    const route = "shared-projects/" + token + (version ? "/audio/" + version : "");
    return GET(request(route, { headers }), context(route));
  };
  const initial = store.listProjects().find(p => p.id === project.id);
  assert.equal(initial.share_token, null);
  assert.equal(initial.share_revision, 0);
  assert.equal((await mutate(true, -1)).status, 400);
  const on = await (await mutate(true, 0)).json();
  assert.equal(on.share_revision, 1);
  assert.deepEqual(await (await mutate(true, 0)).json(), on);
  const token = on.share_token;
  assert.deepEqual(await (await read(token)).json(), { name: "Listening session", tracks: [] });

  const first = make("First"), second = make("Second"), outside = make("Unfiled");
  const privateTrackLink = store.shareTrack(first.id).share_token;
  const oldMix = first.current_version_id;
  store.commentOnVersion(oldMix, { author: "Producer", body: "Private mix note", time: 0 });
  for (const t of [first, second]) store.fileTrack(project.id, t.id);
  store.setProjectOrder(project.id, { expected_track_ids: [first.id, second.id], track_ids: [second.id, first.id] });
  const revisedBytes = wav(600);
  const mix = store.addAudio({ trackId: first.id, bytes: revisedBytes, filename: "revised.wav" }).current_version_id;
  const playlist = await (await read(token)).json();
  assert.deepEqual(playlist.tracks.map(t => t.title), ["Second", "First"]);
  assert.equal(playlist.tracks[1].version_id, mix);
  assert.deepEqual(Object.keys(playlist.tracks[1]).sort(), ["duration", "id", "label", "peaks", "title", "version_id"]);
  for (const other of [oldMix, outside.current_version_id])
    assert.equal((await read(token, other)).status, 404);
  const audioPath = "shared-projects/" + token + "/audio/" + mix;
  assert.equal((await GET(request(audioPath + "?download"), context(audioPath))).status, 403);
  const audio = await read(token, mix, { Range: "bytes=44-63" });
  assert.equal(audio.status, 206);
  assert.deepEqual(Buffer.from(await audio.arrayBuffer()), revisedBytes.subarray(44, 64));
  store.fileTrack(project.id, second.id, true);
  assert.equal((await read(token, second.current_version_id)).status, 404);
  assert.equal((await mutate(false, 0)).status, 409);
  const off = await (await mutate(false, 1)).json();
  assert.deepEqual(off, { share_token: null, share_revision: 2 });
  assert.deepEqual(await (await mutate(false, 1)).json(), off);
  assert.equal((await read(token)).status, 404);
  assert.equal((await read(token, mix)).status, 404);
  assert.equal((await mutate(true, 0)).status, 409);
  const fresh = await (await mutate(true, 2)).json();
  assert.notEqual(fresh.share_token, token);
  assert.equal((await mutate(false, 1)).status, 409);
  assert.equal((await read(token)).status, 404);
  assert.equal((await read(fresh.share_token)).status, 200);
  assert.equal(store.getShared(privateTrackLink).current_version_id, mix);
});

test("shared replies follow the original cue, stay in one thread and honor owner permissions", () => {
  const track = store.shareTrack(make("Thread test").id);
  const mix = track.current_version_id;
  const send = (fields) =>
    store.commentThroughLink(track.share_token, {
      version_id: mix,
      body: "Useful?",
      time: 1.25,
      author: "Listener",
      ...fields,
    });
  const root = send({});
  const second = send({ body: "Another thought at the same time" });
  const owner = store.commentOnVersion(mix, {
    author: "Producer",
    body: "Sure",
    time: 0,
    reply_to: root.id,
  });
  const follow = send({ body: "Great", time: 99, reply_to: owner.id });
  const read = () =>
    store.getShared(track.share_token).versions.find((v) => v.id === mix)
      .comments;
  assert.equal(read().length, 2);
  const current = () => read().find((n) => n.id === root.id);
  assert.equal(read().find((n) => n.id === second.id).replies, undefined);
  assert.deepEqual(
    current().replies.map((r) => [r.id, r.time, r.body, r.reply_to]),
    [
      [owner.id, 1.25, "Sure", root.id],
      [follow.id, 1.25, "Great", owner.id],
    ],
  );
  assert.deepEqual(store.versionComments(mix), read());
  assert.throws(() =>
    send({ body: "[ab:reply:1:" + root.id + ":" + root.id + "] Fake" }),
  );
  assert.throws(() => send({ body: " ", reply_to: root.id }));
  assert.throws(() => send({ body: "a".repeat(1901), reply_to: root.id }));
  const other = store.addAudio({
    trackId: track.id,
    bytes: wav(320),
    filename: "revised.wav",
  });
  assert.throws(
    () => send({ version_id: other.current_version_id, reply_to: root.id }),
    { status: 404 },
  );
  store.resolveComment(root.id, true);
  assert.throws(() => send({ reply_to: follow.id }), { status: 409 });
  store.resolveComment(root.id, false);
  send({ reply_to: root.id, body: "Another thought" });
  assert.equal(current().replies.length, 3);
  store.editTrack(track.id, { allow_comments: false });
  assert.throws(() => send({ reply_to: root.id }), { status: 403 });
  store.shareTrack(track.id, false);
  assert.throws(() => send({ reply_to: root.id }), { status: 404 });
});

test("link settings distinguish matching titles, show overlapping access and reject stale edits", async () => {
  const project = store.saveProject("Settings links");
  const a = make("Matching titles"), b = make("Matching titles");
  const hidden = make("Unshared");
  store.fileTrack(project.id, a.id);
  store.shareTrack(a.id);
  store.shareTrack(b.id);
  const projectLink = store.setProjectShare(project.id, { enabled: true, expected_revision: 0 });
  const read = async () => (await GET(request("/api/links"), context("links"))).json();
  const update = fields => PATCH(request("/api/links/" + a.id, {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(fields),
  }), context("links/" + a.id));
  const rows = await read();
  const owned = rows.find(r => r.id === a.id);
  const { token } = owned;
  assert.equal(rows.filter(r => r.title === a.title).length, 2);
  assert.equal(owned.project, project.name);
  assert.equal(owned.inSharedProject, true);
  assert.equal(rows.find(r => r.id === b.id).inSharedProject, false);
  assert.equal(rows.find(r => r.id === project.id).members[0].direct, true);
  assert.equal(rows.some(r => r.id === hidden.id), false);
  assert.equal((await update({ token, downloads: true })).status, 200);
  assert.equal(store.getShared(token).downloads, true);
  assert.equal((await update({ token, allow_comments: false })).status, 200);
  assert.equal(store.getShared(token).allow_comments, false);
  assert.equal((await update({ token, enabled: true })).status, 400);
  assert.equal((await update({ token, title: "Wrong field" })).status, 400);
  assert.equal((await update({ token, enabled: false })).status, 200);
  assert.throws(() => store.getShared(token), { status: 404 });
  assert.equal(store.getSharedProject(projectLink.share_token).tracks.length, 1);
  assert.equal((await read()).find(r => r.id === project.id).members[0].direct, false);
  const fresh = store.shareTrack(a.id);
  assert.equal((await update({ token, downloads: false })).status, 409);
  assert.equal((await update({ token, enabled: false })).status, 409);
  assert.equal(store.getShared(fresh.share_token).downloads, true);
});
