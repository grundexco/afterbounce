import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { demoWav } from "../lib/demo-audio.js";

test("existing track links can switch between reviewer and listener without affecting playback, downloads or producer notes", async (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), "afterbounce-link-roles-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  process.env.AFTERBOUNCE_DATA_DIR = folder;
  const previous = new DatabaseSync(path.join(folder, "library.sqlite"));
  previous.exec(`CREATE TABLE tracks (id TEXT PRIMARY KEY, title TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '',
    current_version_id TEXT, share_token TEXT UNIQUE, downloads INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    INSERT INTO tracks(id,title,share_token,downloads,created_at) VALUES('t','Session','existing-link',1,'2026-11-28');`);
  previous.close();
  const store = await import("../lib/store.mjs");
  const { PATCH, POST } = await import("../app/api/[...path]/route.js");
  async function send(method, path, fields) {
    const request = new Request("http://localhost/api/" + path, { method, headers: { host: "localhost" }, body: JSON.stringify(fields) });
    return (method === "PATCH" ? PATCH : POST)(request, { params: Promise.resolve({ path: path.split("/") }) });
  }
  const track = store.addAudio({ trackId: "t", filename: "session.wav", bytes: demoWav(false) });
  const mix = track.current_version_id;
  const note = { version_id: mix, author: "Reviewer", body: "Check the opening.", time: 2 };
  const share = "shared/existing-link/comments";
  assert.equal(track.allow_comments, true);
  assert.equal(store.getShared("existing-link").allow_comments, true);
  assert.equal((await send("POST", share, note)).status, 200);

  const changed = await send("PATCH", "tracks/t", { allow_comments: false });
  assert.equal(changed.status, 200);
  assert.equal((await changed.json()).downloads, true);
  await send("PATCH", "tracks/t", { title: "Renamed", tags: "demo" });
  assert.equal((await send("PATCH", "tracks/t", { allow_comments: "true" })).status, 400);
  const room = store.getShared("existing-link");
  assert.equal(room.allow_comments, false);
  assert.equal(room.title, "Renamed");
  assert.equal(room.current_version_id, mix);
  const refused = await send("POST", share, note);
  assert.equal(refused.status, 403);
  assert.match((await refused.json()).error, /listen-only/);
  assert.equal(store.getTrack("t").versions[0].comments.length, 1);
  assert.equal((await send("POST", "versions/" + mix + "/comments", note)).status, 200);

  await send("PATCH", "tracks/t", { allow_comments: true });
  assert.equal((await send("POST", share, note)).status, 200);
  store.shareTrack("t", false);
  assert.equal((await send("POST", share, note)).status, 404);
});
