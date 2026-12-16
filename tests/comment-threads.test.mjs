import assert from "node:assert/strict";
import test from "node:test";
import { encodeReply, threadComments } from "../lib/comment-threads.mjs";

const id = n => String(n).padStart(8, "0") + "-0000-4000-8000-000000000000";
const root = {
  id: id(1),
  version_id: id(2),
  time: 1.25,
  body: "Keep this break?",
  created_at: "2026-12-01T10:00:00.000Z",
};
const reply = (n, to, text) => ({
  ...root,
  id: id(n),
  body: encodeReply(root.id, id(to), text),
});

test("equal timestamps and reverse ID order never put an answer before its recipient", () => {
  const first = reply(9, 1, "Yes");
  const second = reply(7, 9, "For both verses?");
  const third = reply(5, 7, "Just the first");
  const later = { ...reply(3, 1, "Done"), created_at: "2026-12-01T10:00:01.000Z" };
  for (const rows of [
    [root, first, second, third, later],
    [later, third, second, first, root],
  ]) {
    const [thread] = threadComments(rows);
    assert.deepEqual(thread.replies.map(r => [r.id, r.reply_to]), [
      [first.id, root.id],
      [second.id, first.id],
      [third.id, second.id],
      [later.id, root.id],
    ]);
  }
});

test("broken reply targets stay in their own thread without cycles or missing messages", () => {
  const sibling = { ...root, id: id(8) };
  const [thread, other] = threadComments([
    root, sibling, reply(3, 4, "A"), reply(4, 3, "B"),
    reply(5, 5, "Self"), reply(6, 8, "Other thread"), reply(7, 9, "Missing"),
  ]);
  assert.equal(other.replies, undefined);
  const seen = new Set([root.id]);
  for (const message of thread.replies) {
    assert.ok(seen.has(message.reply_to));
    assert.ok(!seen.has(message.id));
    seen.add(message.id);
  }
  assert.equal(seen.size, 6);
});
