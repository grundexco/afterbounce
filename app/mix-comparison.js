"use client";

import { useEffect, useRef, useState } from "react";
import { guestAudio } from "../lib/guest-library.mjs";
import { createMixComparison } from "../lib/mix-comparison.mjs";
import { preciseTime } from "../lib/hook-range";
import { formatNoteTime } from "../lib/review-queue.mjs";
import WaveformSeek from "./library/waveform-seek";
import TimelineComments from "./share/timeline-comments";
import "./mix-comparison.css";

function numberOf(versions, mix) {
  return "Mix " + (versions.length - versions.findIndex(item => item.id === mix.id));
}

export default function MixComparison({ Dialog, track, version, firstB, sourceA, initialTime, volume, guest, onClose }) {
  const [bId, setBId] = useState(firstB.id);
  const otherMixes = track.versions.filter(item => item.id !== version.id);
  const choice = otherMixes.find(item => item.id === bId) || otherMixes[0];
  const [loadedId, setLoadedId] = useState(null);
  const [sourceError, setSourceError] = useState("");
  const [state, setState] = useState({ side: "a", time: initialTime, playing: false, matchState: "off" });
  const audio = useRef(null);
  const player = useRef(null);
  const ownedUrl = useRef(null);
  const aId = version.id, aDuration = version.duration;
  const targetId = choice.id, targetDuration = choice.duration;

  useEffect(() => () => {
    player.current?.dispose();
    player.current = null;
    if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
    ownedUrl.current = null;
  }, []);

  useEffect(() => {
    if (!sourceA) return;
    let cancelled = false;
    setSourceError("");
    async function loadPair() {
      // Keep the outgoing guest URL valid until the transport takes the new source.
      const blob = guest ? await guestAudio(targetId) : null;
      if (cancelled) return;
      const previousUrl = ownedUrl.current;
      ownedUrl.current = blob ? URL.createObjectURL(blob) : null;
      const b = { id: targetId, duration: targetDuration, url: ownedUrl.current || "/api/audio/" + targetId };
      if (player.current) {
        player.current.setB(b);
      } else {
        player.current = createMixComparison(audio.current, {
          a: { id: aId, duration: aDuration, url: sourceA }, b,
          initialTime, volume, onChange: setState,
        });
      }
      if (previousUrl) URL.revokeObjectURL(previousUrl);
      setLoadedId(targetId);
    }
    loadPair().catch(() => {
      if (!cancelled) setSourceError("Couldn’t open this comparison mix. Choose another version or reopen the comparison.");
    });
    return () => { cancelled = true; };
  }, [sourceA, aId, aDuration, targetId, targetDuration, guest, initialTime, volume]);

  const b = otherMixes.find(item => item.id === loadedId) || choice;
  const active = state.side === "a" ? version : b;
  const ready = loadedId === targetId && !!player.current;
  const position = Math.min(state.time, active.duration);
  const engaged = state.playing || state.loading;
  let levelText = "Lower the louder mix to the quieter mix’s average level (RMS).";
  if (state.matchState === "measuring") levelText = "Measuring both recordings…";
  if (state.matchState === "ready") {
    const gain = Math.min(state.gainA, state.gainB);
    const reduction = (-20 * Math.log10(gain)).toFixed(1);
    levelText = Number(reduction) > 0
      ? (state.gainA < state.gainB ? "A" : "B") + " lowered by " + reduction + " dB."
      : "Both recordings have the same average level.";
  }
  const names = { a: version, b };
  const hasFeedback = version.comments.length > 0 || b.comments.length > 0;
  return (
    <Dialog title="Compare mixes" onClose={onClose}>
      <div className="audition" data-match-state={state.matchState}>
        <audio hidden ref={audio} preload="none" crossOrigin="anonymous" />
        <p className="audition-track">{track.title}</p>
        <div className="audition-sides" role="group" aria-label="Audition source">
          {Object.entries(names).map(([side, mix]) => {
            const letter = side.toUpperCase(), number = numberOf(track.versions, mix);
            return (
              <button key={side} type="button" aria-pressed={state.side === side} disabled={!ready}
                onClick={() => player.current.switchTo(side)}>
                <span className="audition-letter"><span className="review-sr-only">Listen to </span>{letter}</span>
                <span className="audition-source">
                  <span>{number}{mix.id === track.current_version_id && " · Latest"}
                    {hasFeedback && ` · ${mix.comments.length} ${mix.comments.length === 1 ? "note" : "notes"}`}
                  </span>
                  {mix.label !== number && <strong>{mix.label}</strong>}
                </span>
              </button>
            );
          })}
        </div>
        {otherMixes.length > 1 && <label className="audition-choice">Comparison mix B
          <select value={targetId} onChange={event => setBId(event.target.value)}>
            {otherMixes.map(mix => {
              const number = numberOf(track.versions, mix);
              return <option key={mix.id} value={mix.id}>
                {number}{mix.label !== number && " · " + mix.label}
              </option>;
            })}
          </select>
        </label>}
        <div className="sheet-player audition-player" data-phase={engaged ? "playing" : "paused"}
          style={{ "--sheet-progress": (position / active.duration * 100) + "%" }}>
          <button type="button" className="sheet-player-toggle" aria-label={engaged ? "Pause comparison" : "Play comparison"}
            disabled={!player.current} onClick={() => player.current.togglePlay()}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d={engaged ? "M5.5 4h3.3v12H5.5zm5.7 0h3.3v12h-3.3z" : "M5.5 3.6 16.6 10 5.5 16.4z"} />
            </svg>
          </button>
          <WaveformSeek peaks={active.peaks} duration={active.duration} step={Math.min(.01, active.duration)}
            time={position} disabled={!player.current} label="Comparison position"
            onChange={event => player.current.seek(Number(event.currentTarget.value))} />
          <span className="audition-clock" aria-hidden="true">{preciseTime(position)}</span>
          {ready && active.comments.length > 0 && (
            <TimelineComments key={active.id} comments={active.comments} duration={active.duration}
              playbackTime={position} formatTime={formatNoteTime} browsable
              sourceLabel={state.side.toUpperCase() + " · " + numberOf(track.versions, active)}
              onSelect={note => player.current.playFrom(note.time)} />
          )}
        </div>
        <label className="audition-match">
          <input type="checkbox" checked={state.matchState === "measuring" || state.matchState === "ready"}
            disabled={!ready} onChange={event => player.current.setMatching(event.target.checked)} />
          Match levels
        </label>
        <p className="audition-level" role="status">
          {state.matchMessage || levelText}
        </p>
        {(sourceError || state.message) && <p className="audition-error" role="status">{sourceError || state.message}</p>}
      </div>
    </Dialog>
  );
}
