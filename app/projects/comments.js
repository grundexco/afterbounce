"use client";
import { useState, useRef, useEffect } from "react";
import SessionPerson from "../session-person";
import CommentThread, { useReplyDraft } from "../share/comment-thread";
import { sessionStamp, storyIndex } from "../../lib/session-story.mjs";
import { wholeMark, wholeNote, stamp } from "./store";

export default function Comments({
  mix,
  track,
  artist,
  producer,
  temporary,
  demo,
  deck,
  selected,
  showNote,
  save,
  resolve,
  choose,
  step,
  dirty,
  asProducer,
  name,
  region,
  tasks,
  toggle,
  draftKey,
  setName,
}) {
  const editor = useReplyDraft(mix.id);
  const [body, setBody] = useState(() => {
      try {
        return (draftKey && sessionStorage.getItem(draftKey)) || "";
      } catch {
        return "";
      }
    }),
    [attach, attachRegion] = useState(false),
    [point, setPoint] = useState(null),
    [whole, setWhole] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const focused = useRef(null);
  useEffect(() => {
    if (!region) attachRegion(false);
  }, [region]);
  useEffect(() => {
    if (draftKey && !busy)
      try {
        if (body) sessionStorage.setItem(draftKey, body);
        else sessionStorage.removeItem(draftKey);
      } catch {}
  }, [body, draftKey, busy]);
  const listening = demo && !producer;
  const author = listening ? name : artist;
  const threadProps = {
    editor,
    author,
    setAuthor: listening ? setName : null,
    save,
  };
  useEffect(() => {
    dirty.current = !!body.trim() || editor.dirty;
    return () => {
      dirty.current = false;
    };
  }, [body, editor.dirty, dirty]);
  const notes = [...mix.comments].sort(
    (a, b) =>
      Number(b.id === selected) - Number(a.id === selected) ||
      b.created_at.localeCompare(a.created_at),
  );
  const cue = () =>
    Math.min(mix.duration, Math.round(deck.position() * 100) / 100);
  function pin() {
    setWhole(false);
    attachRegion(false);
    setPoint(cue());
  }
  useEffect(() => {
    if (selected && focused.current)
      focused.current.focus({ preventScroll: true });
  }, [selected]);
  async function post(e) {
    e.preventDefault();
    if (busy || !body.trim() || !author.trim()) return;
    setBusy(true);
    setError("");
    try {
      const range = attach && region;
      const time = range ? region.start : whole ? 0 : (point ?? cue());
      const saved = await save({
        time,
        body:
          (range
            ? "[Until " + stamp(region.end) + "] "
            : whole
              ? wholeMark
              : "") + body.trim(),
        author: author.trim().slice(0, 60),
        version_id: mix.id,
      });
      setPoint(null);
      setBody("");
      attachRegion(false);
      setWhole(false);
      showNote(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const next =
    track.versions[track.versions.findIndex((v) => v.id === mix.id) - 1];
  return (
    <section className="discussion" aria-labelledby="discussion-title">
      <h2 id="discussion-title">
        Comments <small>on {mix.label}</small>
      </h2>
      <form className="speak" onSubmit={post}>
        <div className="post-top">
          {demo && !producer ? (
            <label>
              Your name
              <input
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="off"
              />
            </label>
          ) : (
            <strong>{artist}</strong>
          )}
          <div className="comment-scope">
            <button
              type="button"
              aria-pressed={!whole && !attach}
              onClick={pin}
              title="Use the current playback time"
            >
              {point !== null && !whole ? "Pinned " : "At "}
              <time>{stamp(point !== null && !whole ? point : deck.time)}</time>
            </button>
            <button
              type="button"
              aria-pressed={whole}
              onClick={() => {
                setWhole(true);
                attachRegion(false);
                setPoint(null);
              }}
            >
              Whole track
            </button>
            {region && (
              <button
                type="button"
                aria-pressed={attach}
                onClick={() => {
                  attachRegion(true);
                  setWhole(false);
                  setPoint(region.start);
                }}
              >
                Region {stamp(region.start)}–{stamp(region.end)}
              </button>
            )}
          </div>
        </div>
        <label className="message-field">
          Leave a comment
          <textarea
            rows={2}
            maxLength={attach ? 1975 : whole ? 1986 : 2000}
            readOnly={busy}
            value={busy ? "" : body}
            required
            placeholder="What do you hear?"
            onFocus={() => {
              if (!whole && point === null) pin();
            }}
            onChange={(e) => {
              setBody(e.target.value);
            }}
          />
        </label>
        <div className="post-bottom">
          <small>
            {temporary
              ? "Temporary · resets on reload"
              : whole
                ? "Applies to this version as a whole"
                : "Attached to this version and time"}
          </small>
          <button
            className="ink-btn"
            disabled={busy || !body.trim() || !author.trim()}
          >
            {busy ? "Posting…" : "Post comment"}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
      {notes.map((n) => {
        const active = n.id === selected;

        const answer = track.versions.find(
          (v) => v.addressed_comment_id === n.id,
        );
        return (
          <article
            className="posted"
            key={n.id}
            tabIndex={active ? -1 : undefined}
            ref={active ? focused : null}
            aria-label={active ? "Selected comment" : undefined}
            data-active={active}
          >
            <div>
              <b>{n.author}</b>
              {wholeNote(n) ? (
                <small>Whole track</small>
              ) : (
                <button className="moment" onClick={() => showNote(n)}>
                  <time>{stamp(n.time)}</time>
                </button>
              )}
              {!!n.resolved && <small>Resolved</small>}
              <small className="when-note">
                {new Date(n.created_at).toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </small>
            </div>
            <p>{wholeNote(n) ? n.body.slice(wholeMark.length) : n.body}</p>
            <CommentThread note={n} {...threadProps}>
              {listening ? (
                <button
                  className="text-link"
                  type="button"
                  onClick={() => asProducer(n)}
                >
                  Open as producer →
                </button>
              ) : (
                <button
                  className="text-link"
                  type="button"
                  disabled={editor.current?.root === n.id && editor.dirty}
                  onClick={() => resolve(n)}
                >
                  {n.resolved ? "Reopen comment" : "Mark resolved"}
                </button>
              )}
              {!listening && (
                <button
                  className="text-link"
                  type="button"
                  aria-pressed={tasks.includes(n.id)}
                  onClick={() => toggle(n)}
                >
                  {tasks.includes(n.id) ? "Finish task" : "Make revision task"}
                </button>
              )}
              {answer && (
                <button
                  className="text-link"
                  type="button"
                  onClick={() => choose(answer)}
                >
                  Hear response · {answer.label} →
                </button>
              )}
            </CommentThread>
          </article>
        );
      })}
      {step && (
        <div className="artist-thread">
          <small>Demo conversation · {mix.label}</small>
          {step.artist && (
            <>
              <div>
                <SessionPerson name={artist} />
              </div>
              <p>{step.artist}</p>
            </>
          )}
          <div className="response-thread">
            <SessionPerson name={step.guest} />{" "}
            <button
              className="moment"
              onClick={() => {
                deck.seek(step.time);
                deck.play();
              }}
            >
              {stamp(step.time)}
            </button>
            <small className="when-note">
              {sessionStamp(mix.take ?? storyIndex(step.id), true)}
            </small>
            <p>{step.idea}</p>
            <CommentThread
              note={mix.example}
              {...threadProps}
              profile={(person) => <SessionPerson name={person} />}
            >
              {listening && (
                <button
                  className="text-link"
                  type="button"
                  onClick={() => asProducer(mix.example)}
                >
                  Switch to producer
                </button>
              )}
            </CommentThread>
            {next && (next.sketch != null || storyIndex(next.id) >= 0) && (
              <button
                type="button"
                className="text-link"
                onClick={() => choose(next, track, step.time, true)}
              >
                Hear {next.label} →
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
