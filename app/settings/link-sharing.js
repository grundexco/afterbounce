"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {RoomList} from "../projects/rooms";
import ShareLink from "../share/copy-link";
import { libraryRequest } from "../projects/store";
import "./link-sharing.css";

const types = { all: "All", track: "Tracks", project: "Projects" };
const count = (n, label) => n + " " + label + (n === 1 ? "" : "s");

function LinkRow({ link, duplicate, busy, status, save }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const panel = useId();
  const track = link.kind === "track";
  const href =
    location.origin +
    (track ? "/share/" : "/listen/") +
    encodeURIComponent(link.token);
  const label = track ? "Track" : "Project";
  const context = track
    ? [link.project || "Unfiled", count(link.versions, "version")]
    : [count(link.members.length, "track"), "Listen only"];
  const direct = !track && link.members.filter((t) => t.direct).length;
  const alsoShared = link.inSharedProject
    ? "The current mix will still play through the project link."
    : direct
      ? count(direct, "separate track link") + " will stay active."
      : "";

  return (
    <li>
      <article
        className="link-row"
        aria-label={label + " · " + link.title + " · " + context[0]}
      >
        <div className="link-line">
          <span className="link-icon" aria-hidden="true">
            <svg
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path
                d={
                  track
                    ? "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"
                    : "M3 7V5a1 1 0 0 1 1-1h5l3 3h8a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18"
                }
              />
            </svg>
          </span>
          <div className="link-id">
            <h2>{link.title}</h2>
            <p>{[label, ...context].join(" · ")}</p>
            {duplicate && (
              <p>
                {link.mix && link.mix + " · "}
                {link.added &&
                  "Added " +
                    new Date(link.added).toLocaleDateString(undefined, {
                      dateStyle: "medium",
                    }) +
                    " · "}
                {label} ID {link.id.slice(-6)}
              </p>
            )}
          </div>
          <div className="link-actions">
            <ShareLink href={href} busy={busy} compact />
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panel}
              disabled={busy}
              onClick={() => {
                setOpen(!open);
                setConfirm(false);
              }}
            >
              {open ? "Done" : "Manage"}
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <path d={open ? "M3 10l5-5 5 5" : "M3 6l5 5 5-5"} />
              </svg>
            </button>
          </div>
        </div>
        <div className="link-access">
          {track && (
            <>
              <span>Comments {link.allow_comments ? "on" : "off"}</span>
              <span>Downloads {link.downloads ? "on" : "off"}</span>
            </>
          )}
          {link.featured && (
            <a href="/profile">Featured on public profile ↗</a>
          )}
          {link.inSharedProject && <strong>Also shared by project</strong>}
          {!!direct && <strong>{count(direct, "separate track link")}</strong>}
        </div>
        <div id={panel} hidden={!open} className="link-panel">
          {track ? (
            <>
              <p>
                Anyone with this link can hear every version, including future
                uploads. A timestamp only sets where playback starts.
              </p>
              <fieldset disabled={busy || confirm}>
                <legend>Listener permissions</legend>
                {["allow_comments", "downloads"].map((field) => (
                  <label key={field}>
                    <input
                      type="checkbox"
                      checked={link[field]}
                      onChange={(e) =>
                        save(link, { [field]: e.target.checked })
                      }
                    />
                    {field === "downloads"
                      ? "Allow downloads"
                      : "Allow comments"}
                  </label>
                ))}
              </fieldset>
            </>
          ) : (
            <>
              <p>
                Listeners hear the current mix of each track in project order.
                New tracks are included automatically.
              </p>
              <ol>
                {link.members.map((member, index) => (
                  <li key={index}>
                    {member.title}
                    {member.mix && " · " + member.mix}
                    {member.direct && <strong> · Separate link active</strong>}
                  </li>
                ))}
              </ol>
            </>
          )}
          <p role="status" className="link-notice">
            {status}
          </p>
          {confirm ? (
            <div className="link-confirm">
              <h3>
                Turn off the {link.kind} link for “{link.title}”?
              </h3>
              <p>
                The old link will stop opening. {alsoShared}{" "}
                {link.featured &&
                  "This track will disappear from your public profile."}
              </p>
              <p>Previously loaded or downloaded audio may still play.</p>
              <div>
                <button disabled={busy} onClick={() => setConfirm(false)}>
                  Cancel
                </button>
                <button
                  className="stop-sharing"
                  disabled={busy}
                  onClick={() => save(link, { enabled: false })}
                >
                  Confirm turn off
                </button>
              </div>
            </div>
          ) : (
            <div className="link-controls">
              <a href={href} target="_blank" rel="noreferrer">
                Open link ↗
              </a>
              <button
                className="stop-sharing"
                disabled={busy}
                onClick={() => setConfirm(true)}
              >
                Turn off link
              </button>
            </div>
          )}
        </div>
      </article>
    </li>
  );
}

