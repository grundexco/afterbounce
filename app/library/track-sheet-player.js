"use client";

import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { preciseTime } from "../../lib/hook-range";
import { guestAudio } from "../../lib/guest-library.mjs";
import { bindDevicePlayback } from "../../lib/device-playback.mjs";
import { feedbackMixLabel, formatCueTime } from "../../lib/review-queue.mjs";
import "./track-sheet-player.css";

const Transport = createContext(null);
const idle = { phase: "idle", time: 0, message: "" };

// Only the selected row subscribes to the media clock. Other rows render their
// stored waveform without fetching audio or rerendering on every timeupdate.
export function TrackSheetPlayback({ guest, children, audioBase = "/api/audio/", sequence }) {
  const audio = useRef(null);
  const transport = useMemo(() => ({
    audio, guest, audioBase, sequence, current: null, actions: sequence ? new Map() : null, intent: 0,
  }), [guest, audioBase, sequence]);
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
  let pendingSeek = position;
  let wantsPlay = start;
  let state = { phase: start ? "loading" : "paused", time: position ?? 0, message: "" };

  function update(changes) {
    if (transport.current !== session) return;
    state = { ...state, ...changes };
    publish(state);
  }
  function play() {
    transport.intent++;
    transport.sequence?.select(track.id);
    wantsPlay = true;
    update({ phase: "loading", message: "" });
    if (!el.hasAttribute("src")) return;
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
    transport.sequence?.select(track.id);
    pendingSeek = seconds;
    update({ time: seconds, phase: state.phase === "ended" ? "paused" : state.phase });
    if (el.readyState >= 1 && Number.isFinite(el.duration)) {
      el.currentTime = Math.min(seconds, el.duration);
      pendingSeek = null;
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
        update({ phase: "paused" });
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
    el.preload = "metadata";
    el.src = url;
    if (wantsPlay) play();
    else el.load();
  }

  const session = {
    id: version.id,
    seek,
    toggle() {
      if (!wantsPlay) return play();
      wantsPlay = false;
      el.pause();
      update({ phase: "paused" });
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
  if (!start) transport.sequence?.select(track.id);
  publish(state);
  const unbind = bindDevicePlayback(el, {
    title: track.title, mix: feedbackMixLabel(track.versions, version), play,
  });
  for (const [name, handler] of Object.entries(events)) el.addEventListener(name, handler);
  if (transport.guest) {
    guestAudio(version.id).then(blob => {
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

export function TrackSheetPlayer({ track, version, descriptionId }) {
  const transport = useContext(Transport);
  const [state, setState] = useState(idle);
  const id = version?.id;
  useLayoutEffect(() => () => {
    if (transport.current?.id === id) transport.current.release();
  }, [transport, id]);

  useLayoutEffect(() => {
    if (!transport.actions || !id) return;
    transport.actions.set(id, () => openPreview(transport, track, version, setState, true));
    return () => { transport.actions.delete(id); };
  }, [transport, id, track, version]);

  const peaks = version?.peaks;
  const waveform = useMemo(() => peaks?.map((peak, index) => {
    const height = Math.max(0.75, Math.min(1, peak) * 16);
    return "M" + (index + 0.5) + " " + (17 - height) + "v" + (height * 2);
  }).join(" "), [peaks]);

  if (!version) return null;
  const loading = state.phase === "loading";
  const engaged = loading || state.phase === "playing";
  const action = engaged ? "Pause" : "Play";
  const duration = version.duration;
  const progress = duration > 0 ? Math.min(100, state.time / duration * 100) : 0;
  function handlePlay() {
    if (transport.current?.id === id && state.phase !== "error") transport.current.toggle();
    else openPreview(transport, track, version, setState, true);
  }
  function handleSeek(event) {
    const seconds = Number(event.currentTarget.value);
    if (transport.current?.id === id && state.phase !== "error") transport.current.seek(seconds);
    else openPreview(transport, track, version, setState, false, seconds);
  }
  return (
    <div className="sheet-player" data-phase={state.phase} style={{ "--sheet-progress": progress + "%" }}>
      <button type="button" className="sheet-player-toggle" onClick={handlePlay}
        aria-describedby={descriptionId} aria-label={action + " latest mix of " + track.title} title={action + " latest mix"}>
        <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true">
          {engaged ? <path d="M5.5 4h3.3v12H5.5zm5.7 0h3.3v12h-3.3z" /> : <path d="M5.5 3.6 16.6 10 5.5 16.4z" />}
        </svg>
      </button>
      <label className="sheet-player-wave">
        <svg viewBox={"0 0 " + (peaks?.length || 1) + " 34"} preserveAspectRatio="none" aria-hidden="true">
          <path d={waveform} />
          <path d={waveform} className="sheet-player-wave-played" />
        </svg>
        <input type="range" min="0" max={duration} step={duration < 0.1 ? Math.min(0.01, duration) : 0.1} value={Math.min(state.time, duration)}
          aria-describedby={descriptionId} aria-label={"Seek latest mix of " + track.title}
          aria-valuetext={preciseTime(Math.min(state.time, duration)) + " of " + preciseTime(duration)}
          onChange={handleSeek} />
      </label>
      <span className="sheet-player-clock" aria-hidden="true">
        {formatCueTime(state.phase === "idle" || state.phase === "ended" ? duration : state.time)}
      </span>
      {state.message && <span className="sheet-player-message" role="status">{state.message}</span>}
      {loading && <span className="review-sr-only" role="status">Loading latest mix</span>}
    </div>
  );
}
