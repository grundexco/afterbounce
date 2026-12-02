"use client";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import "./visualizer/visualizer.css";
import AccountMenu from "./account-menu";
import LocalProfile, { useLocalProducerName } from "./local-profile";
import { guestApi, useGuestAudio } from "../lib/guest-api";
import { uploadHostedAudio } from "../lib/hosted-upload";
import { preciseTime } from "../lib/hook-range";

function Icon({ name, size = 20 }) {
  const paths = {
    play: <path d="m9 5 11 7-11 7Z" />,
    pause: (
      <>
        <path d="M8 5v14M16 5v14" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),
    library: (
      <>
        <rect x="4" y="4" width="5" height="16" rx="1" />
        <path d="M13 4v16M18 4l3 16" />
      </>
    ),
    link: (
      <>
        <path
          d="m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0"
          transform="translate(0 0) scale(.95)"
        />
      </>
    ),
    upload: (
      <>
        <path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4" />
      </>
    ),
    chat: (
      <path d="M20 15a3 3 0 0 1-3 3H8l-5 3V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3Z" />
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    download: <path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4" />,
    edit: (
      <>
        <path d="m16 3 5 5-12 12-6 1 1-6ZM13 6l5 5" />
      </>
    ),
    volume: (
      <>
        <path d="m3 9 5 0 5-5v16l-5-5H3Z" />
        <path d="M17 8a7 7 0 0 1 0 8" />
      </>
    ),
    back: <path d="m13 6-6 6 6 6M7 12h13" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === "play" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.library}
    </svg>
  );
}
const formatTime = (n) =>
  Math.floor((n || 0) / 60) +
  ":" +
  String(Math.floor((n || 0) % 60)).padStart(2, "0");
const date = (s) =>
  new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const swatches = ["copper", "sage", "violet", "gold", "blue"];
function reviewMix(track) {
  const current = track.versions.find((v) => v.id === track.current_version_id);
  if (current?.comments.some((c) => !c.resolved)) return current;
  return track.versions.find((v) => v.comments.some((c) => !c.resolved));
}
const collectionLabels = {
  all: "All tracks",
  shared: "Shared tracks",
  review: "Needs review",
};

