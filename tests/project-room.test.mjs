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
    [3, 2],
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
test("each extra guest song has a distinct waveform matching its rendered audio", async () => {
  const s = temporaryLibrary(true),
    list = await s.request("library");
  const scores = new Set();
  for (const t of list.slice(1)) {
    const v = t.versions[0];
    assert.equal(v.peaks.length, 160);
    const { bytes: data, peaks } = bounceSketch(v.sketch);
    assert.equal(new TextDecoder().decode(data.slice(0, 4)), "RIFF");
    assert.deepEqual(
      peaks.map((n) => +n.toFixed(4)),
      v.peaks,
    );
    scores.add(data.byteLength);
  }
  assert.equal(scores.size, 4);
  s.release();
});
