"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useGuestAudio } from "../../lib/guest-api";
import { preciseTime } from "../../lib/hook-range";
import { createMixComparison } from "../../lib/mix-comparison.mjs";
import "./hook-comparison.css";

function clock(time) {
  const ms = Math.round(time * 1000);
  if (ms % 10 === 0) return preciseTime(time);
  return Math.floor(ms / 60000) + ":" + ((ms % 60000) / 1000).toFixed(3).padStart(6, "0");
}

export default function HookComparison({ original, revised, originalLabel, revisedLabel, start, end, volume, guest, revisedUrl, onClose }) {
  const dialog = useRef(null);
  const heading = useRef(null);
  const audio = useRef(null);
  const player = useRef(null);
  const originalRequest = useRef(null);
  const titleId = useId();
  const [state, setState] = useState(null);
  const [loadOriginal, setLoadOriginal] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [announcedLoad, setAnnouncedLoad] = useState("");
  const [error, setError] = useState("");
  const originalFile = useGuestAudio(guest && loadOriginal ? original.id : null);
  const originalId = original.id, originalDuration = original.duration;
  const revisedId = revised.id, revisedDuration = revised.duration;
  const originalEnd = Math.min(end, originalDuration);
  const overlap = start < originalEnd;
  const loadingSide = waiting ? "b" : state?.side;
  const loadMessage = waiting ? "Opening original recording…" : state?.loading
    ? "Buffering " + (loadingSide === "a" ? "revised" : "original") + " recording…" : "";
  const showLoad = Boolean(loadMessage) && loadMessage === announcedLoad;

  useEffect(() => {
    setAnnouncedLoad("");
    if (!loadMessage) return;
    const timer = window.setTimeout(() => setAnnouncedLoad(loadMessage), 400);
    return () => window.clearTimeout(timer);
  }, [loadMessage]);

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    heading.current.focus({ preventScroll: true });
    return () => element.close();
  }, []);

  // A keyboard user can choose a side as soon as the dialog opens.
  useLayoutEffect(() => {
    if (!revisedUrl) return;
    const controller = createMixComparison(audio.current, {
      a: { id: revisedId, duration: revisedDuration, url: revisedUrl },
      b: { id: originalId, duration: originalDuration, url: guest ? null : "/api/audio/" + originalId },
      range: { start, end }, initialTime: start, volume, onChange: setState,
    });
    player.current = controller;
    function pause() {
      originalRequest.current = null;
      setWaiting(false);
      controller.pause();
    }
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", pause);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", pause);
      originalRequest.current = null;
      if (player.current === controller) {
        controller.dispose();
        player.current = null;
      }
    };
  }, [start, end, revisedUrl, revisedId, revisedDuration, originalId, originalDuration, volume, guest]);

  useEffect(() => {
    const request = originalRequest.current;
    if (!waiting || !request || !originalFile || !player.current) return;
    originalRequest.current = null;
    if (originalFile.error) {
      setLoadOriginal(false);
      setError("Couldn’t open the original recording. Select Original to try again.");
    } else if (!document.hidden) {
      player.current.setB({ id: originalId, duration: originalDuration, url: originalFile.url });
      switchAtCue("b", request);
    }
    setWaiting(false);
  }, [originalFile, waiting, originalId, originalDuration]);

  function switchAtCue(side, snapshot) {
    player.current.switchTo(side);
    if (snapshot) {
      player.current.seek(snapshot.time);
      if (snapshot.playing && !document.hidden) player.current.togglePlay();
    }
  }

  function select(side) {
    setError("");
    const pending = originalRequest.current;
    if (guest && side === "b" && !originalFile?.url) {
      if (pending) return;
      // Freeze the outgoing media clock during the click. The local file read
      // may take longer than the rest of the hook.
      originalRequest.current = player.current.pause();
      setWaiting(true);
      setLoadOriginal(true);
      return;
    }
    originalRequest.current = null;
    setWaiting(false);
    if (side === "b" && guest) player.current.setB({ id: originalId, duration: originalDuration, url: originalFile.url });
    switchAtCue(side, pending);
  }
  function close() {
    originalRequest.current = null;
    player.current?.dispose();
    player.current = null;
    dialog.current.close();
    onClose();
  }

  const side = state?.side || "a";
  const stop = side === "b" ? originalEnd : end;
  const cue = originalRequest.current?.time ?? state?.time ?? start;
  const time = Math.max(start, Math.min(stop, cue));
  const engaged = waiting || state?.playing || state?.loading;
  const sources = [
    { side: "a", name: "Revised", label: revisedLabel },
    { side: "b", name: "Original", label: originalLabel },
  ];

  return (
    <dialog ref={dialog} aria-labelledby={titleId} className="hook-comparison"
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => {
        if (event.target !== dialog.current) return;
        const rect = dialog.current.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
      }}>
      <audio ref={audio} hidden preload="none" />
      <header>
        <h2 ref={heading} tabIndex={-1} id={titleId}>Compare hook</h2>
        <p>Edited range <strong><time dateTime={`PT${start}S`}>{clock(start)}</time>–<time dateTime={`PT${end}S`}>{clock(end)}</time></strong></p>
      </header>
      <div className="hook-compare-sides" role="group" aria-label="Audition source">
        {sources.map(source => (
          <button type="button" key={source.side}
            aria-pressed={side === source.side} disabled={!state || (source.side === "b" && !overlap)}
            onClick={() => select(source.side)}>
            <span className="hook-compare-key">{source.side.toUpperCase()}</span>
            <span className="hook-compare-name">
              <small>{source.name}{showLoad && source.side === loadingSide && (waiting ? " · Opening…" : " · Buffering…")}</small>
              <strong>{source.label}</strong>
            </span>
          </button>
        ))}
      </div>
      {originalEnd < end && <p className="hook-overlap">
        {overlap ? "Original ends at " + clock(originalEnd) + ". Its audition stops there." :
          "Original ends at " + clock(originalEnd) + ", before this hook. Move the hook earlier to compare both mixes."}
      </p>}
      <div className="hook-compare-deck">
        <button type="button" disabled={!state} aria-label={engaged ? "Pause comparison" : "Play comparison"}
          onClick={() => {
            if (engaged) {
              originalRequest.current = null;
              setWaiting(false);
              player.current.pause();
            } else player.current.togglePlay();
          }}>
          <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="currentColor">
            <path d={engaged ? "M5.5 4h3.3v12H5.5zm5.7 0h3.3v12h-3.3z" : "M5.5 3.6 16.6 10 5.5 16.4z"} />
          </svg>
        </button>
        <input type="range" min={start} max={stop} step="any" value={time} disabled={!state}
          aria-label="Comparison position" aria-valuetext={clock(time) + " of " + clock(stop)}
          onChange={event => {
            const next = event.currentTarget.valueAsNumber;
            if (originalRequest.current) {
              originalRequest.current.time = next;
              if (next >= stop) originalRequest.current.playing = false;
            }
            player.current.seek(next);
          }} />
        <span aria-hidden="true">{clock(time)}</span>
      </div>
      <p role="status" className={error || state?.message ? "hook-compare-status" : "hook-compare-announcement"}>
        {error || state?.message || (showLoad ? loadMessage : "")}
      </p>
      <footer>
        <p>Save destination <strong>{revisedLabel}</strong></p>
        <button type="button" className="button secondary" onClick={close}>Back to editing</button>
      </footer>
    </dialog>
  );
}