function Cover({ track, small = false }) {
  const canvas = useRef(null);
  // A track keeps its printed sleeve when its current mix changes.
  const original = track.versions.at(-1);
  const seed = [...track.id].reduce(
    (sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0,
    0,
  );
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    const peaks = original?.peaks;
    if (!ctx || !peaks?.length) return;
    ctx.clearRect(0, 0, 256, 256);
    const phase = ((seed % 360) * Math.PI) / 180;
    const lines = 24;
    for (let line = 0; line < lines; line++) {
      const depth = line / lines;
      ctx.beginPath();
      for (let x = -4; x <= 260; x += 2) {
        const sample = Math.floor((Math.max(0, x) / 256) * (peaks.length - 1));
        const amplitude = peaks[(sample + line) % peaks.length];
        const ridge = Math.sin(x / 50 + phase + depth * 2);
        const y = 54 + line * 7 + ridge * (20 + 16 * depth) - amplitude * 22;
        if (x === -4) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(253,245,220," + (0.36 + depth * 0.54) + ")";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }, [original?.peaks, seed]);
  return (
    <div
      aria-hidden="true"
      className={
        "cover " + swatches[seed % swatches.length] + (small ? " small" : "")
      }
    >
      <canvas ref={canvas} width="256" height="256" />
    </div>
  );
}
async function networkApi(url, method = "GET", data) {
  const r = await fetch("/api/" + url, {
    method,
    headers:
      data instanceof FormData
        ? {}
        : data
          ? { "Content-Type": "application/json" }
          : {},
    body:
      data instanceof FormData ? data : data ? JSON.stringify(data) : undefined,
    cache: "no-store",
  });
  if (!r.ok) {
    const result = await r.json().catch(() => ({}));
    const error = new Error(
      result.error || "Could not reach the library. Try again.",
    );
    error.status = r.status;
    throw error;
  }
  return r.json();
}

function Modal({ title, onClose, children }) {
  const ref = useRef();
  const titleId = useId();
  useEffect(() => {
    const el = ref.current,
      previous = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      aria-labelledby={titleId}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export default function Workspace({
  shareToken,
  hosted = false,
  guest = false,
  canSignIn = true,
  account = null,
}) {
  const shared = !!shareToken;
  const api = guest ? guestApi : networkApi;
  const studioPath = guest ? "/try/visualizer/" : "/visualizer/";
  const localProfile = useLocalProducerName(!hosted && !shared && !guest);
  const displayName = hosted
    ? account?.displayName || "Producer"
    : guest ? "Guest producer" : localProfile.name;
  const [tracks, setTracks] = useState([]),
    [selected, setSelected] = useState(null),
    [versionId, setVersionId] = useState(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [syncError, setSyncError] = useState(""),
    [toast, setToast] = useState("");
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [sort, setSort] = useState("recent"),
    [tagFilter, setTagFilter] = useState(""),
    [modal, setModal] = useState(null);
  const [time, setTime] = useState(0),
    [playing, setPlaying] = useState(false),
    [volume, setVolume] = useState(0.75);
  const defaultAuthor = shared
    ? ""
    : !hosted && displayName === "Michael Grund"
      ? "Michael"
      : displayName.slice(0, 60);
  const [author, setAuthor] = useState(defaultAuthor),
    [note, setNote] = useState(""),
    [noteTime, setNoteTime] = useState(null);
  const [posting, setPosting] = useState(false),
    [showResolved, setShowResolved] = useState(false),
    [activeNoteId, setActiveNoteId] = useState(null),
    [busy, setBusy] = useState(false);
  const lastDefaultAuthor = useRef(defaultAuthor);
  useEffect(() => {
    const previous = lastDefaultAuthor.current;
    lastDefaultAuthor.current = defaultAuthor;
    setAuthor((current) => (current === previous ? defaultAuthor : current));
  }, [defaultAuthor]);
  const audio = useRef(null),
    loadSequence = useRef(0),
    leavingNotes = useRef(false),
    noteScope = useRef(null),
    compareResume = useRef(null);
  const track = tracks.find((t) => t.id === selected) || tracks[0];
  const version =
    track?.versions.find((v) => v.id === versionId) ||
    track?.versions.find((v) => v.id === track.current_version_id);
  const guestSource = useGuestAudio(guest ? version?.id : null);
  noteScope.current = { versionId: version?.id, body: note };
  const refresh = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      const data = shared
        ? [await api("shared/" + shareToken)]
        : await api("library");
      if (sequence === loadSequence.current) {
        setTracks(data);
        setSyncError("");
      }
      return data;
    } catch (err) {
      if (sequence === loadSequence.current) {
        setSyncError(err.message);
        if ([401, 403, 404].includes(err.status)) {
          audio.current?.pause();
          setTracks([]);
          setModal(null);
        }
      }
      throw err;
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [api, shareToken, shared]);
  useEffect(() => {
    if (!shared) {
      const params = new URLSearchParams(window.location.search);
      if (params.get("track")) setSelected(params.get("track"));
      if (params.get("mix")) setVersionId(params.get("mix"));
      const start = params.get("start");
      if (start === "upload" || start === "demo") {
        setModal(start);
        const url = new URL(window.location.href);
        url.searchParams.delete("start");
        window.history.replaceState(window.history.state, "", url);
      }
    }
  }, [shared]);
  useEffect(() => {
    let active = true;
    let timer;
    const poll = async () => {
      try {
        await refresh();
      } catch (err) {
        if (shared && [401, 403, 404].includes(err.status)) return;
      }
      if (active) timer = setTimeout(poll, 5000);
    };
    poll();
    return () => {
      active = false;
      ++loadSequence.current;
      clearTimeout(timer);
    };
  }, [refresh, shared]);
  useEffect(() => {
    if (track && !versionId) setVersionId(track.current_version_id);
  }, [track, versionId]);
  useEffect(() => {
    setTime(0);
    setPlaying(false);
    setNote("");
    setNoteTime(null);
    setShowResolved(false);
    setActiveNoteId(null);
  }, [version?.id]);
  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume, version?.id]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    const warn = (e) => {
      if (note && !leavingNotes.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [note]);
  function guardLeave(e) {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button > 0
    )
      return;
    if (note && !window.confirm("Leave without saving your note?")) {
      e.preventDefault();
      return;
    }
    leavingNotes.current = true;
  }
  function choose(t, id, atPosition = null) {
    const nextVersion = id || t.current_version_id;
    if (track?.id === t.id && version?.id === nextVersion) return;
    if (note && !window.confirm("Discard the unsent note and switch mixes?"))
      return;
    compareResume.current = atPosition;
    setSelected(t.id);
    setVersionId(nextVersion);
    setError("");
  }
  const compareTarget = track?.versions.find((v) =>
    version?.id === track.current_version_id
      ? v.id !== track.current_version_id
      : v.id === track.current_version_id,
  );
  function compareMix() {
    if (!compareTarget || !audio.current) return;
    choose(track, compareTarget.id, {
      id: compareTarget.id,
      time: audio.current.currentTime,
      playing: !audio.current.paused,
    });
  }
  function restoreComparison(event) {
    const resume = compareResume.current;
    if (!resume || resume.id !== version.id) return;
    compareResume.current = null;
    const el = event.currentTarget;
    const end = Math.min(
      version.duration,
      Number.isFinite(el.duration) ? el.duration : version.duration,
    );
    el.currentTime = Math.min(resume.time, end);
    setTime(el.currentTime);
    if (resume.playing && el.currentTime < end) {
      el.play().catch(() => {
        if (audio.current === el)
          setToast("Mix switched. Press Play to resume.");
      });
    }
  }
  async function action(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function seek(t) {
    if (audio.current) {
      audio.current.currentTime = t;
      setTime(t);
    }
  }
  function selectNote(comment) {
    setActiveNoteId(comment.id);
    seek(comment.time);
  }
  const activeNote = version?.comments.find((c) => c.id === activeNoteId);

  async function togglePlay() {
    try {
      if (audio.current.paused) await audio.current.play();
      else audio.current.pause();
    } catch {
      setError(
        "Playback could not start. Reload this mix or try another audio export.",
      );
    }
  }
  function audioUrl(v, download = false) {
    if (guest) return guestSource?.url;
    return (
      "/api/audio/" +
      v.id +
      "?" +
      (shared ? "share=" + encodeURIComponent(shareToken) + "&" : "") +
      (download ? "download=1" : "")
    );
  }
  async function postNote(e) {
    e.preventDefault();
    const id = version.id,
      capturedTime = noteTime ?? time,
      body = note;
    setPosting(true);
    setError("");
    try {
      await api(
        shared
          ? "shared/" + shareToken + "/comments"
          : "versions/" + id + "/comments",
        "POST",
        { version_id: id, author, body, time: capturedTime },
      );
      if (
        noteScope.current.versionId === id &&
        noteScope.current.body === body
      ) {
        setNote("");
        setNoteTime(null);
      }
      await refresh();
      setToast("Note saved to " + version.label + ".");
    } catch (e) {
      setError(e.message);
    } finally {
      setPosting(false);
    }
  }
  const filtered = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = tracks.filter((t) => {
      const mix = t.versions.find((v) => v.id === t.current_version_id);
      if (filter === "shared" && !t.share_token) return false;
      if (filter === "review" && !reviewMix(t)) return false;
      const tags = t.tags.split(",").map((tag) => tag.trim().toLowerCase());
      if (tagFilter && !tags.includes(tagFilter.toLowerCase())) return false;
      const metadata = [
        t.title,
        ...tags,
        mix?.bpm,
        mix?.bpm && "BPM",
        mix?.musical_key,
      ]
        .join(" ")
        .toLowerCase();
      return words.every((word) => metadata.includes(word));
    });
    if (sort === "title")
      rows.sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { numeric: true }),
      );
    if (sort === "tempo") {
      const tempo = (t) =>
        t.versions.find((v) => v.id === t.current_version_id)?.bpm || Infinity;
      rows.sort(
        (a, b) => tempo(a) - tempo(b) || a.title.localeCompare(b.title),
      );
    }
    return rows;
  }, [tracks, filter, query, sort, tagFilter]);
  const counts = useMemo(
    () => ({
      all: tracks.length,
      shared: tracks.filter((t) => t.share_token).length,
      review: tracks.filter(reviewMix).length,
    }),
    [tracks],
  );
  const mixCount = tracks.reduce((n, t) => n + t.versions.length, 0);
  const visibleNotes = (version?.comments || []).filter(
    (c) => showResolved || !c.resolved,
  );

  const identity = {
    name: displayName,
    guest,
    canSignIn,
    onClearGuest: async () => {
      if (!guest || !window.confirm("Clear this guest workspace? All tracks, audio, revisions, notes, projects and visualizers saved in this browser will be deleted.")) return;
      try {
        await api("library", "DELETE");
        audio.current?.pause();
        leavingNotes.current = true;
        window.location.replace("/try");
      } catch (err) {
        setError(err.message);
      }
    },
    account: hosted ? account : null,
    onProfile: () => setModal("profile"),
    onShared: () => {
      setFilter("shared");
      setQuery("");
      setTagFilter("");
    },
    onNavigate: guardLeave,
    allowSignOut: () =>
      !note || window.confirm("Sign out and discard your unsent note?"),
    onSignedOut: () => {
      leavingNotes.current = true;
    },
  };
  return (
    <div className={"shell " + (shared ? "shared-shell" : "")}>
      {!shared && (
        <aside className="sidebar">
          <a className="brand" href="/">
            <span className="brand-mark">
              <i />
              <i />
              <i />
              <i />
            </span>
            afterbounce<span className="brand-dot">.</span>
          </a>
          <div className="workspace-label">COLLECTION</div>
          <nav aria-label="Library views">
            {Object.entries(collectionLabels).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={filter === key}
                title={label}
                className={"nav-item" + (filter === key ? " active" : "")}
                onClick={() => setFilter(key)}
              >
                <Icon
                  name={
                    key === "review"
                      ? "chat"
                      : key === "shared"
                        ? "link"
                        : "library"
                  }
                />
                {label}
                <span>{counts[key]}</span>
              </button>
            ))}
          </nav>
          <AccountMenu position="desktop" {...identity} />
        </aside>
      )}
      <main>
        <header className="topbar">
          {shared ? (
            <a className="brand" href="/">
              afterbounce<span className="brand-dot">.</span>
            </a>
          ) : (
            <div className="breadcrumb">
              Workspace <span>/</span>{" "}
              <strong>{collectionLabels[filter]}</strong>
            </div>
          )}
          <div className="topbar-right">
            {shared ? (
              <span>
                {hosted ? "Shared listening room" : "Local listening room"}
              </span>
            ) : (
              <AccountMenu position="mobile" {...identity} />
            )}
          </div>
        </header>
        <div className="page-heading">
          <div>
            <h1>{shared ? "Listening room" : "Track library"}</h1>
            {!shared && !loading && (
              <p>
                {tracks.length} {tracks.length === 1 ? "track" : "tracks"} ·{" "}
                {mixCount} {mixCount === 1 ? "mix" : "mixes"}
              </p>
            )}
          </div>
          {!shared && (
            <button
              className="button primary"
              onClick={() => setModal("upload")}
            >
              <Icon name="plus" />
              Add track
            </button>
          )}
        </div>
        {(error || syncError) && (
          <div role="alert" className="alert">
            {error || syncError}
            <button
              aria-label="Dismiss error"
              className="icon-button"
              onClick={() => {
                setError("");
                setSyncError("");
              }}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
        {loading ? (
          <div className="skeleton" aria-label="Loading library">
            <div />
            <div />
            <div />
          </div>
        ) : !track ? (
          <div className="empty">
            <Icon name="library" size={42} />
            <h2>
              {shared ? "Listening link unavailable" : "Add your first track"}
            </h2>
            <p>
              {shared
                ? "Ask the producer for a current listening link."
                : "Upload an audio file to start its mix history."}
            </p>
            {!shared && (
              <button
                className="button primary"
                onClick={() => setModal("upload")}
              >
                Add your first track
              </button>
            )}
          </div>
        ) : (
          <div className="workspace-grid">
            {!shared && (
              <section className="track-panel" aria-label="Track library">
                <div className="search">
                  <Icon name="search" size={18} />
                  <input
                    aria-label="Search library"
                    placeholder="Search tracks, tags, BPM…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button
                      className="icon-button"
                      aria-label="Clear search"
                      onClick={() => setQuery("")}
                    >
                      <Icon name="close" size={15} />
                    </button>
                  )}
                </div>
                <div className="browse-controls">
                  <label className="mobile-collection">
                    <span>View</span>
                    <select
                      aria-label="Library view"
                      value={filter}
                      onChange={(event) => setFilter(event.target.value)}
                    >
                      {Object.entries(collectionLabels).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Sort</span>
                    <select
                      aria-label="Sort tracks"
                      value={sort}
                      onChange={(event) => setSort(event.target.value)}
                    >
                      <option value="recent">Newest first</option>
                      <option value="title">Title A–Z</option>
                      <option value="tempo">Tempo ↑</option>
                    </select>
                  </label>
                </div>
                <div className="list-label">
                  <span role="status">
                    {filtered.length}{" "}
                    {filtered.length === 1 ? "TRACK" : "TRACKS"}
                  </span>
                  {tagFilter && (
                    <button
                      className="clear-tag"
                      onClick={() => setTagFilter("")}
                      aria-label={"Remove tag filter " + tagFilter}
                    >
                      #{tagFilter} ×
                    </button>
                  )}
                </div>
                <div className="track-list">
                  {filtered.map((t) => {
                    const v = t.versions.find(
                      (v) => v.id === t.current_version_id,
                    );
                    return (
                      <button
                        className={
                          "track-row " + (t.id === track.id ? "selected" : "")
                        }
                        key={t.id}
                        aria-pressed={t.id === track.id}
                        onClick={() =>
                          choose(
                            t,
                            filter === "review" ? reviewMix(t)?.id : undefined,
                          )
                        }
                      >
                        <Cover track={t} small />
                        <div className="track-row-text">
                          <strong>{t.title}</strong>
                          <span>
                            {v.bpm ? v.bpm + " BPM" : "Tempo unset"}
                            <b>·</b>
                            {formatTime(v.duration)}
                            <b>·</b>
                            {t.versions.length} mix
                            {t.versions.length > 1 ? "es" : ""}
                          </span>
                        </div>
                        {t.share_token ? (
                          <Icon name="link" size={15} />
                        ) : (
                          <span className="row-dot" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {!filtered.length && (
                  <p className="no-results">
                    {filter === "review" && !query && !tagFilter
                      ? "No outstanding notes."
                      : "No matching tracks."}
                    <button
                      onClick={() => {
                        setQuery("");
                        setTagFilter("");
                        setFilter("all");
                      }}
                    >
                      Show all tracks
                    </button>
                  </p>
                )}
              </section>
            )}
            <section className="detail" aria-label="Selected track">
              <div className="track-intro">
                <Cover track={track} />
                <div className="track-title">
                  <div className="eyebrow">{version?.label}</div>
                  <h2>{track.title}</h2>
                  <div className="metadata">
                    {version?.bpm && <span>{version.bpm} BPM</span>}
                    {version?.musical_key && <span>{version.musical_key}</span>}
                    <span>{formatTime(version?.duration)}</span>
                  </div>
                  <div className="tags">
                    {track.tags
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .map((t) =>
                        shared ? (
                          <span key={t}>{t}</span>
                        ) : (
                          <button
                            key={t}
                            aria-label={"Filter library by tag " + t}
                            aria-pressed={tagFilter === t}
                            onClick={() => {
                              setTagFilter(tagFilter === t ? "" : t);
                              document
                                .querySelector(".track-panel input")
                                ?.focus();
                            }}
                          >
                            #{t}
                          </button>
                        ),
                      )}
                  </div>
                </div>
                {!shared && (
                  <button
                    className="icon-button edit-button"
                    title="Edit track details"
                    aria-label="Edit track details"
                    onClick={() => setModal("edit")}
                  >
                    <Icon name="edit" size={18} />
                  </button>
                )}
              </div>
              <div className="track-actions">
                {!shared ? (
                  <>
                    <button
                      className="button primary share-button"
                      onClick={() =>
                        guest ? setModal("guest-share") : action(async () => {
                          if (!track.share_token)
                            await api("tracks/" + track.id + "/share", "POST", {
                              enabled: true,
                            });
                          setModal("share");
                        })
                      }
                    >
                      <Icon name="link" size={17} />
                      Share track
                    </button>
                    <button
                      className="button secondary"
                      onClick={() => setModal("revision")}
                    >
                      <Icon name="upload" size={17} />
                      Upload revision
                    </button>
                    <a
                      className="button secondary"
                      href={
                        studioPath +
                        version.id +
                        "?start=" +
                        time.toFixed(2)
                      }
                      onClick={guardLeave}
                    >
                      Make visualizer
                    </a>
                  </>
                ) : (
                  <span className="review-hint">
                    {hosted
                      ? "Listen and leave a timestamped note"
                      : "Local link · opens on this Mac"}
                  </span>
                )}
                {(!shared || track.downloads) && (
                  <a
                    className="button quiet download-button"
                    href={audioUrl(version, true)}
                    download={guest ? version.filename : undefined}
                  >
                    <Icon name="download" size={17} />
                    Download {version.label}
                  </a>
                )}
              </div>
              {version && (
                <>
                  <div className="player">
                    <div className="player-header">
                      <span>
                        <span className="status-dot" />
                        {version.label}
                      </span>
                      <span>
                        {version.id === track.current_version_id
                          ? "CURRENT MIX"
                          : "EARLIER MIX"}
                      </span>
                    </div>
                    <audio
                      key={version.id}
                      ref={audio}
                      crossOrigin="anonymous"
                      src={audioUrl(version)}
                      preload="metadata"
                      onLoadedMetadata={restoreComparison}
                      onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
                      onPlay={() => setPlaying(true)}
                      onPause={() => setPlaying(false)}
                      onEnded={() => setPlaying(false)}
                      onError={() =>
                        setError(
                          "This mix could not load. Please reload or select another mix.",
                        )
                      }
                    />
                    <div className="waveform">
                      <svg
                        viewBox="0 0 800 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        {version.peaks.map((p, i) => (
                          <rect
                            key={i}
                            x={i * 5}
                            y={50 - Math.max(3, p * 44)}
                            width="3"
                            height={Math.max(6, p * 88)}
                            rx="1.5"
                            fill={
                              i / 160 <= time / version.duration
                                ? "#b2d8c6"
                                : "#4a5a52"
                            }
                          />
                        ))}
                      </svg>
                      <input
                        type="range"
                        min="0"
                        max={version.duration}
                        step=".1"
                        value={Math.min(time, version.duration)}
                        aria-label="Playback position"
                        onChange={(e) => seek(Number(e.target.value))}
                      />
                      <div className="wave-markers">
                        {version.comments.map((c) => (
                          <button
                            title={c.author + ": " + c.body}
                            aria-label={
                              "Hear " +
                              c.author +
                              "’s note at " +
                              formatTime(c.time)
                            }
                            aria-pressed={activeNoteId === c.id}
                            key={c.id}
                            style={{
                              left:
                                Math.min(
                                  98,
                                  (c.time / version.duration) * 100,
                                ) + "%",
                            }}
                            onClick={() => selectNote(c)}
                          >
                            <span />
                          </button>
                        ))}
                      </div>
                    </div>
                    {activeNote && (
                      <div className="cue-readout" aria-label="Selected note">
                        <time>{formatTime(activeNote.time)}</time>
                        <p>
                          <strong>{activeNote.author}</strong> {activeNote.body}
                        </p>
                        <button
                          aria-label="Close selected note"
                          onClick={() => setActiveNoteId(null)}
                        >
                          <Icon name="close" size={15} />
                        </button>
                      </div>
                    )}
                    <div className="transport">
                      <button
                        className="play-button"
                        aria-label={playing ? "Pause" : "Play"}
                        onClick={togglePlay}
                      >
                        <Icon name={playing ? "pause" : "play"} size={20} />
                      </button>
                      <span className="time">
                        {formatTime(time)}{" "}
                        <span>/ {formatTime(version.duration)}</span>
                      </span>
                      <button
                        className="button note-at-time"
                        onClick={() => {
                          setNoteTime(time);
                          document.getElementById("note-body")?.focus();
                        }}
                      >
                        <Icon name="chat" size={16} />
                        Note at {formatTime(time)}
                      </button>
                      <label className="volume">
                        <Icon name="volume" size={16} />
                        <input
                          aria-label="Volume"
                          type="range"
                          min="0"
                          max="1"
                          step=".05"
                          value={volume}
                          onChange={(e) => setVolume(Number(e.target.value))}
                        />
                      </label>
                    </div>
                  </div>
                  {compareTarget && (
                    <div className="mix-compare">
                      <span>Compare at {formatTime(time)}</span>
                      <button
                        className="button secondary"
                        onClick={compareMix}
                        aria-label={
                          "Compare with " +
                          compareTarget.label +
                          " at the current position"
                        }
                      >
                        ⇄ {compareTarget.label}
                      </button>
                    </div>
                  )}
                  {version.id !== track.current_version_id && (
                    <div className="version-banner">
                      You’re listening to an earlier mix. Its notes stay here.
                      <button
                        onClick={() => choose(track, track.current_version_id)}
                      >
                        Open current mix
                      </button>
                    </div>
                  )}
                  <div className="version-strip">
                    <span className="section-label">MIX HISTORY</span>
                    <div>
                      {track.versions.map((v) => (
                        <button
                          className={
                            "version-tab " +
                            (version.id === v.id ? "active" : "")
                          }
                          key={v.id}
                          onClick={() => choose(track, v.id)}
                        >
                          {v.label}
                          {v.id === track.current_version_id && (
                            <span className="current-dot" />
                          )}
                          <small>
                            {v.comments.length} note
                            {v.comments.length !== 1 ? "s" : ""}
                          </small>
                        </button>
                      ))}
                    </div>
                  </div>
                  {!shared && (
                    <section
                      className="saved-visualizers"
                      aria-label="Saved visualizers"
                    >
                      <header>
                        <h3>Visualizers</h3>
                        <a
                          onClick={guardLeave}
                          href={
                            studioPath +
                            version.id +
                            "?start=" +
                            time.toFixed(2)
                          }
                        >
                          Create from this mix
                        </a>
                      </header>
                      {track.versions.some((v) => v.visualizers?.length) ? (
                        track.versions.flatMap((v) =>
                          (v.visualizers || []).map((recipe) => (
                            <a
                              key={recipe.id}
                              className="saved-visualizer"
                              onClick={guardLeave}
                              href={
                                studioPath + v.id + "?recipe=" + recipe.id
                              }
                            >
                              <span>{recipe.settings.aspect}</span>
                              <div>
                                <strong>{recipe.name}</strong>
                                <small>
                                  {v.label}
                                  {v.id !== track.current_version_id
                                    ? " · Earlier mix"
                                    : ""}{" "}
                                  · {preciseTime(recipe.start)}–
                                  {preciseTime(recipe.end)} ·{" "}
                                  {recipe.settings.style === "bars"
                                    ? "Signal"
                                    : recipe.settings.style}
                                </small>
                              </div>
                              <span>Open →</span>
                            </a>
                          )),
                        )
                      ) : (
                        <p className="visualizer-empty">
                          Choose a hook and give it a visual. Saved settings
                          stay with the mix you used.
                        </p>
                      )}
                    </section>
                  )}
                  <section className="notes">
                    <div className="notes-heading">
                      <h3>
                        Conversation <span>{version.comments.length}</span>
                      </h3>
                      <label className="show-resolved">
                        <input
                          type="checkbox"
                          checked={showResolved}
                          onChange={(e) => setShowResolved(e.target.checked)}
                        />
                        Show resolved
                      </label>
                    </div>
                    <p className="notes-caption">
                      Notes on <strong>{version.label}</strong> · click a
                      timestamp to hear the moment.
                    </p>
                    {visibleNotes.length ? (
                      <div className="comment-list">
                        {visibleNotes.map((c) => (
                          <article
                            key={c.id}
                            className={
                              "comment " + (c.resolved ? "resolved" : "")
                            }
                          >
                            <div className="avatar comment-avatar">
                              {c.author.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="comment-content">
                              <div className="comment-meta">
                                <strong>{c.author}</strong>
                                <button
                                  className="timestamp"
                                  onClick={() => selectNote(c)}
                                >
                                  {formatTime(c.time)}
                                </button>
                                <span>{date(c.created_at)}</span>
                              </div>
                              <p>{c.body}</p>
                              {!!c.resolved && (
                                <small className="resolved-label">
                                  Resolved
                                </small>
                              )}
                            </div>
                            {!shared && (
                              <button
                                className={
                                  "icon-button resolve " +
                                  (c.resolved ? "is-resolved" : "")
                                }
                                aria-label={
                                  c.resolved ? "Reopen note" : "Resolve note"
                                }
                                title={
                                  c.resolved ? "Reopen note" : "Resolve note"
                                }
                                disabled={busy}
                                onClick={() =>
                                  action(() =>
                                    api("comments/" + c.id, "PATCH", {
                                      resolved: !c.resolved,
                                    }),
                                  )
                                }
                              >
                                <Icon name="check" size={17} />
                              </button>
                            )}
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="empty-notes">
                        <Icon name="chat" size={23} />
                        <div>
                          <strong>
                            {version.comments.length
                              ? "No open notes"
                              : "No notes on this mix"}
                          </strong>
                          <p>
                            {version.comments.length
                              ? "The notes on this mix are resolved."
                              : "Use Note at while listening to attach feedback to a time."}
                          </p>
                        </div>
                      </div>
                    )}
                    <form className="composer" onSubmit={postNote}>
                      <div className="composer-top">
                        <label>
                          <span>Your name</span>
                          <input
                            required
                            maxLength={60}
                            aria-label="Your name"
                            placeholder="Name"
                            value={author}
                            onChange={(e) => setAuthor(e.target.value)}
                          />
                        </label>
                        <button
                          type="button"
                          className="timestamp"
                          title="Use current playback time"
                          onClick={() => setNoteTime(time)}
                        >
                          <Icon name="clock" size={14} />
                          {formatTime(noteTime ?? time)}
                        </button>
                        <span className="composer-mix">{version.label}</span>
                      </div>
                      <textarea
                        id="note-body"
                        aria-label="Comment"
                        required
                        maxLength={2000}
                        placeholder="What’s working? What needs another take?"
                        value={note}
                        onFocus={() => {
                          if (noteTime === null) setNoteTime(time);
                        }}
                        onChange={(e) => setNote(e.target.value)}
                      />
                      <div className="composer-bottom">
                        <span>Saved with this exact mix.</span>
                        <button
                          className="button primary"
                          disabled={posting || !note.trim() || !author.trim()}
                        >
                          {posting ? "Saving…" : "Post note"}
                        </button>
                      </div>
                    </form>
                  </section>
                </>
              )}
            </section>
          </div>
        )}
        <footer>
          <span>Made for MIS325.</span>
          <span>Afterbounce</span>
        </footer>
      </main>
      {guestSource?.error && <p className="form-error" role="alert">{guestSource.error}</p>}
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" size={17} />
          {toast}
        </div>
      )}
      {!hosted && !guest && !shared && modal === "profile" && (
        <LocalProfile
          name={localProfile.name}
          onSave={localProfile.saveName}
          onClose={() => setModal(null)}
        />
      )}
      {(modal === "upload" || modal === "demo" || modal === "revision") && (
        <Modal
          title={modal === "revision" ? "Add a new mix" : "Add a track"}
          onClose={() => {
            if (!busy) setModal(null);
          }}
        >
          <UploadForm
            track={modal === "revision" ? track : null}
            startWithDemo={modal === "demo"}
            busy={busy}
            onSave={async (form) => {
              if (
                note &&
                !window.confirm(
                  "Uploading this audio will switch mixes and discard your unsent note. Continue?",
                )
              )
                return;
              setBusy(true);
              try {
                const saved = hosted
                  ? await uploadHostedAudio(form)
                  : await api("upload", "POST", form);
                // A library read started before this save can still be in flight.
                ++loadSequence.current;
                setTracks((current) =>
                  current.some((item) => item.id === saved.id)
                    ? current.map((item) =>
                        item.id === saved.id ? saved : item,
                      )
                    : [saved, ...current],
                );
                setLoading(false);
                setSelected(saved.id);
                setVersionId(saved.current_version_id);
                setModal(null);
                setToast(
                  modal === "revision"
                    ? "New mix saved. Earlier mixes and notes are intact."
                    : "Track added to your library.",
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        </Modal>
      )}
      {modal === "edit" && (
        <Modal title="Track details" onClose={() => setModal(null)}>
          <EditForm
            track={track}
            version={version}
            onSave={async (values) => {
              await api("tracks/" + track.id, "PATCH", values);
              await api("versions/" + version.id, "PATCH", values);
              await refresh();
              setModal(null);
              setToast("Track details saved.");
            }}
          />
        </Modal>
      )}
      {modal === "guest-share" && track && (
        <Modal title="Share a listening link" onClose={() => setModal(null)}>
          <p className="modal-description">
            This mix is saved in this browser. To give someone a listening link,
            add its audio to your account library, then choose Share track there.
          </p>
          {canSignIn ? (
            <div className="track-actions">
              <a className="button primary" href="/login?mode=register" onClick={guardLeave}>Create an account</a>
              <a className="button quiet" href="/login" onClick={guardLeave}>Sign in</a>
            </div>
          ) : (
            <p className="field-help">Accounts are available on the hosted site.</p>
          )}
        </Modal>
      )}
      {modal === "share" && track && (
        <Modal title="Share track" onClose={() => setModal(null)}>
          <p className="modal-description">
            The link opens your latest mix. Earlier versions and their notes
            stay available.
          </p>
          <div className="local-callout">
            <strong>
              {hosted ? "Anyone with this link" : "Local listening link"}
            </strong>
            <p>
              {hosted
                ? "Listeners can play these mixes and leave notes. Disable the link here to close the room."
                : "This listening room opens on this Mac."}
            </p>
          </div>
          <label className="field">
            Listening link
            <input
              readOnly
              value={
                typeof window !== "undefined"
                  ? window.location.origin + "/share/" + track.share_token
                  : ""
              }
            />
          </label>
          <div className="modal-actions">
            <button
              className="button primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    window.location.origin + "/share/" + track.share_token,
                  );
                  setToast("Listening link copied.");
                } catch {
                  setToast("Select and copy the link above.");
                }
              }}
            >
              Copy link
            </button>
            <a
              className="button secondary"
              href={"/share/" + track.share_token}
              target="_blank"
              rel="noreferrer"
            >
              Open listening room
            </a>
          </div>
          <label className="download-setting">
            <input
              type="checkbox"
              checked={track.downloads}
              onChange={(e) =>
                action(() =>
                  api("tracks/" + track.id, "PATCH", {
                    downloads: e.target.checked,
                  }),
                )
              }
            />
            <div>
              Allow file downloads
              <small>Listeners can download the mix they’re hearing.</small>
            </div>
          </label>
          <button
            className="text-button danger"
            disabled={busy}
            onClick={() =>
              action(async () => {
                await api("tracks/" + track.id + "/share", "POST", {
                  enabled: false,
                });
                setModal(null);
                setToast("Listening link disabled.");
              })
            }
          >
            Disable this listening link
          </button>
        </Modal>
      )}
    </div>
  );
}

function UploadForm({ track, onSave, busy, startWithDemo = false }) {
  const [filename, setFilename] = useState(""),
    [demoFile, setDemoFile] = useState(null),
    [preparingDemo, setPreparingDemo] = useState(false),
    [error, setError] = useState("");
  const editedFields = useRef(new Set());
  const demoRequest = useRef(null);
  const formRef = useRef(null);
  const isRevision = Boolean(track);

  // Only replace generated suggestions. Any field the producer has edited belongs to them.
  const suggestFields = useCallback((form, suggestions) => {
    for (const [name, value] of Object.entries(suggestions)) {
      const field = form.elements.namedItem(name);
      if (field && !editedFields.current.has(name)) field.value = value;
    }
  }, []);
  const chooseDemo = useCallback(
    async (form) => {
      const request = new AbortController();
      demoRequest.current = request;
      setPreparingDemo(true);
      setError("");
      try {
        const response = await fetch(
          isRevision ? "/demo/audio/revision" : "/demo/audio/original",
          { signal: request.signal },
        );
        if (!response.ok)
          throw new Error(
            "The demo beat could not load. Try again or choose an audio file.",
          );
        const bytes = await response.blob();
        if (request.signal.aborted) return;
        const name = isRevision ? "Relay-revision.wav" : "Relay-demo.wav";
        const file = new File([bytes], name, { type: "audio/wav" });
        form.elements.namedItem("file").value = "";
        setDemoFile(file);
        setFilename(name);
        suggestFields(form, {
          title: "Relay",
          label: isRevision ? "Bass lift" : "First mix",
          bpm: "108",
          musical_key: "F minor",
        });
      } catch (err) {
        if (!request.signal.aborted) setError(err.message);
      } finally {
        if (!request.signal.aborted) setPreparingDemo(false);
      }
    },
    [isRevision, suggestFields],
  );

  useEffect(() => {
    if (startWithDemo) chooseDemo(formRef.current);
    return () => demoRequest.current?.abort();
  }, [startWithDemo, chooseDemo]);

  return (
    <form
      ref={formRef}
      onInput={(event) => editedFields.current.add(event.target.name)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || preparingDemo) return;
        setError("");
        try {
          const form = new FormData(e.currentTarget);
          if (demoFile) form.set("file", demoFile);
          await onSave(form);
        } catch (err) {
          setError(err.message);
        }
      }}
    >
      <p className="modal-description">
        {track
          ? "Add a revision to " +
            track.title +
            ". The listening link stays the same, and earlier notes keep their original mix."
          : "A track is the home for your audio, revisions, and feedback."}
      </p>
      {track && <input type="hidden" name="trackId" value={track.id} />}
      <label className="upload-zone">
        <Icon name="upload" size={26} />
        <strong>{filename || "Choose your audio file"}</strong>
        <span>MP3, WAV, M4A, FLAC, OGG · up to 50 MB / 10 minutes</span>
        <input
          required={!demoFile}
          disabled={busy}
          type="file"
          name="file"
          aria-label="Audio file"
          accept=".mp3,.wav,.m4a,.flac,.ogg"
          onChange={(e) => {
            const f = e.target.files[0];
            if (!f) return;
            demoRequest.current?.abort();
            setPreparingDemo(false);
            setDemoFile(null);
            setFilename(f.name);
            suggestFields(e.currentTarget.form, {
              title: f.name.replace(/\.[^.]+$/, ""),
              label: "",
              bpm: "",
              musical_key: "",
            });
          }}
        />
      </label>
      <div className="demo-choice">
        <button
          type="button"
          className="text-button"
          onClick={(event) => chooseDemo(event.currentTarget.form)}
          disabled={busy || preparingDemo}
        >
          {preparingDemo
            ? "Loading demo…"
            : track
              ? "Use demo revision"
              : "Use demo beat"}
        </button>
        <span>Synthetic audio · Relay</span>
      </div>
      {!track && (
        <label className="field">
          Track title
          <input name="title" required maxLength={200} autoComplete="off" />
        </label>
      )}
      <label className="field">
        Mix name
        <input
          name="label"
          maxLength={100}
          placeholder={track ? "Mix " + (track.versions.length + 1) : "Mix 1"}
        />
      </label>
      <div className="form-row">
        <label className="field">
          BPM
          <input
            type="number"
            name="bpm"
            min="20"
            max="300"
            step=".1"
            placeholder="Optional"
          />
        </label>
        <label className="field">
          Key
          <input name="musical_key" maxLength={16} placeholder="e.g. F minor" />
        </label>
      </div>
      {!track && (
        <label className="field">
          Tags
          <input
            name="tags"
            placeholder="synth, late night, mellow"
            maxLength={300}
          />
        </label>
      )}
      <p className="field-help">Tempo and key are optional.</p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button primary full" disabled={busy || preparingDemo}>
        {busy
          ? "Preparing audio and saving…"
          : track
            ? "Save new mix"
            : "Add to library"}
      </button>
    </form>
  );
}
function EditForm({ track, version, onSave }) {
  const [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        setSaving(true);
        try {
          await onSave(data);
        } catch (err) {
          setError(err.message);
        } finally {
          setSaving(false);
        }
      }}
    >
      <label className="field">
        Track title
        <input
          name="title"
          required
          defaultValue={track.title}
          maxLength={200}
        />
      </label>
      <label className="field">
        Tags
        <input name="tags" defaultValue={track.tags} maxLength={300} />
      </label>
      <p className="modal-description">Musical details for {version.label}</p>
      <div className="form-row">
        <label className="field">
          BPM
          <input
            name="bpm"
            type="number"
            min="20"
            max="300"
            step=".1"
            defaultValue={version.bpm || ""}
          />
        </label>
        <label className="field">
          Key
          <input
            name="musical_key"
            maxLength={16}
            defaultValue={version.musical_key}
          />
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button disabled={saving} className="button primary full">
        {saving ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}
