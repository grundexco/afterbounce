"use client";
import { useEffect, useRef, useState } from "react";
import { bindDevicePlayback } from "../../lib/device-playback.mjs";
import { libraryRequest } from "./store";
import { stamp } from "./store";
import { recorded } from "./track-information";
import "../library/track-sheet-player.css";
import { Dialog } from "./controls";
export function useListening({
  mix,
  track,
  deck,
  modal,
  clip,
  skip,
  loop,
  open,
}) {
  const control = useRef();
  useEffect(() => {
    control.current = { deck, skip, open, modal, clip, loop };
  });
  useEffect(() => {
    if (!mix) return;
    const audio = deck.props.ref.current;
    const unbind = bindDevicePlayback(audio, {
      title: track.title,
      mix: mix.label,
      play: () => control.current.deck.play(),
      pause: () => control.current.deck.pause(),
      skip: (d) => control.current.skip(d),
    });
    const key = (e) => {
      const { deck, skip, open, modal, clip } = control.current;
      if (
        clip ||
        modal ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target.closest?.(
          "button,a,input,textarea,select,summary,[contenteditable],dialog",
        )
      )
        return;
      if ([" ", "k"].includes(e.key)) deck.toggle();
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const d = e.key === "ArrowRight" ? 1 : -1;
        if (e.shiftKey) skip(d);
        else deck.seek(Math.min(mix.duration, deck.position() + 5 * d));
      } else if (e.key === "q") open("queue");
      else return;
      e.preventDefault();
    };
    const guard = () => {
      const { loop, deck } = control.current;
      if (
        loop?.id === mix.id &&
        loop.enabled &&
        !audio.paused &&
        !audio.seeking &&
        audio.currentTime >= loop.end - 0.03
      )
        deck.seek(loop.start);
    };
    const t = setInterval(guard, 45);
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", key);
      unbind?.();
    };
  }, [mix?.id, track?.title, mix?.label]);
}
export function Preferences({ url, close }) {
  const frame = useRef(null);
  return (
    <Dialog title="Workspace settings" onClose={close}>
      <iframe
        className="studio-settings"
        title="Settings and profile"
        ref={frame}
        src={url}
        onLoad={() => {
          const doc = frame.current?.contentDocument;
          if (!doc) return;
          if (["/", "/try", "/login"].includes(doc.location.pathname)) {
            close();
            return;
          }
          doc.addEventListener("click", (e) => {
            const link = e.target.closest("a");
            if (!link || link.target === "_blank") return;
            if (
              link.origin !== location.origin ||
              !/^\/(profile|settings|account)(\/|$)/.test(link.pathname)
            ) {
              e.preventDefault();
              if (link.origin === location.origin && link.pathname === "/")
                close();
              else window.open(link.href, "_blank", "noopener,noreferrer");
            }
          });
        }}
      />
    </Dialog>
  );
}
export function RangeTools({ mix, deck, loop, setLoop, zoom, setZoom }) {
  const duration = mix.duration,
    gap = Math.min(0.25, duration);
  const active = loop?.id === mix.id;
  const start = active ? loop.start : 0,
    end = active ? loop.end : duration;
  function change(start, end, enabled = loop?.enabled) {
    setLoop({ id: mix.id, start, end, enabled });
    if (enabled && (deck.position() < start || deck.position() >= end))
      deck.seek(start);
  }
  return (
    <div className="loop-tools">
      <div className="studio-tools">
        <label>
          Zoom{" "}
          <select
            aria-label="Waveform zoom"
            value={zoom}
            onChange={(e) => setZoom(+e.target.value)}
          >
            {[1, 2, 4, 8].map((n) => (
              <option value={n} key={n}>
                {n}×
              </option>
            ))}
          </select>
        </label>
        <button
          className="text-link"
          onClick={() =>
            active
              ? setLoop(null)
              : change(
                  Math.min(duration - gap, deck.position()),
                  Math.min(duration, deck.position() + 8),
                  false,
                )
          }
        >
          {active ? "Clear region" : "Select region"}
        </button>
        {active && (
          <button
            className="text-link"
            aria-pressed={!!loop.enabled}
            onClick={() => {
              change(start, end, !loop.enabled);
              if (!loop.enabled) {
                deck.seek(start);
                deck.play();
              }
            }}
          >
            {loop.enabled ? "Stop looping" : "Loop region"}
          </button>
        )}
      </div>
      {active && (
        <div className="region-edges">
          {["Start", "End"].map((s, i) => (
            <label key={s}>
              {s} {stamp(i ? end : start)}
              <input
                aria-label={"Region " + s.toLowerCase()}
                type="range"
                min={0}
                max={duration}
                step=".01"
                value={i ? end : start}
                onChange={(e) =>
                  i
                    ? change(start, Math.max(start + gap, +e.target.value))
                    : change(Math.min(end - gap, +e.target.value), end)
                }
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
export function Timeline({ track, mix, choose, change, compare }) {
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  return (
    <details className="mix-log">
      <summary>Version history</summary>
      <ol>
        {track.versions.map((v) => {
          const note = track.versions
            .flatMap((m) => m.comments)
            .find((n) => n.id === v.addressed_comment_id);
          return (
            <li key={v.id}>
              <button className="text-link" onClick={() => choose(v)}>
                {v.label}
              </button>{" "}
              <small>{recorded(v)}</small>
              <p>{v.change_note || "No changes described"}</p>
              {note && (
                <small>
                  Addressed · {note.author} · {note.body}
                </small>
              )}
            </li>
          );
        })}
      </ol>
      <form
        key={mix.id + mix.change_note}
        className="studio-tools"
        onSubmit={async (e) => {
          e.preventDefault();
          fail("");
          wait(true);
          try {
            await change("versions/" + mix.id, "PATCH", {
              change_note: e.target.elements.entry.value.trim(),
              expected_change_note: mix.change_note || "",
            });
          } catch (e) {
            fail(e.message);
          } finally {
            wait(false);
          }
        }}
      >
        <textarea
          aria-label="Describe changes"
          name="entry"
          maxLength={500}
          defaultValue={mix.change_note}
          placeholder={"What changed in " + mix.label + "?"}
        />
        <button className="soft-btn" disabled={busy}>
          Save change log
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
function LinkAlerts() {
  const [events, set] = useState([]),
    [error, fail] = useState("");
  useEffect(() => {
    let live = true;
    const load = async () => {
      if (document.hidden) return;
      try {
        const rooms = await libraryRequest("rooms");
        if (live) {
          set(
            rooms
              .flatMap((r) =>
                r.activity.events.map((e) => ({ ...e, title: r.title })),
              )
              .sort((a, b) => b.at - a.at)
              .slice(0, 6),
          );
          fail("");
        }
      } catch {
        if (live) fail("Link activity is temporarily unavailable.");
      }
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);
  return (
    <section aria-label="Link activity">
      <div className="studio-head">
        <a className="text-link" href="/settings/links">
          Manage links
        </a>
      </div>
      {error && <small role="alert">{error}</small>}
      <div aria-live="polite">
        {events.map((e, i) => (
          <p key={e.at + "-" + i}>
            <small>
              {e.event} · {e.title} · {new Date(e.at).toLocaleString()}
            </small>
          </p>
        ))}
        {!events.length && !error && (
          <small>
            Plays and passphrase checks on selected versions will appear here.
          </small>
        )}
      </div>
    </section>
  );
}
export function Activity({ tracks, groups, visit, tasks, toggle, guest }) {
  const events = tracks
    .flatMap((t) =>
      t.versions.flatMap((v) => [
        { t, v, label: "Version uploaded", at: v.created_at },
        ...v.comments.flatMap((c) => [
          {
            t,
            v,
            c,
            label:
              (c.resolved ? "Resolved · " : "") + c.author + " · " + c.body,
            at: c.created_at,
          },
          ...(c.replies || []).map((r) => ({
            t,
            v,
            c,
            label: r.author + " replied · " + r.body,
            at: r.created_at,
          })),
        ]),
      ]),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  const [only, set] = useState(false);
  return (
    <div className="studio-pane activity-list">
      <div className="studio-head">
        <b>{only ? "Open tasks" : "Recent updates"}</b>
        <button
          className="soft-btn"
          aria-pressed={only}
          onClick={() => set(!only)}
        >
          {only ? "All activity" : "Revision tasks"}
        </button>
      </div>
      {!guest && !only && (
        <details>
          <summary>Link activity</summary>
          <LinkAlerts />
        </details>
      )}
      {only && (
        <small>
          Marked feedback for your next version. Open a task and choose Add
          version to link it to a new mix.
        </small>
      )}
      {!events.some((e) => !only || tasks.includes(e.c?.id)) && (
        <p>{only ? "No open tasks." : "No activity here yet."}</p>
      )}
      {events
        .filter(
          (e) => !only || (tasks.includes(e.c?.id) && e.at === e.c.created_at),
        )
        .map(({ t, v, c, label, at }, i) => (
          <div key={i} className="studio-line">
            <button
              onClick={() =>
                visit(
                  t,
                  groups.find((g) => g.track_ids.includes(t.id)),
                  v,
                  c,
                )
              }
            >
              <b>
                {t.title} · {v.label}
              </b>
              <small>{label}</small>
              <small>{new Date(at).toLocaleString()}</small>
            </button>
            {c && tasks.includes(c.id) && (
              <button className="text-link" onClick={() => toggle(c)}>
                Finish task
              </button>
            )}
          </div>
        ))}
    </div>
  );
}
