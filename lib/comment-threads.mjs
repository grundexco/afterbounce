import { AppError } from "./recipe-validation.mjs";
import { noteFields, uuid, uuidPattern } from "./hosted-validation.mjs";

// Keep a reply in its own immutable comment row. This lets concurrent guests
// use the same token check, rate limit and insert as any other note, without
// editing the parent's text or requiring a change to the hosted schema.
// Only the storage adapters see the versioned header. Review queues, cue
// markers, approvals and exports continue to work with one root per note.
const prefix = "[ab:reply:1:";
const header = /^\[ab:reply:1:([a-f0-9-]{36}):([a-f0-9-]{36})\] /;
export const replyLimit = 1900;

export function encodeReply(root, target, text) {
  if (text.length > replyLimit)
    throw new AppError("Keep your reply to 1,900 characters.");
  return prefix + uuid(root) + ":" + uuid(target) + "] " + text;
}

export function rootFields(fields) {
  const note = noteFields(fields);
  if (note.body.startsWith(prefix))
    throw new AppError("Choose Reply to respond to a comment.");
  return note;
}

// Replies can share a timestamp, including when copied from a guest session.
// Place each missing ancestor before its answer without relying on row order.
function orderedReplies(root) {
  const sorted = root.replies.sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
  const pending = new Map(sorted.map(note => [note.id, note]));
  const placed = new Set([root.id]);
  const result = [];
  for (let next of sorted) {
    const chain = [];
    while (next && pending.delete(next.id)) {
      chain.push(next);
      next = pending.get(next.reply_to);
    }
    for (const note of chain.reverse()) {
      // A missing, cross-thread or cyclic target falls back to this root.
      if (!placed.has(note.reply_to)) note.reply_to = root.id;
      result.push(note);
      placed.add(note.id);
    }
  }
  return result;
}

export function threadComments(rows) {
  const roots = [],
    replies = [],
    byId = new Map();
  for (const row of rows) {
    const match = header.exec(row.body);
    if (!match || !uuidPattern.test(match[1]) || !uuidPattern.test(match[2])) {
      const copy = { ...row };
      roots.push(copy);
      byId.set(row.id, copy);
      continue;
    }
    const note = {
      ...row,
      body: row.body.slice(match[0].length),
      reply_to: match[2],
    };
    replies.push([match[1], note]);
  }
  // Do not depend on the database's row order. A missing parent must not
  // attach an orphan to a different mix, even at an identical timestamp.
  for (const [id, note] of replies) {
    const root = byId.get(id);
    if (
      !root ||
      root.version_id !== note.version_id ||
      root.time !== note.time
    ) {
      delete note.reply_to;
      roots.push(note);
      continue;
    }
    (root.replies ??= []).push(note);
  }
  for (const root of roots) {
    if (root.replies) root.replies = orderedReplies(root);
  }
  return roots;
}

// Look up the direct recipient on this mix only. Never use a client-supplied
// time or thread id to place a reply, even if playback moved while typing.
export function prepareComment(fields, comments = []) {
  if (fields.reply_to == null) return { note: rootFields(fields), root: null };
  const target = fields.reply_to;
  const root = comments.find(
    (n) => n.id === target || n.replies?.some((r) => r.id === target),
  );
  if (!root || typeof target !== "string")
    throw new AppError("This comment isn’t available on this version.", 404);
  if (root.resolved)
    throw new AppError(
      "This thread is resolved. Reopen it before replying.",
      409,
    );
  const note = noteFields({ ...fields, time: root.time });
  if (note.body.length > replyLimit)
    throw new AppError("Keep your reply to 1,900 characters.");
  return { note: { ...note, reply_to: target }, root };
}

export function storedComment(fields, rows) {
  const { note, root } = prepareComment(
    fields,
    fields.reply_to == null ? [] : threadComments(rows),
  );
  if (!root) return note;
  return {
    author: note.author,
    time: root.time,
    body: encodeReply(root.id, note.reply_to, note.body),
  };
}

export function appendComment(mix, fields, createdAt) {
  const roots = mix.example ? [...mix.comments, mix.example] : mix.comments;
  const { note, root } = prepareComment(fields, roots);
  if (note.time > mix.duration)
    throw new AppError("Choose a time within this mix.");
  const created = {
    ...note,
    id: crypto.randomUUID(),
    version_id: mix.id,
    resolved: false,
    created_at: createdAt,
  };
  if (root) (root.replies ??= []).push(created);
  else {
    mix.comments.push(created);
    mix.comments.sort((a, b) => a.time - b.time);
  }
  return created;
}
