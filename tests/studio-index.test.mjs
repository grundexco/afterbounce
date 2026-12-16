import test from "node:test";
import assert from "node:assert/strict";
import {
  matches,
  versionHint,
  libraryUsage,
  restoreIndex,
  backupIndex,
} from "../lib/studio-index.mjs";
const v = {
  id: "take",
  size: 42,
  duration: 12,
  bpm: 104,
  musical_key: "F♯",
  peaks: [0.4, 0.8],
  comments: [{ author: "José" }],
};
const t = { id: "a", title: "Moon Glow", versions: [v], tags: "trap" };
test("Combine musical details, collaborator, status and project in a single search", () => {
  assert.ok(
    matches(
      t,
      { name: "Dusk" },
      { stage: "Mixing", people: "Rio" },
      "dusk trap JOSE 104bpm f# rio mixing",
    ),
  );
  assert.ok(!matches(t, null, {}, "105"));
});
test("Version suggestions require an explicit suffix and an unambiguous match", () => {
  assert.equal(versionHint("Moon_glow_V2.wav", [t]).id, t.id);
  assert.equal(versionHint("Moon_glow_V2.wav", [t, t]), null);
  assert.equal(versionHint("Moon_glow.wav", [t]), null);
  const first = { ...t, title: "Moon Glow v1" };
  assert.equal(versionHint("Moon_glow_V2.wav", [first]).id, first.id);
  assert.equal(versionHint("Moon_glow_v1.wav", [first]), null);
  assert.equal(versionHint("Moon glow 2.wav", [first]), null);
  assert.equal(versionHint("Moon_glow_v3.wav", [first, { id: "b", title: "Moon Glow v2" }]), null);
});
test("Duplicate hints leave both originals intact and backups ignore unknown fields", () => {
  const stats = libraryUsage([t, t]);
  assert.equal(stats.bytes, 84);
  assert.equal(stats.duplicates.length, 1);
  assert.deepEqual(
    restoreIndex(
      {
        format: "afterbounce-1",
        items: { a: { stage: "Mixing", share_token: "private" }, b: {} },
      },
      [t],
    ),
    { a: { stage: "Mixing" } },
  );
});

test("A selected backup leaves unrelated projects and organizational details out", () => {
  const result = backupIndex(
    [t],
    { a: { genre: "Soul" }, b: { people: "Private credit" } },
    [
      { id: "1", name: "Dusk", track_ids: ["b", "a"], share_token: "secret" },
      { id: "2", name: "Private", track_ids: ["b"] },
    ],
  );
  assert.deepEqual(result.items, { a: { genre: "Soul" } });
  assert.deepEqual(result.projects, [{ id: "1", name: "Dusk", track_ids: ["a"] }]);
});
