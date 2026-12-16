import { test } from "node:test";
import assert from "node:assert/strict";
import { story } from "../lib/session-story.mjs";
import { temporaryLibrary } from "../app/projects/sandbox.js";
import {
  groupProjects,
  wholeMark,
  wholeNote,
  stamp,
} from "../app/projects/store.js";
import { artistBio, composeBio } from "../lib/artist-details.mjs";

test("four ordered public excerpts share a project, independent of new guest sessions", async () => {
  const sandbox = temporaryLibrary(true);
  const [track] = await sandbox.request("library");
  const projects = await sandbox.request("projects");
  assert.equal(projects[0].track_ids[0], track.id);
  assert.deepEqual(
    projects.map((p) => p.track_ids.length),
    [4, 2, 3],
  );
  assert.equal(track.versions.length, 4);
  assert.deepEqual(
    track.versions.map((m) => m.id).reverse(),
    story.map((m) => m.id),
  );
  assert.equal(new Set(story.map((v) => v.url)).size, 4);
  for (const v of track.versions) {
    assert.equal(v.peaks.length, 160);
    assert.ok(v.trim <= 1 && v.trim > 0);
    assert.ok(v.url.startsWith("/"));
  }
  const pair = track.versions[2];
  const cue = await sandbox.request(
    "versions/" + pair.id + "/comments",
    "POST",
    { time: 3.71, author: "Listener", body: "Keep this" },
  );
  assert.equal(stamp(cue.time), "0:03.71");
  assert.equal(cue.version_id, pair.id);
  await sandbox.request("comments/" + cue.id, "PATCH", { resolved: true });
  const [updated] = await sandbox.request("library");
  assert.equal(updated.versions[2].comments[0].resolved, true);
  assert.equal(updated.versions[3].comments.length, 0);
  const [fresh] = await temporaryLibrary(true).request("library");
  assert.equal(fresh.versions[2].comments.length, 0);
  assert.deepEqual(await temporaryLibrary(false).request("library"), []);
  sandbox.release();
});
test("a guest can join and continue the sample exchange without adding a new cue", async () => {
  const demo = temporaryLibrary(true);
  const read = async () => (await demo.request("library"))[0].versions[0];
  const mix = await read();
  const post = (target, author, body) =>
    demo.request("versions/" + mix.id + "/comments", "POST", {
      reply_to: target,
      author,
      body,
      time: 11,
    });
  const listener = await post(
    mix.example.replies[0].id,
    "Lee",
    "Keep the intro",
  );
  await post(listener.id, "Michelangelo", "Thanks for listening");
  const updated = await read();
  assert.equal(updated.comments.length, 0);
  assert.equal(updated.example.replies.length, 3);
  assert.equal(updated.example.replies[2].time, mix.example.time);
  assert.equal(updated.example.replies[2].reply_to, listener.id);
  assert.equal(
    (await temporaryLibrary(true).request("library"))[0].versions[0].example
      .replies.length,
    1,
  );
});

test("whole-track comments and a note at the first second remain distinguishable", () => {
  assert.equal(wholeNote({ body: "Start here", time: 0 }), false);
  assert.equal(
    wholeNote({ body: wholeMark + "Try the bridge", time: 0 }),
    true,
  );
  assert.equal(stamp(59.998), "1:00.00");
});
test("an unfiled recording is still reachable without changing a saved project", () => {
  const tracks = [{ id: "a" }, { id: "b" }],
    groups = [{ name: "Work", track_ids: ["a"] }];
  const result = groupProjects(tracks, groups);
  assert.deepEqual(result[1].track_ids, ["b"]);
  assert.equal(groups.length, 1);
});
test("artist tags remain legible as part of the existing biography", () => {
  const text = "Songs about home.\nTwo takes.";
  assert.deepEqual(artistBio(composeBio(text, ["House", "Jazz"])), {
    text,
    tags: ["House", "Jazz"],
  });
  assert.equal(composeBio(text, []), text);
  assert.deepEqual(artistBio("#Guitar"), { text: "#Guitar", tags: [] });
});

import { nextProjectName, titleFromFilename } from "../lib/project-titles.mjs";
test("tracks get concise titles and new projects increment without collisions", () => {
  assert.equal(
    titleFromFilename("@producer 123bpm Club Type Beat - Night Drive.wav"),
    "Night Drive",
  );
  assert.equal(titleFromFilename("Tape_Deck_101BPM.wav"), "Tape Deck");
  assert.equal(
    titleFromFilename("Acoustic - Live Take.wav"),
    "Acoustic - Live Take",
  );
  assert.equal(nextProjectName([]), "New project");
  assert.equal(
    nextProjectName([{ name: "New project 1" }, { name: "New Project" }]),
    "New project 2",
  );
});
import { bounceSketch } from "../lib/demo-beats.mjs";
import {
  sketches,
  collaborators,
  collaboratorTracks,
} from "../lib/demo-catalog.mjs";
import { createHash } from "node:crypto";

test("every demo arrangement has real aligned takes, matching waveforms and a credited conversation", async () => {
  const s = temporaryLibrary(true);
  const songs = await s.request("library");
  const projects = await s.request("projects");
  assert.deepEqual(
    projects.map((p) => p.genre),
    ["Hip-hop", "Country", "House"],
  );
  assert.equal(songs.length, 9);
  assert.equal(new Set(projects.flatMap((p) => p.track_ids)).size, 9);
  const hashes = new Set(),
    labels = new Set(),
    people = new Set(story.map((v) => v.guest)),
    ids = new Set();
  for (const song of songs.slice(1)) {
    const first = song.versions[0];
    assert.equal(first.id, song.current_version_id);
    assert.ok(song.versions.length >= 2);
    const catalog = sketches[first.sketch];
    assert.ok(projects[catalog.album].track_ids.includes(song.id));
    for (const v of song.versions) {
      const note = catalog.takes[v.take];
      assert.ok(note.idea && note.reply && note.time < v.duration);
      assert.ok(collaboratorTracks(note.guest).includes(song.title));
      people.add(note.guest);
      assert.equal(v.label, note.label);
      assert.ok(!labels.has(v.url) && !ids.has(v.id));
      labels.add(v.url);
      ids.add(v.id);
      const { bytes, peaks, duration } = bounceSketch(v.sketch, v.take);
      assert.equal(duration, first.duration);
      assert.equal(bytes.length, 44 + Math.round(duration * 24000) * 4);
      assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), "RIFF");
      const hash = createHash("sha256").update(bytes).digest("hex");
      assert.ok(!hashes.has(hash));
      hashes.add(hash);
      assert.equal(peaks.length, 160);
      assert.ok(Math.max(...peaks) > 0.16 && Math.max(...peaks) < 1);
      assert.deepEqual(
        peaks.map((n) => +n.toFixed(4)),
        v.peaks,
      );
    }
  }
  assert.equal(hashes.size, 23);
  assert.deepEqual([...people].sort(), Object.keys(collaborators).sort());
  assert.ok(people.size >= 15);
  s.release();
});
