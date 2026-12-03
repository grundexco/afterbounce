import test from "node:test";
import assert from "node:assert/strict";
import { projectMomentLink, resolveProjectMoment } from "../lib/project-moment.mjs";

const trackId = "10000000-0000-4000-a000-000000000001";
const mix = { id: "20000000-0000-4000-a000-000000000001", duration: 10 };
const row = { id: trackId, version_id: mix.id, duration: mix.duration };
const room = "https://example.test/listen/project";

test("a project moment copies the current room and identifies one recording at a playable time", () => {
  const { href, seconds } = projectMomentLink(room + "?source=old#obsolete", trackId, mix, 3.456);
  const url = new URL(href);
  assert.equal(url.origin + url.pathname + url.search, room);
  assert.equal(seconds, 3.46);
  assert.deepEqual(resolveProjectMoment(url.hash, [row]), {
    moment: { trackId, versionId: mix.id, seconds }, message: "",
  });
  const end = projectMomentLink(room, trackId, mix, mix.duration);
  assert.equal(end.seconds, 9.99);
  assert.equal(resolveProjectMoment(new URL(end.href).hash, [row]).moment.seconds, 9.99);
  for (const [duration, expected] of [[.006, 0], [.07, .06], [17.765, 17.76]]) {
    const ended = projectMomentLink(room, trackId, { ...mix, duration }, duration);
    assert.equal(ended.seconds, expected);
    assert.equal(resolveProjectMoment(new URL(ended.href).hash, [{ ...row, duration }]).moment.seconds, expected);
  }
});

test("a linked position applies only to the exact mix in the current manifest", () => {
  const hash = new URL(projectMomentLink(room, trackId, mix, 0).href).hash;
  assert.equal(resolveProjectMoment(hash, [row]).moment.seconds, 0);
  for (const tracks of [[], [{ ...row, version_id: trackId }], [{ ...row, id: mix.id }]]) {
    assert.equal(resolveProjectMoment(hash, tracks).moment, null);
    assert.match(resolveProjectMoment(hash, tracks).message, /no longer in this project/);
  }
  assert.deepEqual(resolveProjectMoment("", [row]), { moment: null, message: "" });
  for (const malformed of [hash + "&t=3", hash.replace(trackId, "bad"), hash.replace("&mix=", "&other=")]) {
    assert.equal(resolveProjectMoment(malformed, [row]).moment, null);
    assert.match(resolveProjectMoment(malformed, [row]).message, /incomplete/);
  }
  for (const time of ["10", "10000", "NaN", "Infinity", "-1", "3e1", "1".repeat(300)]) {
    const result = resolveProjectMoment(hash.replace("t=0", "t=" + time), [row]);
    assert.equal(result.moment, null);
    assert.ok(result.message);
  }
});
