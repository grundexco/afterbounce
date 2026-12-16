"use client";

import useDiscussion from "../use-discussion";
import dynamic from "next/dynamic";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  sampleProjectId,
  sampleTrackId,
  entrance,
} from "../../lib/sample-review.mjs";
import { sketches } from "../../lib/demo-catalog.mjs";
import { story } from "../../lib/session-story.mjs";
import { PrivateNotes, musicalDetails, recorded } from "./track-information";
import { nextProjectName } from "../../lib/project-titles.mjs";
import { validateImport } from "../../lib/audio-scan";
import { useDeck } from "../use-deck";
import AccountMenu from "../account-menu";
import { useWorkspacePhoto } from "../account/use-workspace-photo";
import { useAudioDrop } from "../library/project-browser";
import { prepareProfileImage } from "../../lib/profile-image-client.mjs";
import { temporaryLibrary } from "./sandbox";
import {
  clock,
  groupProjects,
  libraryRequest,
  wholeNote,
  stamp,
} from "./store";
import { Artwork, Glyph, Transport } from "./controls";
import Comments from "./comments";
import Actions from "./actions";
import TrackOptions from "./track-options";
import { CreateRoom } from "./rooms";
import { takeOf } from "../../lib/studio-index.mjs";
import { QuickPreview } from "./brand";
const ClipMaker = dynamic(() => import("./clip-maker"), {
  loading: () => <p role="status">Opening visualizer…</p>,
});
import { useExports, videoStatus, TrackVideos } from "./use-exports";
import "./room.css";
import "./albums.css";
import Organizer, { useDevice } from "./organizer";
import { normalize } from "../../lib/studio-index.mjs";
import "./studio.css";
const MixComparison = dynamic(() => import("../mix-comparison"), {
  loading: () => <p role="status">Preparing comparison…</p>,
});
import { Dialog } from "./controls";
import {
  Activity,
  RangeTools,
  Timeline,
  useListening,
  Preferences,
} from "./listening";

const latest = (t) =>
  t?.versions.find(
    (v) => v.id === (t.approved_version_id || t.current_version_id),
  ) || t?.versions[0];
