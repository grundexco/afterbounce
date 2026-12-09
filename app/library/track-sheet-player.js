"use client";

import { createContext, useContext, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import WaveformSeek from "./waveform-seek";
import TimelineComments from "../share/timeline-comments";
import { useGuestAudioReader } from "../../lib/guest-api";
import { bindDevicePlayback } from "../../lib/device-playback.mjs";
import { feedbackMixLabel, formatCueTime, formatNoteTime } from "../../lib/review-queue.mjs";
import "./track-sheet-player.css";

const Transport = createContext(null);
const idle = { phase: "idle", time: 0, message: "" };

// Only the selected row subscribes to the media clock. Other rows render their
// stored waveform without fetching audio or rerendering on every timeupdate.
export function TrackSheetPlayback({ guest, children, audioBase = "/api/audio/", sequence, playbackRef }) {
  const audio = useRef(null);
  const readGuestAudio = useGuestAudioReader();
  const transport = useMemo(() => ({
    audio, guest, audioBase, readGuestAudio, sequence, current: null, actions: sequence ? new Map() : null, intent: 0,
  }), [guest, audioBase, readGuestAudio, sequence]);
  useImperativeHandle(playbackRef, () => ({
    getSnapshot() {
      return transport.current?.getSnapshot() ?? null;
    },
    getTime(mixId) {
      return transport.current?.id === mixId ? transport.current.getTime() : null;
    },
  }), [transport]);
  useLayoutEffect(() => () => transport.current?.release(), [transport]);
  return (
    <Transport.Provider value={transport}>
      <audio hidden ref={audio} preload="none" />
      {children}
    </Transport.Provider>
  );
}

function openPreview(transport, track, version, publish, start, position) {
  transport.current?.release();
  transport.intent++;
  const el = transport.audio.current;
  let blobUrl;
  let sourceUrl;
  let pendingSeek = position;
  let wantsPlay = start;
  let state = { phase: start ? "loading" : "paused", time: position ?? 0, startTime: position, message: "" };

  function update(changes) {
    if (transport.current !== session) return;
    state = { ...state, ...changes };
    publish(state);
  }
  // WebKit may defer metadata until Play. A media fragment selects the first
  // frame, and setting currentTime parks the native clock while paused.
  function setInitialCue() {
    const url = pendingSeek > 0 ? sourceUrl + "#t=" + pendingSeek : sourceUrl;
    if (el.getAttribute("src") !== url) el.src = url;
    if (pendingSeek != null) el.currentTime = pendingSeek;
  }
  function play() {
    transport.intent++;
    transport.sequence?.select(track.id, version.id);
    wantsPlay = true;
    update({ phase: "loading", message: "" });
    if (!sourceUrl) return;
    if (!el.readyState) setInitialCue();
    el.play().catch(error => {
      if (error.name === "AbortError" || transport.current !== session) return;
      wantsPlay = false;
      if (error.name === "NotAllowedError") {
        update({ phase: "paused", message: "Audio ready. Press play to listen." });
      } else {
        update({ phase: "error", message: "Couldn’t play this mix. Try again." });
      }
    });
  }
  function seek(seconds) {
    transport.intent++;
    transport.sequence?.select(track.id, version.id);
    pendingSeek = seconds;
    update({ time: seconds, phase: state.phase === "ended" ? "paused" : state.phase });
    if (el.readyState >= 1 && Number.isFinite(el.duration)) {
      const target = Math.min(seconds, el.duration);
      if (Math.abs(el.currentTime - target) > .001) el.currentTime = target;
      pendingSeek = null;
    } else if (sourceUrl) {
      if (wantsPlay) play();
      else el.currentTime = seconds;
    }
  }
  const events = {
    loadedmetadata() {
      if (pendingSeek != null) seek(pendingSeek);
      if (!wantsPlay) update({ phase: "paused" });
    },
    playing: () => update({ phase: "playing", message: "" }),
    waiting() { if (wantsPlay) update({ phase: "loading" }); },
    pause() {
      if (el.paused && el.readyState && !el.ended) {
        wantsPlay = false;
        update({ phase: "paused", time: session.getTime() });
      }
    },
    ended() {
      // Some browsers also fire ended when a paused listener seeks to the final frame.
      const finished = wantsPlay;
      const time = finished ? 0 : el.currentTime;
      wantsPlay = false;
      update({ phase: "ended", time });
      if (finished && transport.sequence) {
        // A manual play or seek while the next track is loading takes priority.
        const intent = transport.intent;
        transport.sequence.advance(track.id, {
          current: () => transport.intent === intent,
          start: (id) => { if (transport.intent === intent) transport.actions.get(id)?.(); },
        });
      }
    },
    timeupdate() {
      if (pendingSeek == null && !el.ended) update({ time: el.currentTime });
    },
    error() {
      if (!el.error) return;
      wantsPlay = false;
      update({ phase: "error", message: "Couldn’t load this mix. Try again." });
      transport.sequence?.check(version.id, () => transport.current === session);
    },
  };
  function setSource(url) {
    sourceUrl = url;
    el.preload = "metadata";
    if (wantsPlay) play();
    else setInitialCue();
  }

  const session = {
    id: version.id,
    getTime() { return pendingSeek ?? (el.readyState >= 1 ? el.currentTime : state.time); },
    getSnapshot() {
      // A naturally completed audition has no remaining cue to restore.
      if (state.phase === "error" || (state.phase === "ended" && state.time === 0)) return null;
      const time = state.phase === "ended" ? state.time : session.getTime();
      return { trackId: track.id, mixId: version.id, time };
    },
    seek,
    playFrom(seconds) {
      seek(seconds);
      if (!wantsPlay) play();
    },
    toggle() {
      if (!wantsPlay) return play();
      wantsPlay = false;
      el.pause();
      update({ phase: "paused", time: session.getTime() });
    },
    release() {
      if (transport.current !== session) return;
      transport.current = null;
      for (const [name, handler] of Object.entries(events)) el.removeEventListener(name, handler);
      unbind?.();
      el.pause();
      el.removeAttribute("src");
      el.preload = "none";
      el.load();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      publish(idle);
    },
  };

  transport.current = session;
  if (!start) transport.sequence?.select(track.id, version.id);
  publish(state);
  const unbind = bindDevicePlayback(el, {
    title: track.title, mix: feedbackMixLabel(track.versions, version), play,
  });
  for (const [name, handler] of Object.entries(events)) el.addEventListener(name, handler);
  if (transport.guest) {
    transport.readGuestAudio(version.id).then(blob => {
      if (transport.current !== session) return;
      blobUrl = URL.createObjectURL(blob);
      setSource(blobUrl);
    }).catch(() => {
      wantsPlay = false;
      update({ phase: "error", message: "Couldn’t read this mix from this browser. Try again." });
    });
  } else {
    setSource(transport.audioBase + encodeURIComponent(version.id));
  }
  return session;
}

export function TrackSheetPlayer({ track, version, descriptionId, cueTime, playerRef, libraryControls = false, showTimeline = false }) {
  const transport = useContext(Transport);
  const [state, setState] = useState(idle);
  const id = version?.id;
  function playFrom(seconds) {
    if (!version || !Number.isFinite(seconds) || seconds < 0 || seconds > version.duration) return;
    // A final-frame note is a valid cue. Park at the end without replaying the intro.
    if (seconds === version.duration) {
      openPreview(transport, track, version, setState, false, seconds);
    } else if (transport.current?.id === id && state.phase !== "error") {
      transport.current.playFrom(seconds);
    } else {
      openPreview(transport, track, version, setState, true, seconds);
    }
  }
  useImperativeHandle(playerRef, () => ({
    restorePaused(seconds) {
      if (!version || !Number.isFinite(seconds) || transport.current) return;
      openPreview(transport, track, version, setState, false, Math.max(0, Math.min(seconds, version.duration)));
    },
    playFrom,
  }), [transport, track, version, id, state.phase]);
  useLayoutEffect(() => () => {
    if (transport.current?.id === id) transport.current.release();
  }, [transport, id]);

  useLayoutEffect(() => {
    if (!transport.actions || !id) return;
    transport.actions.set(id, () => openPreview(transport, track, version, setState, true));
    return () => { transport.actions.delete(id); };
  }, [transport, id, track, version]);

  if (!version) return null;
  const loading = state.phase === "loading";
  const engaged = loading || state.phase === "playing";
  const duration = version.duration;
  const initialTime = Number.isFinite(cueTime) ? Math.max(0, Math.min(duration, cueTime)) : null;
  const primed = state.phase === "idle" && initialTime != null;
  const shownTime = primed ? initialTime : Math.min(state.time, duration);
  const resumable = libraryControls && state.phase === "paused" && !state.message && shownTime < duration;
  const clock = resumable ? formatNoteTime(shownTime) :
    formatCueTime((state.phase === "idle" && !primed) || state.phase === "ended" ? duration : shownTime);
  const action = resumable ? "Resume at" : engaged ? "Pause" : "Play";
  const controlName = resumable ? `Resume at ${clock}, latest mix of ${track.title}` : `${action} latest mix of ${track.title}`;
  // Preserve hundredth-second handoffs on the native range, including after the first arrow key.
  const fineSeek = Math.round((initialTime ?? state.startTime ?? 0) * 100) % 10 !== 0;
  const step = fineSeek || duration < 0.1 ? Math.min(0.01, duration) : 0.1;
  const progress = duration > 0 ? Math.min(100, shownTime / duration * 100) : 0;
  function handlePlay() {
    if (transport.current?.id === id && state.phase !== "error") transport.current.toggle();
    else openPreview(transport, track, version, setState, true, initialTime);
  }
  function handleSeek(event) {
    const seconds = Number(event.currentTarget.value);
    if (transport.current?.id === id && state.phase !== "error") transport.current.seek(seconds);
    else openPreview(transport, track, version, setState, false, seconds);
  }
  const toggle = (
    <button type="button" className="sheet-player-toggle" onClick={handlePlay}
      aria-describedby={descriptionId} aria-label={controlName} title={controlName}>
      <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true">
        {engaged ? <path d="M5.5 4h3.3v12H5.5zm5.7 0h3.3v12h-3.3z" /> : <path d="M5.5 3.6 16.6 10 5.5 16.4z" />}
      </svg>
      {resumable && <span className="sheet-transport-readout" aria-hidden="true">
        <span>Resume at </span><span className="sheet-player-clock">{clock}</span>
      </span>}
    </button>
  );
  return (
    <div className="sheet-player" data-library-controls={libraryControls || undefined} data-phase={primed ? "paused" : state.phase} style={{ "--sheet-progress": progress + "%" }}>
      {libraryControls ? (
        <div className="sheet-library-transport" data-resumable={resumable || undefined}>
          {toggle}
          {!resumable && <span className="sheet-transport-readout">
            <span>{state.phase === "idle" || state.phase === "ended" ? "Duration " : "Elapsed "}</span>
            <span className="sheet-player-clock">{clock}</span>
          </span>}
        </div>
      ) : toggle}
      <WaveformSeek peaks={version.peaks} duration={duration} step={step} time={shownTime}
        descriptionId={descriptionId} label={"Seek latest mix of " + track.title} onChange={handleSeek} />
      {!libraryControls && <span className="sheet-player-clock" aria-hidden="true">{clock}</span>}
      {showTimeline && version.comments?.length > 0 && (
        <TimelineComments key={id} comments={version.comments} duration={duration}
          playbackTime={state.phase === "playing" ? shownTime : null}
          formatTime={formatNoteTime} onSelect={note => playFrom(note.time)} />
      )}
      {state.message && <span className="sheet-player-message" role="status">{state.message}</span>}
      {loading && <span className="review-sr-only" role="status">Loading latest mix</span>}
    </div>
  );
}
