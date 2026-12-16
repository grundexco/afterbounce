"use client";

import { useEffect, useRef, useState } from "react";
import { useGuestAudioReader } from "../lib/guest-api";
import { createMixComparison } from "../lib/mix-comparison.mjs";
import { preciseTime } from "../lib/hook-range";
import { formatNoteTime } from "../lib/review-queue.mjs";
import WaveformSeek from "./library/waveform-seek";
import TimelineComments from "./share/timeline-comments";
import "./mix-comparison.css";

function numberOf(versions, mix) {
  return "Mix " + (versions.length - versions.findIndex(item => item.id === mix.id));
}

export default function MixComparison({ Dialog, track, version, entry, sourceA, volume, guest, onClose }) {
  const [bId, setBId] = useState(entry.targetId);
  const otherMixes = track?.versions.filter(item => item.id !== entry.sourceId) || [];
  const choice = otherMixes.find(item => item.id === bId);
  // An open comparison owns its two source IDs across library refreshes.
  return (
    <Dialog title="Compare mixes" onClose={onClose}>
      {version?.id === entry.sourceId && choice ? (
        <ComparisonPlayer track={track} version={version} choice={choice} otherMixes={otherMixes}
          onChoose={setBId} note={entry.note} initialTime={entry.note?.time ?? entry.returnTime}
          sourceA={sourceA} volume={volume} guest={guest} />
      ) : <p role="status">A recording in this comparison is no longer available. Close to return to the track.</p>}
    </Dialog>
  );
}

export function ComparisonPlayer({ track, version, choice, otherMixes, onChoose, note, initialTime, sourceA, volume, guest, showTimeline = true, afterTransport = null }) {
  const readGuestAudio = useGuestAudioReader();
  const [loadedId, setLoadedId] = useState(null);
  const [sourceError, setSourceError] = useState("");
  const [state, setState] = useState({ side: "a", time: initialTime, playing: false, matchState: "off" });
  const audio = useRef(null);
  const player = useRef(null);
  const ownedUrl = useRef(null);
  const beforeShorterMix = useRef(null);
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
      const blob = guest ? await readGuestAudio(targetId) : null;
      if (cancelled) return;
      const previousUrl = ownedUrl.current;
      ownedUrl.current = blob ? URL.createObjectURL(blob) : null;
      const b = { id: targetId, duration: targetDuration, url: ownedUrl.current || choice.url || "/api/audio/" + targetId };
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
  }, [sourceA, aId, aDuration, targetId, targetDuration, guest, initialTime, volume, readGuestAudio]);

  const b = otherMixes.find(item => item.id === loadedId) || choice;
  const active = state.side === "a" ? version : b;
  const ready = loadedId === targetId && !!player.current;
  const position = Math.min(state.time, active.duration);
  const engaged = state.playing || state.loading;
  const parkedAtEnd = note && !engaged && active.duration - position <= 0.000001;
  const shorterThanNote = note && b.duration < note.time;
  const describeEnd = parkedAtEnd && (state.side === "a" || !shorterThanNote);

  function switchSide(side) {
    if (side === state.side) return;
    if (note && side === "b") {
      // Preserve the real A clock if moving to B will clamp it to B's end.
      const clock = audio.current.readyState ? audio.current.currentTime : position;
      beforeShorterMix.current = clock > b.duration ? clock : null;
    }
    player.current.switchTo(side);
    if (side === "a" && beforeShorterMix.current !== null) {
      player.current.seek(beforeShorterMix.current);
      beforeShorterMix.current = null;
    }
  }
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
      <div className="audition" data-match-state={state.matchState}>
        <audio hidden ref={audio} preload="none" crossOrigin="anonymous" />
        <p className="audition-track">{track.title}</p>
        {note && (
          <div className="audition-note" role="group" aria-label="Comparison note">
            <span><time>{formatNoteTime(note.time)}</time> · {note.author} · {numberOf(track.versions, version)}</span>
            <p>{note.body}</p>
          </div>
        )}
        <div className="audition-sides" role="group" aria-label="Audition source">
          {Object.entries(names).map(([side, mix]) => {
            const letter = side.toUpperCase(), number = numberOf(track.versions, mix);
            return (
              <button key={side} type="button" aria-pressed={state.side === side} disabled={!ready}
                onClick={() => switchSide(side)}>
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
        {!note && otherMixes.length > 1 && <label className="audition-choice">Comparison mix B
          <select value={targetId} onChange={event => onChoose(event.target.value)}>
            {otherMixes.map(mix => {
              const number = numberOf(track.versions, mix);
              return <option key={mix.id} value={mix.id}>
                {number}{mix.label !== number && " · " + mix.label}
              </option>;
            })}
          </select>
        </label>}
        {(shorterThanNote || parkedAtEnd) && (
          <p className="audition-limit" role="status">
            {shorterThanNote && `${numberOf(track.versions, b)} ends at ${formatNoteTime(b.duration)}, before this note at ${formatNoteTime(note.time)}. `}
            {describeEnd && `End of ${numberOf(track.versions, active)}. `}
            {parkedAtEnd && "Seek earlier to listen."}
          </p>
        )}
        <div className="sheet-player audition-player" data-phase={engaged ? "playing" : "paused"}
          style={{ "--sheet-progress": (position / active.duration * 100) + "%" }}>
          <button type="button" className="sheet-player-toggle" aria-label={engaged ? "Pause comparison" : "Play comparison"}
            disabled={!player.current || parkedAtEnd} onClick={() => player.current.togglePlay()}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d={engaged ? "M5.5 4h3.3v12H5.5zm5.7 0h3.3v12h-3.3z" : "M5.5 3.6 16.6 10 5.5 16.4z"} />
            </svg>
          </button>
          <WaveformSeek peaks={active.peaks} duration={active.duration} step={Math.min(.01, active.duration)}
            time={position} disabled={!player.current} label="Comparison position"
            onChange={event => {
              beforeShorterMix.current = null;
              player.current.seek(Number(event.currentTarget.value));
            }} />
          <span className="audition-clock" aria-hidden="true">{preciseTime(position)}</span>
          {showTimeline && ready && active.comments.length > 0 && (
            <TimelineComments key={active.id} comments={active.comments} duration={active.duration}
              playbackTime={position} formatTime={formatNoteTime} browsable
              sourceLabel={state.side.toUpperCase() + " · " + numberOf(track.versions, active)}
              onSelect={selected => {
                beforeShorterMix.current = null;
                player.current.playFrom(selected.time);
              }} />
          )}
        </div>
        {afterTransport}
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
  );
}