const message = "Leave this comment without posting it?";
function coverKey(owner, id) {
  return "afterbounce.cover." + owner + "." + id;
}
export default function ProjectRoom({
  account = null,
  artistName = "",
  demo = false,
  initial = {},
}) {
  const guest = !account;
  const [sandbox] = useState(() => (guest ? temporaryLibrary(demo) : null));
  const api = guest ? sandbox.request : libraryRequest;
  const jobs = useExports();
  const [picks, selectPicks] = useState([]);
  const [kit, saveKit, kitWarning] = useDevice(
    account?.id && "afterbounce.kit." + account.id,
    {},
  );
  const [fresh, setFresh] = useState("");
  const [loop, setLoop] = useState(null),
    [zoom, setZoom] = useState(1),
    [prefs, settings] = useState("");
  const [tasks, saveTasks] = useDevice(
    account?.id && "afterbounce.tasks." + account.id,
    [],
  );
  const [savedQueue, saveQueue, queueError] = useDevice(
    account?.id && "afterbounce.queue." + account.id,
    [],
  );
  function toggle(n) {
    saveTasks(
      tasks.includes(n.id)
        ? tasks.filter((id) => id !== n.id)
        : [...tasks, n.id],
    );
  }
  const [items, update, deviceWarning] = useDevice(
    account?.id && "afterbounce.organization." + account.id,
    {},
  );
  function visit(t, group, version = latest(t), comment) {
    if (!group || !version) return;
    if (version.id !== mix?.id) {
      if (!canLeave()) return;
      dirty.current = false;
    }
    if (t.id === sampleTrackId) entrancePending.current = false;
    close();
    setQuery("");
    setProjectId(group.id);
    setDetails(true);
    choose(version, t, comment?.time, comment ? false : undefined);
    if (comment) {
      deck.pause();
      setSelected(comment.id);
      requestAnimationFrame(() =>
        discussion.current?.scrollIntoView({ block: "center" }),
      );
    }
    window.scrollTo(0, 0);
  }
  const [data, setData] = useState(null);
  const [folders, tracks] = data || [[], []];
  const openSong = demo && !!(initial.clip || initial.feedback);
  const [projectId, setProjectId] = useState(openSong ? sampleProjectId : "");
  const [current, setCurrent] = useState(
    openSong ? { track: sampleTrackId, mix: initial.mix || story[0].id } : null,
  );
  const [modal, setModal] = useState(initial.create ? "new" : ""),
    [clip, setClip] = useState(!!initial.clip);
  const [target, setTarget] = useState(null);
  const [details, setDetails] = useState(openSong);
  const privateNotes = useRef(new Map()),
    entrancePending = useRef(demo && !openSong),
    creating = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(""),
    [producer, setProducer] = useState(false);
  const [queue, setQueue] = useState([]),
    [repeat, setRepeat] = useState(false),
    [shuffle, setShuffle] = useState(false);
  const [covers, setCovers] = useState({}),
    [query, setQuery] = useState("");
  const [listenerName, setListenerName] = useState("Guest");
  const sequence = useRef(0),
    dirty = useRef(false),
    pic = useRef(null),
    discussion = useRef(null);
  const refresh = useCallback(async () => {
    const ticket = ++sequence.current;
    const [projects, library] = await Promise.all([
      api("projects"),
      api("library"),
    ]);
    if (ticket === sequence.current) {
      setData([projects, library]);
      if (!guest) {
        const existing = {};
        try {
          for (const project of projects) {
            const art = localStorage.getItem(coverKey(account.id, project.id));
            if (art?.startsWith("data:image/jpeg;base64,"))
              existing[project.id] = art;
          }
        } catch {}
        setCovers(existing);
      }
    }
  }, [api, guest, account?.id]);
  useEffect(() => {
    const load = () => refresh().catch((e) => setError(e.message));
    load();
    const resetFromCache = (e) => {
      if (e.persisted) window.location.reload();
    };
    if (guest) window.addEventListener("pageshow", resetFromCache);
    else window.addEventListener("focus", load);
    return () => {
      sequence.current++;
      window.removeEventListener("focus", load);
      window.removeEventListener("pageshow", resetFromCache);
      sandbox?.release();
    };
  }, [refresh, guest, sandbox]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    const warn = (e) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const groups = useMemo(
    () => groupProjects(tracks, folders),
    [tracks, folders],
  );
  const project = groups.find((p) => p.id === projectId);
  const real = project && project.id !== "unfiled";
  const members = (project?.track_ids || [])
    .map((id) => tracks.find((t) => t.id === id))
    .filter(Boolean);
  const track = tracks.find((t) => t.id === current?.track);
  // Filing the first track changes membership after the request finishes.
  // Select from the refreshed project so the previous folder cannot take focus.
  const first = members[0];
  const firstVersion = latest(first);
  useEffect(() => {
    if (!current && first && firstVersion)
      setCurrent({
        track: first.id,
        mix: firstVersion.id,
      });
  }, [current, first, firstVersion]);
  const mix = track?.versions.find((m) => m.id === current.mix);
  // Refresh only this conversation while it is visible. Loading the entire
  // library every few seconds would also pull every waveform and saved edit.
  const watching = !guest && details && !clip && projectId ? mix?.id : null;
  const pollNow = useRef(null);
  const changed = useDiscussion(watching, () => pollNow.current?.());
  useEffect(() => {
    if (!watching) return;
    let lastComments = "",
      stopped = false,
      timer,
      pending = false;
    async function poll() {
      if (stopped || pending || document.hidden) return;
      pending = true;
      const before = sequence.current;
      try {
        const comments = await api("versions/" + watching + "/comments");
        if (!stopped && before === sequence.current) {
          const snapshot = JSON.stringify(comments);
          if (snapshot === lastComments) return;
          lastComments = snapshot;
          setData(([folders, library]) => [
            folders,
            library.map((item) =>
              item.id !== track.id
                ? item
                : {
                    ...item,
                    versions: item.versions.map((v) =>
                      v.id === watching ? { ...v, comments } : v,
                    ),
                  },
            ),
          ]);
        }
      } catch {
        // Leave the last good conversation and any unsent draft in place.
      } finally {
        pending = false;
        if (!stopped && !document.hidden) timer = setTimeout(poll, 5000);
      }
    }
    function onVisibility() {
      clearTimeout(timer);
      if (!document.hidden) poll();
    }
    pollNow.current = onVisibility;
    poll();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      pollNow.current = null;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [api, watching, track?.id]);
  const sample =
    demo &&
    (track?.id === sampleTrackId ||
      track?.versions.some((v) => v.sketch != null));
  const step = demo
    ? (sketches[mix?.sketch]?.takes[mix?.take] ??
      story.find((m) => m.id === mix?.id))
    : null;
  const artist = sample
    ? "Michelangelo"
    : artistName || account?.displayName || "Guest";
  const photo = useWorkspacePhoto(account?.id || null);
  const source = mix ? (guest ? mix.url : "/api/audio/" + mix.id + "?") : "";
  const deck = useDeck(
    source,
    mix?.trim || 1,
    initial.at ?? (demo && !openSong ? entrance : 0),
    () => {
      if (loop?.id === mix?.id && loop?.enabled) {
        deck.seek(loop.start);
        deck.play();
      } else skip(1, true);
    },
  );
  useListening({ mix, track, deck, modal, clip, skip, loop, open: setModal });
  const previousEvents = useRef(null);
  useEffect(() => {
    if (!data) return;
    const events = new Map();
    for (const t of tracks)
      for (const v of t.versions) {
        events.set(v.id, "New version · " + t.title);
        for (const c of v.comments) {
          events.set(
            c.id,
            (c.resolved ? "Resolved" : "Comment") + " · " + t.title,
          );
          for (const r of c.replies || [])
            events.set(r.id, "Reply · " + t.title);
        }
      }
    if (previousEvents.current && !guest && modal !== "activity") {
      const changes = [...events].filter(
        ([id, label]) => previousEvents.current.get(id) !== label,
      );
      if (changes.length) setNotice(changes.at(-1)[1] + " · See Activity");
    }
    previousEvents.current = events;
  }, [data, modal, guest]);
  useEffect(() => {
    if (guest || modal !== "activity") return;
    refresh().catch(() => {});
    const timer = setInterval(() => {
      if (!document.hidden) refresh().catch(() => {});
    }, 15000);
    return () => clearInterval(timer);
  }, [modal, guest, refresh]);
  const drop = useAudioDrop((list) => {
    if (!modal && !clip) startFiles(list);
  });
  const canLeave = () => !dirty.current || window.confirm(message);
  async function startFiles(list = []) {
    if (!canLeave() || creating.current) return;
    if (list.length && !real) {
      if (
        !list.some((f) => {
          try {
            validateImport(f);
            return true;
          } catch {
            return false;
          }
        })
      ) {
        setError("Drop a WAV, MP3, FLAC, M4A or OGG file up to 50 MB.");
        return;
      }
      creating.current = true;
      setUploading(true);
      try {
        const saved = await api("projects", "POST", {
          name: nextProjectName(folders),
        });
        await refresh();
        go(saved.id);
        setFiles(list);
        setModal("upload");
      } catch (err) {
        setError(err.message);
      } finally {
        creating.current = false;
        setUploading(false);
      }
      return;
    }
    setFiles(list);
    setModal(real ? "upload" : "new");
  }
  function edit(mode, song, take) {
    setTarget({ track: song.id, mix: take.id });
    setModal(mode);
  }
  const actionTrack = target
    ? tracks.find((t) => t.id === target.track)
    : track;
  const actionMix = target
    ? actionTrack?.versions.find((v) => v.id === target.mix)
    : mix;
  function options(song) {
    const version = song.id === track?.id ? mix : latest(song);
    return (
      version && (
        <TrackOptions
          track={song}
          {...{ version, real, guest, edit, enqueue }}
        />
      )
    );
  }
  function close() {
    setTarget(null);
    setModal("");
    setFiles([]);
  }
  function go(id) {
    if (!canLeave()) return;
    dirty.current = false;
    setProjectId(id);
    setDetails(false);
    setError("");
    setSelected("");
    setQuery("");
    if (id && !(track && (deck.playing || deck.loading))) {
      const folder = groups.find((p) => p.id === id);
      const t = tracks.find((t) => t.id === folder?.track_ids[0]);
      if (t?.id === sampleTrackId && entrancePending.current) {
        entrancePending.current = false;
        choose(
          t.versions.find((v) => v.id === (initial.mix || story[0].id)) ||
            latest(t),
          t,
          initial.at ?? entrance,
          false,
        );
      } else if (t && !folder.track_ids.includes(track?.id))
        choose(latest(t), t, 0, false);
      else if (!t) {
        deck.pause();
        deck.prepare(0, false);
        setCurrent(null);
      }
    }
    window.scrollTo(0, 0);
  }
  function choose(v, t = tracks.find((t) => t.id === v?.track_id), at, play) {
    if (!v || !t) return;
    if (v.id === mix?.id) {
      if (at != null) deck.seek(at);
      if (play) deck.play();
      return;
    }
    if (!canLeave()) return;
    setLoop(null);
    setZoom(1);
    const same = t.id === track?.id;
    const position = at ?? (same ? deck.position() : 0);
    deck.prepare(
      position >= v.duration ? 0 : position,
      play ?? (deck.playing || deck.loading),
    );
    dirty.current = false;
    setCurrent({
      track: t.id,
      mix: v.id,
    });
    setSelected("");
    setError("");
    if (!same) setProducer(false);
    if (!same && groups.some((f) => f.track_ids.includes(t.id))) {
      const folder = groups.find((f) => f.track_ids.includes(t.id));
      if (details && projectId && folder.id !== projectId)
        setProjectId(folder.id);
    }
  }
  function openTrack(t) {
    if (t.id !== track?.id) choose(latest(t), t, 0, false);
    setDetails(true);
    requestAnimationFrame(() =>
      document.querySelector(".song-heading")?.focus(),
    );
  }
  function backToAlbum() {
    if (!canLeave()) return;
    dirty.current = false;
    setDetails(false);
    setProducer(false);
    setSelected("");
    requestAnimationFrame(() =>
      document.querySelector(".room-row[data-active=true] .row-title")?.focus(),
    );
  }
  function skip(direction, auto = false) {
    if (auto && (dirty.current || modal)) return;
    if (auto && repeat) {
      deck.seek(0);
      deck.play();
      return;
    }
    if (direction > 0 && queue.length) {
      const queued = queue[0];
      setQueue(queue.slice(1));
      choose(queued, undefined, 0, true);
      return;
    }
    const order =
      groups.find((p) => p.track_ids.includes(track?.id))?.track_ids || [];
    if (auto && order.length <= 1) return;
    const list =
      order.length > 1
        ? order
            .map((id) => latest(tracks.find((t) => t.id === id)))
            .filter(Boolean)
        : [...track.versions].reverse();
    let index =
      order.length > 1
        ? order.indexOf(track.id)
        : list.findIndex((v) => v.id === mix.id);
    if (auto && !shuffle && index === list.length - 1) return;
    index =
      shuffle && list.length > 1
        ? (index + 1 + Math.floor(Math.random() * (list.length - 1))) %
          list.length
        : (index + direction + list.length) % list.length;
    choose(list[index], undefined, 0, true);
  }
  function enqueue(item) {
    setQueue((q) => [...q, item]);
    close();
    setNotice(item.label + " added to queue.");
  }
  function showNote(n) {
    deck.pause();
    const region = n.body.match(/^\[Until (\d+):(\d{2}\.\d{2})\] /);
    const end = region && Number(region[1]) * 60 + Number(region?.[2]);
    if (region && end > n.time && end <= mix.duration + 0.01)
      setLoop({
        id: mix.id,
        start: n.time,
        end: Math.min(end, mix.duration),
        enabled: false,
      });
    if (!wholeNote(n)) deck.seek(n.time);
    setSelected(n.id);
    setNotice(
      wholeNote(n)
        ? "Whole track · " + mix.label
        : mix.label + " · " + stamp(n.time),
    );
  }
  async function change(path, method, fields) {
    const saved = await api(path, method, fields);
    await refresh();
    return saved;
  }
  async function cover(file) {
    if (!file) return;
    try {
      const image = await prepareProfileImage(file, "avatar_image");
      if (!guest) localStorage.setItem(coverKey(account.id, project.id), image);
      setCovers((old) => ({ ...old, [project.id]: image }));
      setNotice(
        guest
          ? "Cover updated for this session."
          : "Cover saved on this device.",
      );
    } catch (e) {
      setError(e.message);
    }
  }
  const errorText = error || deck.error;
  function makeClip() {
    deck.pause();
    setClip(true);
  }
  const showing = project && members.some((t) => t.id === track?.id) && mix;
  const withCover = (p) =>
    covers[p.id] ? (
      <img className="project-art" alt="" src={covers[p.id]} />
    ) : (
      <Artwork seed={p.id} demo={p.id === sampleProjectId} />
    );
  const search = normalize(query);
  const available = search
    ? groups.filter((p) => normalize(p.name).includes(search))
    : groups;
  return (
    <div className="record-room" {...drop.handlers}>
      <audio {...deck.props} />
      <div className="room-work" hidden={!!(clip && mix)}>
        <header className="room-top">
          <div>
            <a href="/welcome" className="room-brand">
              afterbounce<span>.</span>
            </a>
            {!!projectId && (
              <button
                className="crumb"
                aria-label="Back to projects"
                onClick={() => go("")}
              >
                <Glyph name="back" size={16} />
                Projects
              </button>
            )}
          </div>
          <div className="workspace-actions">
            {data && (
              <button
                className="activity-trigger"
                aria-haspopup="dialog"
                aria-label="Activity"
                title="Activity and revision tasks"
                onClick={() => setModal("activity")}
              >
                <Glyph name="bell" size={21} />
              </button>
            )}
            {guest ? (
              <>
                <button
                  className="reset-link"
                  onClick={() => {
                    if (
                      confirm(
                        "Reset guest projects and remove all temporary files and comments?",
                      )
                    )
                      location.reload();
                  }}
                >
                  Reset
                </button>
                <a className="ink-btn" href="/login">
                  Sign in
                </a>
              </>
            ) : (
              <AccountMenu
                account={account}
                name={artistName || account.displayName || "Artist"}
                photo={photo}
                onPreferences={(e) => {
                  if (
                    (deck.playing || deck.loading) &&
                    !e.ctrlKey &&
                    !e.metaKey
                  ) {
                    e.preventDefault();
                    settings(e.currentTarget.getAttribute("href"));
                    setModal("preferences");
                  }
                }}
                quickSignOut
                allowSignOut={canLeave}
                onSignedOut={() => deck.pause()}
              />
            )}
          </div>
        </header>
        <main className="room-main">
          {guest && (
            <div className="sandbox-label">
              <span>
                <b>
                  Guest<span className="wide-only"> workspace</span>
                </b>{" "}
                · Resets on reload
              </span>
              <a href="/login?mode=register">Create account ↗</a>
            </div>
          )}
          {deviceWarning && <p role="alert">{deviceWarning}</p>}
          {uploading && <p role="status">Starting your project…</p>}
          {errorText && (
            <p className="room-alert" role="alert">
              {errorText}{" "}
              <button
                className="text-link"
                onClick={() => {
                  setError("");
                  refresh().catch((e) => setError(e.message));
                }}
              >
                Retry
              </button>
            </p>
          )}
          {data && !project && (
            <section className="library-grid">
              <div className="project-titlebar">
                <h1>Projects</h1>
                {groups.length > 0 && (
                  <label className="project-search">
                    <Glyph name="search" size={18} />
                    <input
                      className="find-project"
                      type="search"
                      placeholder="Search projects or tracks"
                      aria-label="Search projects or tracks"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                )}
                <button className="ink-btn" onClick={() => setModal("new")}>
                  + New project
                </button>
              </div>
              {!groups.length && (
                <div className="new-start">
                  <Artwork seed="new-record" />
                  <h2>Start your first project</h2>
                  <p>Drop audio here or choose New project above.</p>
                </div>
              )}
              <div className="project-covers">
                {available.map((p) => (
                  <button type="button" key={p.id} onClick={() => go(p.id)}>
                    {withCover(p)}
                    <b>{p.name}</b>
                    <small className="export-badge">
                      {videoStatus(jobs.videos, p.track_ids)}
                    </small>
                    <span>
                      {p.genre && p.genre + " · "}
                      {p.track_ids.length}{" "}
                      {p.track_ids.length === 1 ? "track" : "tracks"}
                    </span>
                  </button>
                ))}
              </div>
              {tracks.length > 0 ? (
                <Organizer
                  share={
                    guest
                      ? undefined
                      : (list) => {
                          selectPicks(
                            list.map((t) => ({
                              title: t.title,
                              version: takeOf(t),
                            })),
                          );
                          setModal("pack");
                        }
                  }
                  {...{
                    tracks,
                    groups,
                    items,
                    update,
                    api,
                    query,
                    guest,
                    visit,
                  }}
                  reload={refresh}
                />
              ) : search && !available.length ? (
                <p>No matching projects.</p>
              ) : null}
            </section>
          )}
          {project && (
            <div className="inside-project">
              <section className="project-column">
                <div className="cover-group">
                  <button
                    className="art-button"
                    onClick={() => pic.current.click()}
                    aria-label="Change project artwork"
                    title="Change project artwork"
                  >
                    {withCover(project)}
                    <span>Change cover</span>
                  </button>
                  <input
                    hidden
                    type="file"
                    ref={pic}
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      cover(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <div className="project-byline">
                    <h1>
                      {real ? (
                        <button
                          onClick={() => setModal("rename")}
                          title="Rename project"
                        >
                          {project.name}
                        </button>
                      ) : (
                        project.name
                      )}
                    </h1>
                    <p>
                      {project.genre || artist} · {members.length}{" "}
                      {members.length === 1 ? "track" : "tracks"}
                    </p>
                  </div>
                </div>
                <div className="project-tools">
                  {real && (
                    <button
                      className="soft-btn"
                      onClick={() => setModal("project-share")}
                    >
                      <Glyph name="share" size={16} />
                      Share project
                    </button>
                  )}
                  {real && (
                    <button className="soft-btn" onClick={() => startFiles()}>
                      + Add tracks
                    </button>
                  )}
                  {real && members.length > 1 && (
                    <button
                      className="text-link"
                      onClick={() => setModal("order")}
                    >
                      Reorder
                    </button>
                  )}
                  {real && members.length < tracks.length && (
                    <button
                      className="text-link"
                      onClick={() => setModal("existing")}
                    >
                      Add existing track
                    </button>
                  )}
                </div>
                {real && (
                  <PrivateNotes
                    key={project.id}
                    label="Project"
                    itemId={project.id}
                    owner={account?.id}
                    notes={privateNotes}
                  />
                )}
              </section>
              <div className="tracks-column">
                {!members.length && (
                  <div className="drop-here">
                    <h2>Add your first track</h2>
                    <p>Drop WAV, MP3, M4A, FLAC or OGG files anywhere.</p>
                    <button className="ink-btn" onClick={() => startFiles()}>
                      Choose audio
                    </button>
                  </div>
                )}
                {members.length > 0 && (!details || !showing) && (
                  <div className="album-songs">
                    <h2>Tracks</h2>
                    {showing && fresh === mix.id && (
                      <QuickPreview
                        title={track.title}
                        artist={artist}
                        kit={kit}
                        open={() => {
                          setDetails(true);
                          makeClip();
                        }}
                      />
                    )}
                    {members.map((t, i) => (
                      <div
                        key={t.id}
                        className="room-row"
                        data-active={t.id === track?.id}
                      >
                        <button
                          onClick={() =>
                            t.id === track?.id
                              ? deck.toggle()
                              : choose(latest(t), t, 0, true)
                          }
                          aria-label={
                            (deck.playing && track?.id === t.id
                              ? "Pause "
                              : "Play ") + t.title
                          }
                          className="row-play"
                        >
                          <Glyph
                            name={
                              deck.playing && t.id === track?.id
                                ? "pause"
                                : "play"
                            }
                          />
                        </button>
                        <button
                          className="row-title"
                          onClick={() => openTrack(t)}
                        >
                          <b>{t.title}</b>
                          <small className="export-badge">
                            {videoStatus(jobs.videos, [t.id])}
                          </small>
                          <small>
                            {musicalDetails(t, latest(t)) &&
                              musicalDetails(t, latest(t)) + " · "}
                            {t.versions.length}{" "}
                            {t.versions.length === 1 ? "version" : "versions"}
                          </small>
                        </button>
                        <small>
                          {clock(
                            (track?.id === t.id ? mix : latest(t))?.duration ||
                              0,
                          )}
                        </small>
                        {options(t)}
                      </div>
                    ))}
                  </div>
                )}
                {showing && details && (
                  <>
                    <button className="crumb" onClick={backToAlbum}>
                      <Glyph name="back" size={16} />
                      All tracks
                    </button>
                    <div className="song-titlebar">
                      <h2 className="song-heading" tabIndex={-1}>
                        {track.title}
                      </h2>
                      {options(track)}
                    </div>
                    <div className="song-details">
                      <small>
                        {musicalDetails(track, mix) || "No track details yet"}
                      </small>
                      <button
                        className="text-link"
                        onClick={() => setModal("details")}
                      >
                        Edit details
                      </button>
                    </div>
                    <div className="version-head">
                      <h3>
                        Versions <small>· {track.versions.length}</small>
                      </h3>
                      <button
                        className="text-link"
                        onClick={() => {
                          setFiles([]);
                          setModal("revision");
                        }}
                      >
                        + Add version
                      </button>
                    </div>
                    <div
                      className="version-row"
                      role="group"
                      aria-label="Mix history"
                    >
                      {[...track.versions].reverse().map((v, i) => (
                        <button
                          key={v.id}
                          aria-pressed={mix.id === v.id}
                          onClick={() => choose(v)}
                        >
                          <small>
                            {(track.approved_version_id ||
                              track.current_version_id) === v.id
                              ? "Active"
                              : v.id === track.current_version_id
                                ? "Latest"
                                : "V" + (i + 1)}
                          </small>
                          <span>{v.label}</span>
                        </button>
                      ))}
                    </div>
                    <small className="mix-date">
                      Uploaded{" "}
                      <time dateTime={mix.created_at}>{recorded(mix)}</time>
                      {mix.id === track.current_version_id ? " · Latest" : ""}
                    </small>
                    <div className="wave-window">
                      <div
                        className="sound-print"
                        style={{ width: zoom * 100 + "%" }}
                      >
                        {loop?.id === mix.id && (
                          <span
                            className="region-highlight"
                            style={{
                              left: (100 * loop.start) / mix.duration + "%",
                              width:
                                (100 * (loop.end - loop.start)) / mix.duration +
                                "%",
                            }}
                          />
                        )}
                        <div aria-hidden="true">
                          {mix.peaks.map((value, i, a) => (
                            <i
                              key={i}
                              data-played={
                                i / a.length <= deck.time / mix.duration
                              }
                              style={{
                                height:
                                  Math.max(
                                    4,
                                    Math.pow(
                                      value / Math.max(0.001, ...mix.peaks),
                                      0.85,
                                    ) * 100,
                                  ) + "%",
                              }}
                            />
                          ))}
                        </div>
                        <input
                          aria-label="Seek in version"
                          type="range"
                          min="0"
                          max={mix.duration}
                          step=".01"
                          value={deck.time}
                          onChange={(e) => deck.seek(+e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="mix-extras" key={mix.id}>
                      <details
                        className="mix-log"
                        open={loop?.id === mix.id || zoom > 1}
                      >
                        <summary>
                          {loop?.enabled ? "Looping" : "Loop & zoom"}
                        </summary>
                        <RangeTools
                          {...{ mix, deck, loop, setLoop, zoom, setZoom }}
                        />
                      </details>
                      <Timeline {...{ track, mix, choose, change }} />
                    </div>
                    {mix.change_note && (
                      <p className="change-detail">{mix.change_note}</p>
                    )}
                    <div className="action-strip">
                      {track.versions.length > 1 && (
                        <button
                          className="soft-btn"
                          onClick={() => {
                            deck.pause();
                            setModal("compare");
                          }}
                        >
                          Compare A/B
                        </button>
                      )}
                      <button className="ink-btn" onClick={makeClip}>
                        <Glyph name="clip" size={17} />
                        Make a visualizer
                      </button>
                      <button
                        className="soft-btn"
                        onClick={() => {
                          deck.pause();
                          setModal("share");
                        }}
                      >
                        <Glyph name="share" size={16} />
                        Share track
                      </button>
                      {(track.approved_version_id ||
                        track.current_version_id) === mix.id ? (
                        <span className="active-label">✓ Active version</span>
                      ) : (
                        <button
                          className="soft-btn favorite"
                          title="Open this version first in your project"
                          onClick={() =>
                            change("tracks/" + track.id + "/approval", "PUT", {
                              expected_version_id:
                                track.approved_version_id || null,
                              version_id:
                                mix.id === track.current_version_id
                                  ? null
                                  : mix.id,
                            })
                              .then(() =>
                                setNotice(
                                  "Active in your project. General links still follow the latest upload.",
                                ),
                              )
                              .catch((e) => setError(e.message))
                          }
                        >
                          Make active
                        </button>
                      )}
                    </div>
                    <PrivateNotes
                      key={track.id}
                      label="Track"
                      itemId={track.id}
                      owner={account?.id}
                      notes={privateNotes}
                    />
                    <TrackVideos jobs={jobs} trackId={track.id} />{" "}
                    <div ref={discussion}>
                      {sample && producer && (
                        <div className="producer-switch">
                          Producer view · Michelangelo{" "}
                          <button
                            className="text-link"
                            onClick={() => {
                              if (!dirty.current) setProducer(false);
                              else
                                setNotice(
                                  "Post or cancel your draft before switching roles.",
                                );
                            }}
                          >
                            Back to listener
                          </button>
                        </div>
                      )}
                      <Comments
                        draftKey={
                          account?.id &&
                          "afterbounce.draft." + account.id + "." + mix.id
                        }
                        region={loop?.id === mix.id ? loop : null}
                        tasks={tasks}
                        toggle={toggle}
                        key={mix.id}
                        mix={mix}
                        track={track}
                        name={listenerName}
                        setName={setListenerName}
                        demo={sample}
                        step={step}
                        artist={artist}
                        producer={producer}
                        deck={deck}
                        dirty={dirty}
                        selected={selected}
                        showNote={showNote}
                        temporary={guest}
                        choose={choose}
                        asProducer={(n) => {
                          if (dirty.current) {
                            setNotice(
                              "Post or cancel your draft before switching roles.",
                            );
                            return;
                          }
                          setProducer(true);
                          showNote(n);
                          discussion.current.scrollIntoView({ block: "start" });
                        }}
                        save={async (fields) => {
                          const saved = await api(
                            "versions/" + mix.id + "/comments",
                            "POST",
                            fields,
                          );
                          changed();
                          if (account?.id && !fields.reply_to)
                            try {
                              sessionStorage.removeItem(
                                "afterbounce.draft." +
                                  account.id +
                                  "." +
                                  mix.id,
                              );
                            } catch {}
                          // Once the write succeeds, a failed refresh should
                          // not invite a second submit of the same message.
                          await refresh().catch(() =>
                            setError(
                              "Posted. Reconnecting to the conversation…",
                            ),
                          );
                          return saved;
                        }}
                        resolve={(n) =>
                          change("comments/" + n.id, "PATCH", {
                            resolved: !n.resolved,
                          })
                            .then(changed)
                            .catch((e) => setError(e.message))
                        }
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
          {!data && !error && <p role="status">Opening projects…</p>}
        </main>
        {mix && (
          <Transport
            returnToTrack={() =>
              visit(
                track,
                groups.find((p) => p.track_ids.includes(track.id)),
                mix,
              )
            }
            deck={deck}
            cover={withCover(
              groups.find((p) => p.track_ids.includes(track.id)) ?? track,
            )}
            title={track.title}
            artist={artist}
            mix={mix}
            skip={skip}
            shuffle={shuffle}
            repeat={repeat}
            toggleShuffle={() => setShuffle(!shuffle)}
            toggleRepeat={() => setRepeat(!repeat)}
            queue={() => setModal("queue")}
          />
        )}
        {modal && target && !actionMix && (
          <button className="soft-btn" onClick={close}>
            This version is unavailable. Dismiss
          </button>
        )}
        {modal === "activity" ? (
          <Dialog title="Activity" onClose={close}>
            <Activity {...{ tracks, groups, visit, tasks, toggle, guest }} />
          </Dialog>
        ) : modal === "pack" ? (
          <Dialog title="Share selection" onClose={close}>
            <CreateRoom picks={picks} artist={artist} />
          </Dialog>
        ) : modal === "preferences" ? (
          <Preferences
            url={prefs}
            close={() => {
              close();
              refresh().catch((e) => setError(e.message));
            }}
          />
        ) : modal === "compare" && mix ? (
          <MixComparison
            Dialog={Dialog}
            track={track}
            version={mix}
            entry={{
              sourceId: mix.id,
              targetId: track.versions.find((v) => v.id !== mix.id)?.id,
              returnTime: deck.time,
            }}
            sourceA={source}
            volume={deck.volume}
            onClose={close}
          />
        ) : (
          modal &&
          (!target || actionMix) && (
            <Actions
              artist={artist}
              key={modal}
              mode={modal}
              close={close}
              open={setModal}
              api={api}
              reload={refresh}
              guest={guest}
              project={project}
              folders={folders}
              tracks={tracks}
              track={actionTrack}
              version={actionMix}
              deck={deck}
              files={files}
              go={go}
              choose={choose}
              onTracksAdded={(saved) => {
                setDetails(false);
                setFresh(saved.current_version_id);
              }}
              savedQueue={savedQueue}
              saveQueue={saveQueue}
              queueError={queueError}
              taskId={tasks.includes(selected) ? selected : null}
              queue={queue}
              enqueue={enqueue}
              setQueue={setQueue}
              canLeave={canLeave}
            />
          )
        )}
        {drop.over && !modal && (
          <div className="room-drop">
            <b>Drop audio here</b>
            <span>
              {real ? "Add tracks to " + project.name : "Start a new project"}
            </span>
          </div>
        )}
        {notice && (
          <div className="room-notice" role="status">
            {notice}
          </div>
        )}
      </div>
      {clip && mix && (
        <ClipMaker
          {...{ guest, kit, saveKit, kitWarning }}
          mix={mix}
          title={track.title}
          artist={artist}
          source={source}
          jobs={jobs}
          key={mix.id}
          close={() => setClip(false)}
        />
      )}
      <footer className="room-credit">Made for MIS325.</footer>
    </div>
  );
}
