"use client";
import { useState, useEffect } from "react";
import ShareLink from "../share/copy-link";
import { libraryRequest } from "./store";
import "./rooms.css";
const url = (r) => location.origin + "/hear/" + r.key + "/" + r.slug;
const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 54)
    .replace(/^-|-$/g, "") || "session";
export function CreateRoom({ picks, artist, back }) {
  const [ordered, order] = useState(picks),
    [role, setRole] = useState("listener");
  const [room, done] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const inviteRequired = ["artist", "producer", "engineer"].includes(role);
  const title = (picks.length === 1 ? picks[0].title : "Beat pack").slice(
    0,
    100,
  );
  async function create(e) {
    e.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    wait(true);
    fail("");
    try {
      done(
        await libraryRequest("rooms", "POST", {
          ...values,
          ids: ordered.map((t) => t.version.id),
          days: Number(values.days),
        }),
      );
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return room ? (
    <div className="sharing-sheet">
      <b>
        {room.title} · {room.role}
      </b>
      <p role="status">Link ready. Only the selected versions are included.</p>
      <ShareLink href={url(room)} />
      <a href="/settings/links">Manage all links →</a>
    </div>
  ) : (
    <form className="studio-pane room-create" onSubmit={create}>
      {back && (
        <button type="button" className="text-link" onClick={back}>
          ← General links
        </button>
      )}
      <p>
        Only these versions. Future uploads stay out. Existing links keep their
        own access.
      </p>
      {ordered.map(({ title, version }, i) => (
        <div key={version.id} className="room-pick">
          <b>
            {i + 1}. {title} · {version.label}
          </b>
          {i > 0 && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                const next = ordered.slice();
                next.splice(i, 1);
                next.splice(i - 1, 0, ordered[i]);
                order(next);
              }}
            >
              Move up
            </button>
          )}
        </div>
      ))}
      <label>
        Link name
        <input required name="title" maxLength={100} defaultValue={title} />
      </label>
      <label>
        Artist credit
        <input name="artist" maxLength={80} defaultValue={artist || ""} />
      </label>
      <label>
        Custom URL ending
        <input
          name="slug"
          required
          maxLength={55}
          defaultValue={slugify(title)}
        />
      </label>
      <label>
        Access
        <select
          aria-label="Access"
          name="role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="listener">Listener · play only</option>
          <option value="reviewer">Reviewer · play &amp; comment</option>
          <option value="artist">Artist · invited reviewer</option>
          <option value="producer">Producer · comment &amp; resolve</option>
          <option value="engineer">Engineer · comment &amp; download</option>
        </select>
      </label>
      {role !== "listener" && (
        <small>
          Includes the version’s existing discussion. Comments are visible to
          everyone with comment access to that version.
        </small>
      )}
      <label>
        Restrict to verified email {!inviteRequired && "· optional"}
        <input
          type="email"
          autoComplete="off"
          required={inviteRequired}
          name="email"
          maxLength={254}
        />
      </label>
      <small>Send the link yourself. No invitation email is sent.</small>
      <label>
        Passphrase · optional
        <input
          type="password"
          autoComplete="new-password"
          name="password"
          minLength={10}
          maxLength={128}
          placeholder="10 or more characters"
        />
      </label>
      <label>
        Expires
        <select name="days" defaultValue="7">
          <option value="1">24 hours</option>
          <option value="7">7 days</option>
          <option value="30">30 days</option>
          <option value="0">Never</option>
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="ink-btn" disabled={busy}>
        {busy ? "Creating…" : "Create listening link"}
      </button>
    </form>
  );
}
export function RoomList() {
  const [rooms, show] = useState([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function load() {
    try {
      show(await libraryRequest("rooms"));
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function revoke(r) {
    if (
      !confirm(
        "Turn off " +
          r.title +
          "? Its link will stop opening. Already loaded audio can finish playing.",
      )
    )
      return;
    wait(true);
    try {
      await libraryRequest("rooms/" + r.key, "DELETE");
      await load();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="room-index" aria-label="Selected version links">
      <header>
        <h2>Selected versions &amp; packs</h2>
        <button onClick={load}>Refresh activity</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!rooms.length && !error && (
        <p>
          Choose Only this version on a track, or use All tracks → Manage tracks
          in Projects to share a selection.
        </p>
      )}
      {rooms.map((r) => {
        const expired = r.expires > 0 && r.expires <= Date.now();
        return (
          <details key={r.key}>
            <summary>
              {r.title} · {r.count} {r.count === 1 ? "version" : "versions"} ·{" "}
              {expired ? "Expired" : r.role} {r.inviteOnly && "· Invited only"}{" "}
              {r.protected && "· Passphrase"}
            </summary>
            <p>{r.labels.join(" / ")}</p>
            <p>
              {r.expires
                ? "Expires " + new Date(r.expires).toLocaleString()
                : "No expiration"}
            </p>
            <p>
              {r.activity.plays} plays · {r.activity.visits} listening sessions
            </p>
            <small>
              Approximate counts. No IP addresses or listener profiles are kept.
            </small>
            <ul>
              {r.activity.events.map(({ event, at }, i) => (
                <li key={i}>
                  {event} · {new Date(at).toLocaleString()}
                </li>
              ))}
            </ul>
            {!expired && <ShareLink href={url(r)} />}
            <button
              className="button"
              disabled={busy}
              onClick={() => revoke(r)}
            >
              Turn off listening link
            </button>
          </details>
        );
      })}
    </section>
  );
}
