"use client";

import { useEffect, useRef, useState, useId } from "react";
import { replyLimit } from "../../lib/comment-threads.mjs";
import { wholeNote, stamp } from "../projects/store";
import "./comment-thread.css";

// Keep a separate draft from the top-level composer. Polls replace note
// objects, so use stable IDs for the draft, focus and the intended recipient.
export function useReplyDraft(versionId) {
  const [draft, setDraft] = useState(null);
  const [sent, setSent] = useState(null);
  const trigger = useRef(null);
  const current = draft?.versionId === versionId ? draft : null;
  useEffect(() => {
    setDraft(null);
    setSent(null);
  }, [versionId]);
  function open(root, target, button) {
    if (current?.pending) return;
    if (
      current?.text.trim() &&
      current.target !== target &&
      !window.confirm("Discard your unsent reply and reply to someone else?")
    )
      return;
    trigger.current = button;
    setSent(null);
    setDraft({
      versionId,
      root,
      target,
      text: current?.target === target ? current.text : "",
    });
  }
  function close() {
    if (current?.pending) return;
    setDraft(null);
    if (trigger.current?.isConnected) trigger.current.focus();
  }
  async function submit(author, save) {
    if (!current?.text.trim() || !author.trim() || current.pending) return;
    const pending = { ...current, pending: true, error: "" };
    setDraft(pending);
    try {
      const saved = await save({
        version_id: versionId,
        reply_to: current.target,
        author: author.trim().slice(0, 60),
        body: current.text.trim(),
      });
      setSent({ id: saved.id, root: current.root, versionId });
      setDraft((prev) => (prev === pending ? null : prev));
    } catch (error) {
      setDraft((prev) =>
        prev === pending
          ? { ...prev, pending: false, error: error.message }
          : prev,
      );
    }
  }
  return {
    current,
    open,
    close,
    submit,
    sent,
    dirty: !!current?.text.trim(),
    type: (text) =>
      setDraft((prev) =>
        prev && !prev.pending ? { ...prev, text, error: "" } : prev,
      ),
  };
}

const formatDate = (value) =>
  new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export default function CommentThread({
  note,
  editor,
  author,
  setAuthor,
  save,
  allowed = true,
  children,
  profile,
}) {
  const replies = note.replies || [];
  const active = editor.current?.root === note.id ? editor.current : null;
  const target =
    active &&
    (active.target === note.id
      ? note
      : replies.find((r) => r.id === active.target));
  const [collapsed, setCollapsed] = useState(false);
  const expanded = !collapsed || !!active;
  const canReply = allowed && !note.resolved;
  const groupId = useId();
  const text = useRef(null),
    name = useRef(null),
    justPosted = useRef(null);
  const sent =
    editor.sent?.root === note.id && editor.sent.versionId === note.version_id
      ? editor.sent.id
      : null;
  const sentHere = sent && replies.some((r) => r.id === sent);
  useEffect(() => {
    if (!active || !target) return;
    const field =
      name.current && !name.current.value.trim() ? name.current : text.current;
    field?.focus({ preventScroll: true });
    field?.form?.scrollIntoView({ block: "nearest" });
  }, [active?.target]);
  useEffect(() => {
    if (!sentHere || !justPosted.current) return;
    if (
      document.activeElement === document.body ||
      document.activeElement?.closest(".reply-form")
    ) {
      justPosted.current.focus({ preventScroll: true });
      justPosted.current.scrollIntoView({ block: "nearest" });
    }
  }, [sentHere, sent]);
  function replyButton(item) {
    if (!canReply) return null;
    return (
      <button
        type="button"
        className="reply-link"
        disabled={!!editor.current?.pending}
        aria-expanded={active?.target === item.id}
        aria-description={"Reply to " + item.author}
        onClick={(e) => {
          if (active?.target === item.id) {
            text.current?.focus();
            return;
          }
          setCollapsed(false);
          editor.open(note.id, item.id, e.currentTarget);
        }}
      >
        Reply
      </button>
    );
  }
  if (!canReply && !active && !replies.length && !children) return null;
  const people = new Map(replies.map((r) => [r.id, r.author]));
  return (
    <section className="reply-thread" aria-label={"Replies to " + note.author}>
      <div className="reply-actions">
        {replyButton(note)}
        {replies.length > 0 && (
          <button
            type="button"
            className="reply-count"
            aria-expanded={expanded}
            aria-controls={groupId}
            disabled={!!active}
            onClick={() => setCollapsed(!collapsed)}
          >
            {expanded ? "Hide" : "Show"} {replies.length}{" "}
            {replies.length === 1 ? "reply" : "replies"}
          </button>
        )}
        {children}
      </div>
      <div
        id={groupId}
        hidden={!expanded}
        className="reply-list"
        aria-live="polite"
        aria-relevant="additions"
      >
        {replies.map((r) => {
          const to = people.get(r.reply_to);
          return (
            <div
              className="reply-row"
              key={r.id}
              tabIndex={-1}
              ref={r.id === sent ? justPosted : null}
            >
              <div className="reply-meta">
                {r.example && profile ? (
                  profile(r.author)
                ) : (
                  <strong>{r.author}</strong>
                )}
                {to && <span className="reply-to">to {to}</span>}
                <time dateTime={r.created_at}>{formatDate(r.created_at)}</time>
              </div>
              <p>{r.body}</p>
              {replyButton(r)}
            </div>
          );
        })}
      </div>
      {active && target && (
        <form
          className="reply-form"
          aria-label="Write a reply"
          onSubmit={(e) => {
            e.preventDefault();
            if (canReply) editor.submit(author, save);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") {
              e.preventDefault();
              editor.close();
            }
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.requestSubmit();
            }
          }}
        >
          <div className="reply-context">
            <strong>Replying to {target.author}</strong>
            <span>{wholeNote(note) ? "Whole track" : stamp(note.time)}</span>
          </div>
          {setAuthor ? (
            <label className="reply-name">
              Reply as
              <input
                ref={name}
                value={author}
                required
                maxLength={60}
                disabled={active.pending}
                autoComplete="nickname"
                placeholder="Your name"
                onChange={(e) => setAuthor(e.target.value)}
              />
            </label>
          ) : (
            <span className="reply-by">As {author}</span>
          )}
          <textarea
            ref={text}
            rows={2}
            aria-label={"Reply to " + target.author}
            maxLength={replyLimit}
            placeholder="Write a reply…"
            value={active.text}
            required
            readOnly={active.pending}
            onChange={(e) => editor.type(e.target.value)}
          />
          {(!canReply || active.error) && (
            <div role="alert">
              {!canReply
                ? note.resolved
                  ? "This thread was resolved. Reopen it to continue."
                  : "This link is now listen-only."
                : active.error}
            </div>
          )}
          <div className="reply-buttons">
            <button
              type="button"
              className="reply-count"
              onClick={editor.close}
              disabled={active.pending}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="reply-send"
              disabled={
                !canReply ||
                active.pending ||
                !active.text.trim() ||
                !author.trim()
              }
            >
              {active.pending ? "Posting…" : "Post reply"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
