"use client";
import useDiscussion from "../use-discussion";
import { useState, useEffect, useRef } from "react";
import { Artwork } from "../projects/controls";
import { stamp } from "../projects/store";
import CommentThread, { useReplyDraft } from "../share/comment-thread";
import "../projects/room.css";
import "../projects/studio.css";
import "../projects/rooms.css";
async function request(url, body) {
  const response = await fetch(url, {
    cache: "no-store",
    referrerPolicy: "no-referrer",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(new Error(data.error || "Unable to open this link."), {
      status: response.status,
    });
  return data;
}
function Thread({ root, track, audio, role }) {
  const changed = useDiscussion(track.id, refresh);
  const [notes, set] = useState([]),
    [name, author] = useState(""),
    [text, edit] = useState(""),
    [time, pin] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const editor = useReplyDraft(track.id),
    url = root + "/comments/" + track.id,
    seq = useRef(0);
  async function refresh() {
    const n = ++seq.current;
    const rows = await request(url);
    if (n === seq.current) set(rows);
  }
  useEffect(() => {
    let stopped = false,
      timer;
    async function tick() {
      try {
        if (!document.hidden) await refresh();
      } catch {
        fail("Discussion unavailable. Refresh to check access.");
      } finally {
        if (!stopped) timer = setTimeout(tick, 4500);
      }
    }
    tick();
    return () => {
      stopped = true;
      seq.current++;
      clearTimeout(timer);
    };
  }, [url]);
  async function save(fields) {
    const result = await request(url, fields);
    changed();
    refresh().catch(() => fail("Posted. Reconnecting…"));
    return result;
  }
  return (
    <section className="studio-pane">
      <h2>Discussion</h2>
      <small>
        Visible to the producer and other reviewers of this version.
      </small>
      <form
        className="studio-pane"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          wait(true);
          fail("");
          try {
            await save({
              author: name,
              body: text,
              time: time ?? audio.current.currentTime,
            });
            edit("");
            pin(null);
          } catch (e) {
            fail(e.message);
          } finally {
            wait(false);
          }
        }}
      >
        <input
          placeholder="Your name"
          aria-label="Your name"
          required
          value={name}
          maxLength={60}
          onChange={(e) => author(e.target.value)}
        />
        <textarea
          aria-label="Leave a comment"
          placeholder="Leave a comment"
          maxLength={2000}
          value={text}
          required
          onFocus={() => {
            if (time === null) pin(audio.current.currentTime);
          }}
          onChange={(e) => edit(e.target.value)}
        />
        <div className="studio-tools">
          <button
            type="button"
            className="text-link"
            onClick={() => pin(audio.current.currentTime)}
          >
            {time === null ? "Pin current time" : "Pinned " + stamp(time)}
          </button>
          <button
            className="ink-btn"
            disabled={busy || !name.trim() || !text.trim()}
          >
            Post comment
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
      {notes.map((c) => (
        <article key={c.id}>
          <b>{c.author}</b>{" "}
          <button
            className="text-link"
            onClick={() => {
              audio.current.currentTime = c.time;
              audio.current.play().catch(() => {});
            }}
          >
            {stamp(c.time)}
          </button>{" "}
          {!!c.resolved && "Resolved"}
          <p>{c.body}</p>
          {role === "producer" && (
            <button
              className="text-link"
              disabled={busy}
              onClick={async () => {
                wait(true);
                try {
                  await request(root + "/resolve/" + track.id, {
                    id: c.id,
                    resolved: !c.resolved,
                  });
                  changed();
                  await refresh();
                } catch (e) {
                  fail(e.message);
                } finally {
                  wait(false);
                }
              }}
            >
              {c.resolved ? "Reopen thread" : "Mark resolved"}
            </button>
          )}
          <CommentThread
            note={c}
            author={name}
            setAuthor={author}
            editor={editor}
            save={save}
          />
        </article>
      ))}
    </section>
  );
}
export default function Listener({ token }) {
  const root = "/api/rooms/" + encodeURIComponent(token);
  const [room, show] = useState(null),
    [error, fail] = useState(null),
    [index, pick] = useState(0),
    [busy, wait] = useState(false);
  const audio = useRef(null),
    visit = useRef(true),
    next = useRef(false);
  const track = room?.tracks[index];
  async function load() {
    try {
      show(await request(root));
      fail(null);
    } catch (e) {
      fail(e);
      show(null);
    }
  }
  useEffect(() => {
    load();
  }, [root]);
  useEffect(() => {
    if (!room?.expires) return;
    const timer = setInterval(() => {
      if (Date.now() >= room.expires) {
        audio.current?.pause();
        show(null);
        fail(new Error("This link has expired."));
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [room]);
  return (
    <div className="record-room">
      <main className="private-listen studio-pane">
        <a className="room-brand" href="/welcome">
          afterbounce<span>.</span>
        </a>
        {error && <p role="alert">{error.message}</p>}
        {error?.status === 401 && (
          <a
            className="ink-btn"
            href={"/login?next=" + encodeURIComponent(location.pathname)}
          >
            Sign in to listen
          </a>
        )}
        {[423, 403, 429].includes(error?.status) && (
          <form
            className="studio-tools"
            onSubmit={async (e) => {
              e.preventDefault();
              wait(true);
              try {
                await request(root + "/unlock", {
                  password: e.target.elements.pass.value,
                });
                await load();
              } catch (e) {
                fail(e);
              } finally {
                wait(false);
              }
            }}
          >
            <input
              required
              aria-label="Link passphrase"
              type="password"
              name="pass"
              autoComplete="off"
              maxLength={128}
            />
            <button disabled={busy} className="ink-btn">
              Unlock
            </button>
          </form>
        )}
        {!room && !error && <p role="status">Opening listening link…</p>}
        {track && (
          <>
            <div className="listening-hero">
              <Artwork seed={track.id} />
              <div>
                <small>
                  {room.artist || "Private listening"} · {room.role}
                </small>
                <h1>{room.title}</h1>
                <p>
                  {track.title} · {track.label}
                </p>
              </div>
            </div>
            <audio
              key={track.id}
              ref={audio}
              controls
              playsInline
              preload="metadata"
              controlsList="nodownload"
              src={root + "/audio/" + track.id}
              onLoadedMetadata={() => {
                if (next.current) {
                  next.current = false;
                  audio.current.play().catch(() => {});
                }
              }}
              onPlaying={() => {
                if (!audio.current.dataset.counted) {
                  audio.current.dataset.counted = "yes";
                  request(root + "/play", {
                    id: track.id,
                    visit: visit.current,
                  }).catch(() => {});
                  visit.current = false;
                }
              }}
              onEnded={() => {
                if (index + 1 < room.tracks.length) {
                  next.current = true;
                  pick(index + 1);
                }
              }}
              onError={() => {
                fail(
                  new Error("Playback unavailable. Refresh to check access."),
                );
              }}
            />
            {room.role === "engineer" && (
              <a href={root + "/download/" + track.id}>Download this version</a>
            )}
            {room.tracks.length > 1 && (
              <div>
                {room.tracks.map((t, i) => (
                  <button
                    className="playlist-pick"
                    key={t.id}
                    aria-pressed={i === index}
                    onClick={() => {
                      next.current = false;
                      pick(i);
                    }}
                  >
                    {i + 1} · {t.title}{" "}
                    <small>
                      {t.label} · {stamp(t.duration)}
                    </small>
                  </button>
                ))}
              </div>
            )}
            {room.role !== "listener" && (
              <Thread
                role={room.role}
                key={track.id}
                {...{ root, track, audio }}
              />
            )}
          </>
        )}
        <footer>Made for MIS325.</footer>
      </main>
    </div>
  );
}
