"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatCueTime } from "../../lib/review-queue.mjs";
import { TrackSheetPlayback, TrackSheetPlayer } from "../library/track-sheet-player";
import "./project-listener.css";

function listeningTracks(rows) {
  return rows.map(({ id, title, version_id, label, duration, peaks }) => {
    const mix = { id: version_id, label, duration, peaks };
    return { id, title, versions: [mix] };
  });
}

export default function ProjectListener({ token }) {
  const path = "/api/shared-projects/" + encodeURIComponent(token);
  const [project, setProject] = useState(null);
  const [phase, setPhase] = useState("loading");
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("");
  const [retrying, setRetrying] = useState(false);
  const request = useRef(null);
  const next = useRef(null);
  const player = useRef(null);
  const heading = useRef(null);
  const retryButton = useRef(null);
  const pendingFocus = useRef(null);

  const read = useCallback(async ({ ended, guard, start, failedMix, retry, restored } = {}) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    next.current = null;
    const retryTrigger = retry && document.activeElement === retryButton.current ? retryButton.current : null;
    const stillAtRetry = () => retryTrigger && (document.activeElement === retryTrigger || document.activeElement === document.body);
    if (retry) setRetrying(true);
    try {
      const response = await fetch(path, {
        cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 404) {
        if (player.current?.contains(document.activeElement) || stillAtRetry()) pendingFocus.current = "heading";
        setProject(null);
        setPhase("unavailable");
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (controller.signal.aborted || (guard && !guard())) return;

      // If the browser restores a playing page, let that recording finish. A removed
      // track or revoked project must still disappear from the room.
      const audio = player.current?.querySelector("audio");
      const playingId = player.current?.querySelector("[aria-current=true]")?.dataset.track;
      if (restored && audio && !audio.paused && data.tracks.some(track => track.id === playingId)) return;

      const focusedRow = document.activeElement?.closest(".listen-sequence li");
      if (focusedRow && !data.tracks.some(track => track.id === focusedRow.dataset.track)) {
        pendingFocus.current = "heading";
      }
      if (stillAtRetry()) pendingFocus.current = data.tracks.length ? "play" : "heading";
      const tracks = listeningTracks(data.tracks);
      const index = ended ? tracks.findIndex(track => track.id === ended) : -1;
      if (index !== -1 && tracks[index + 1]) {
        next.current = () => start(tracks[index + 1].versions[0].id);
      }
      let message = "";
      if (ended && index !== -1 && index === tracks.length - 1) message = "End of project.";
      if ((ended && index === -1) || (failedMix && !data.tracks.some(track => track.version_id === failedMix))) {
        message = "The project changed. Choose a mix from the updated track list.";
      }
      setNotice(message);
      setProject({ name: data.name, tracks });
      setSelected(id => tracks.some(track => track.id === id) ? id : null);
      setPhase("ready");
    } catch {
      if (controller.signal.aborted || (guard && !guard())) return;
      if (stillAtRetry()) pendingFocus.current = "retry";
      setPhase("error");
      setNotice("Couldn’t refresh the track list. Check your connection and try again.");
    } finally {
      if (!controller.signal.aborted) setRetrying(false);
    }
  }, [path]);

  const sequence = useMemo(() => ({
    select(id) { setSelected(id); setNotice(""); },
    check(failedMix, guard) { read({ failedMix, guard }); },
    advance(ended, { current, start }) { read({ ended, guard: current, start }); },
  }), [read]);

  useEffect(() => {
    read();
    const resume = event => { if (event.persisted) read({ restored: true }); };
    window.addEventListener("pageshow", resume);
    return () => {
      window.removeEventListener("pageshow", resume);
      request.current?.abort();
    };
  }, [read]);

  useEffect(() => {
    const advance = next.current;
    next.current = null;
    advance?.();
  }, [project]);

  useEffect(() => {
    if (!pendingFocus.current || retrying) return;
    const target = pendingFocus.current === "play" ? player.current?.querySelector(".sheet-player-toggle")
      : pendingFocus.current === "retry" ? retryButton.current : heading.current;
    pendingFocus.current = null;
    if (document.activeElement === document.body || document.activeElement === retryButton.current) target?.focus();
  }, [project, phase, retrying]);

  const count = project?.tracks.length || 0;
  const duration = project?.tracks.reduce((seconds, track) => seconds + track.versions[0].duration, 0);
  return (
    <div className="listen-room">
      <header className="listen-brand">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
        <span>afterbounce.</span>
      </header>
      <main className="listen-main">
        {project ? (
          <>
            <header className="listen-title">
              <p>Project listening room</p>
              <h1 ref={heading} tabIndex={-1}>{project.name}</h1>
              <span>{count} {count === 1 ? "track" : "tracks"}{count > 0 && " · " + formatCueTime(duration)}</span>
            </header>
            {count > 0 ? (
              <div ref={player}>
                <TrackSheetPlayback audioBase={path + "/audio/"} sequence={sequence}>
                  <ol className="listen-sequence" role="list" aria-label="Project listening order">
                    {project.tracks.map((track, index) => {
                      const mix = track.versions[0];
                      const identity = "listen-mix-" + track.id;
                      return (
                        <li key={track.id} data-track={track.id} aria-current={selected === track.id ? "true" : undefined}>
                          <span className="listen-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                          <div className="listen-track">
                            <h2>{track.title}</h2>
                            <p id={identity}><span className="review-sr-only">Track {index + 1} of {count}. </span>{mix.label}</p>
                          </div>
                          <TrackSheetPlayer track={track} version={mix} descriptionId={identity} />
                        </li>
                      );
                    })}
                  </ol>
                </TrackSheetPlayback>
              </div>
            ) : <p className="listen-empty">There are no tracks in this project yet.</p>}
            <p role="status" className="listen-status">{notice}</p>
          </>
        ) : phase === "loading" ? <h1 role="status" className="listen-state">Opening project…</h1> : (
          <div className="listen-state">
            <h1 ref={heading} tabIndex={-1}>{phase === "unavailable" ? "Listening link unavailable" : "Couldn’t open this project"}</h1>
            <p>{phase === "unavailable" ? "Ask the producer for their current project link." : notice}</p>
          </div>
        )}
        {(phase === "error" || (project && count === 0)) && (
          <button type="button" className="button secondary listen-retry" ref={retryButton} disabled={retrying} onClick={() => read({ retry: true })}>
            {retrying ? "Refreshing tracks…" : "Refresh track list"}
          </button>
        )}
      </main>
      <footer>Made for MIS325.</footer>
    </div>
  );
}