export default function LinkSharing({ local }) {
  const [links, setLinks] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [updated, setUpdated] = useState(null);
  const result = useRef(null);
  const failure = useRef(null);
  useEffect(() => {
    if (error) failure.current?.focus();
    else if (notice) result.current?.focus();
  }, [error, notice]);
  const sequence = useRef(0);
  const saving = useRef(false);

  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const rows = await libraryRequest("links");
      if (request !== sequence.current) return;
      setLinks(rows);
      setError("");
    } catch (err) {
      if (request !== sequence.current) return;
      setLinks(null);
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    const reload = () => {
      if (saving.current) return;
      setUpdated(null);
      refresh();
    };
    reload();
    window.addEventListener("focus", reload);
    return () => {
      sequence.current++;
      window.removeEventListener("focus", reload);
    };
  }, [refresh]);

  async function save(link, change) {
    if (saving.current) return;
    saving.current = true;
    sequence.current++;
    setBusy(true);
    setError("");
    setUpdated(link.id);
    setNotice("");
    try {
      if (link.kind === "track") {
        await libraryRequest("links/" + link.id, "PATCH", {
          token: link.token,
          ...change,
        });
      } else {
        await libraryRequest("projects/" + link.id + "/share", "PUT", {
          enabled: false,
          expected_revision: link.revision,
        });
      }
      await refresh();
      if (change.enabled === false) {
        setUpdated(null);
        setNotice(
          "Turned off the " + link.kind + " link for “" + link.title + "”.",
        );
      }
    } catch (err) {
      setUpdated(null);
      setError(err.message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const query = search.trim().toLowerCase();
  const rows = (links || []).filter(
    (link) =>
      (filter === "all" || filter === link.kind) &&
      [
        link.title,
        link.project,
        link.mix,
        ...(link.members || []).map((t) => t.title),
      ].some((text) => text?.toLowerCase().includes(query)),
  );
  const identity = (link) =>
    JSON.stringify([link.kind, link.title, link.project]);
  const titles = new Map();
  for (const link of links || [])
    titles.set(identity(link), (titles.get(identity(link)) || 0) + 1);

  return (
    <section className="link-directory" aria-label="Active links">
      <RoomList/><h2>General links</h2>
      <p className="pref-lede">
        {local
          ? "These links only work on this Mac."
          : "Anyone with a link can open it or forward it."}{" "}
        Turning off a track link leaves project links active.
      </p>
      {error && (
        <div className="link-error" role="alert" ref={failure} tabIndex={-1}>
          {error}{" "}
          <button disabled={busy} onClick={refresh}>
            Refresh links
          </button>
        </div>
      )}
      {!links && !error && <p role="status">Loading links…</p>}
      {links?.length === 0 && (
        <div className="link-empty">
          <h2>No active general links</h2>
          <p>
            Choose Share track or Share project in your workspace to create a
            listening link.
          </p>
          <a href="/">Open projects →</a>
        </div>
      )}
      {!!links?.length && (
        <div className="link-tools">
          <div role="group" aria-label="Filter links">
            {Object.entries(types).map(([key, title]) => (
              <button
                key={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {title}{" "}
                <span>
                  {key === "all"
                    ? links.length
                    : links.filter((link) => link.kind === key).length}
                </span>
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Search links"
            placeholder="Search tracks or projects"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      )}
      <p className="link-notice" role="status" ref={result} tabIndex={-1}>
        {notice}
      </p>
      {!!links?.length && !rows.length && (
        <div className="link-empty">
          <p>No links match these filters.</p>
          <button
            onClick={() => {
              setFilter("all");
              setSearch("");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      <ul className="active-links">
        {rows.map((link) => (
          <LinkRow
            key={link.kind + link.token}
            link={link}
            duplicate={titles.get(identity(link)) > 1}
            status={
              updated === link.id
                ? busy
                  ? "Saving…"
                  : "Permissions saved."
                : ""
            }
            busy={busy}
            save={save}
          />
        ))}
      </ul>
    </section>
  );
}
