"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatCueTime, reviewQueue } from "../../lib/review-queue.mjs";
import { TrackSheetPlayback, TrackSheetPlayer } from "./track-sheet-player";
import "./producer-track-sheet.css";

export function TrackLayoutPicker({ layout, onChange }) {
  const group = useId();
  return (
    <fieldset className="track-layout-picker">
      <legend className="review-sr-only">Library view</legend>
      {["sheet", "list"].map(value => (
        <label key={value}>
          <input type="radio" name={group} value={value} checked={layout === value}
            onChange={() => onChange(value)} />
          <span>Track {value}</span>
        </label>
      ))}
    </fieldset>
  );
}

function ordinal(track, mix) {
  return "Mix " + (track.versions.length - track.versions.indexOf(mix));
}

function SheetNote({ entry, latest, onOpen, onAudition, titleId }) {
  const { track, mix, note } = entry;
  const source = ordinal(track, mix);
  const time = formatCueTime(note.time);
  const earlier = mix.id !== latest.id;
  const bodyId = useId();
  const [expanded, setExpanded] = useState(false);
  const characters = Array.from(note.body);
  const long = characters.length > 360;
  const visibleBody = long && !expanded
    ? characters.slice(0, 280).join("").replace(/\s+\S{0,32}$/u, "").trimEnd() + "…"
    : note.body;
  return (
    <div className="sheet-note-group">
      <button type="button" className="sheet-note" id={"sheet-note-" + note.id} onClick={() => onOpen(entry)}>
        <span className="sheet-note-context">
          <span className="sheet-note-cue"><span className="review-sr-only">Open note at </span>{time}</span>
          <span className="sheet-note-source">{source} · {earlier ? "Earlier recording" : "Latest"}</span>
        </span>
        <span className="sheet-note-body" id={bodyId}>{visibleBody}</span>
        <span className="sheet-note-arrow" aria-hidden="true">↗</span>
      </button>
      {long && (
        <button type="button" className="sheet-note-disclosure" aria-expanded={expanded} aria-controls={bodyId}
          aria-describedby={titleId} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show less" : "Read full note"}<span className="review-sr-only"> at {time}</span>
        </button>
      )}
      {earlier && Number.isFinite(note.time) && note.time >= 0 && note.time < latest.duration && (
        <button type="button" className="sheet-audition" aria-describedby={titleId + " " + bodyId}
          onClick={() => onAudition(note.time)}>
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M3 1.5v9L10 6z" /></svg>
          Hear latest at {time}
        </button>
      )}
    </div>
  );
}

function MoreNotes({ notes, renderNote, returnNoteId }) {
  const [open, setOpen] = useState(() => !!returnNoteId && notes.slice(1).some(({ note }) => note.id === returnNoteId));
  const remaining = notes.length - 1;
  return (
    <details className="sheet-more-notes" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{remaining} more {remaining === 1 ? "note" : "notes"}</summary>
      {open && notes.slice(1).map(renderNote)}
    </details>
  );
}

function TrackChannel({ track, project, renderCover, onOpenMix, onOpenNote, returnNoteId, restoredPlayer, compact }) {
  const feedbackId = useId();
  const historyId = useId();
  const titleId = useId();
  const ownPlayer = useRef(null);
  const player = restoredPlayer || ownPlayer;
  const latest = track.versions.find((mix) => mix.id === track.current_version_id);
  const approved = track.versions.find((mix) => mix.id === track.approved_version_id);
  const notes = useMemo(() => reviewQueue([track]), [track]);
  const [expanded, setExpanded] = useState(() => compact && !!returnNoteId &&
    notes.some(({ note }) => note.id === returnNoteId));
  if (!latest) return null;
  const latestOrdinal = ordinal(track, latest);
  function renderNote(entry) {
    return <SheetNote key={entry.note.id} entry={entry} latest={latest} onOpen={onOpenNote} titleId={titleId}
      onAudition={(seconds) => player.current?.playFrom(seconds)} />;
  }
  const facts = [project?.name, latest.bpm && latest.bpm + " BPM", latest.musical_key, track.share_token && "Shared"].filter(Boolean);
  const noteCount = notes.length + (notes.length === 1 ? " open note" : " open notes");
  const showFeedback = !compact || (expanded && notes.length > 0);
  const feedback = (
    <div className="sheet-feedback" id={feedbackId} hidden={!showFeedback}>
      <span className={"sheet-label" + (notes.length ? " sheet-has-notes" : "")}>
        {notes.length ? noteCount : "No open notes"}
      </span>
      {showFeedback && notes.length > 0 && renderNote(notes[0])}
      {showFeedback && notes.length > 1 && <MoreNotes notes={notes} renderNote={renderNote} returnNoteId={returnNoteId} />}
    </div>
  );
  return (
    <li className="sheet-track" aria-labelledby={titleId}>
      <div className="sheet-identity">
        {renderCover(track)}
        <div className="sheet-title-block">
          <button type="button" className="sheet-open-track" id={"library-row-" + track.id} onClick={() => onOpenMix(track)}>
            <span className="review-sr-only">Open track </span><strong id={titleId}>{track.title}</strong>
          </button>
          {facts.length > 0 && <span className="sheet-facts">{facts.join(" · ")}</span>}
        </div>
      </div>

      <div className="sheet-monitor">
        <div className="sheet-source">
          <span className="sheet-label">Latest</span>
          <span className="sheet-source-id">{latestOrdinal}</span>
          {latest.label !== latestOrdinal && <span className="sheet-source-name" title={latest.label}>{latest.label}</span>}
        </div>
        <TrackSheetPlayer track={track} version={latest} playerRef={player} showTimeline={!compact || expanded} />
      </div>

      {!compact && feedback}

      <div className="sheet-versions">
        <button type="button" className="sheet-history-toggle" aria-controls={compact ? historyId + " " + feedbackId : historyId}
          aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span>{track.versions.length} {track.versions.length === 1 ? "mix" : "mixes"}</span>
          {compact && <>
            <span className="track-list-note-count"><span className="track-count-divider"> · </span>{noteCount}</span>
            <span className="review-sr-only"> for {track.title}</span>
          </>}
        </button>
        {approved && !compact && (
          <button type="button" className="sheet-approval" onClick={() => onOpenMix(track, approved.id)}>
            <span aria-hidden="true">✓</span><span><span className="review-sr-only">Open </span>Approved · {ordinal(track, approved)}</span>
          </button>
        )}
      </div>

      {compact && feedback}
      <ol role="list" className="sheet-history" id={historyId} aria-label={"Mix history for " + track.title} hidden={!expanded}>
        {expanded && track.versions.map((mix) => {
          const number = ordinal(track, mix);
          const states = [mix.id === latest.id && "Latest", mix.id === approved?.id && "Approved"].filter(Boolean);
          return (
            <li key={mix.id}>
              <button type="button" onClick={() => onOpenMix(track, mix.id)}>
                <span className="sheet-history-number"><span className="review-sr-only">Open </span>{number}</span>
                <span className="sheet-history-mix">{mix.label !== number ? mix.label : ""}
                  {mix.change_note && <small>{mix.change_note}</small>}
                </span>
                <span className="sheet-history-state">{states.join(" · ")}</span>
                <span aria-hidden="true">↗</span>
              </button>
            </li>
          );
        })}
      </ol>
    </li>
  );
}

export default function ProducerTrackSheet({ layout = "sheet", tracks, projects, guest, renderCover, onOpenMix, onOpenNote, returnNoteId, playbackRef, restoredPreview }) {
  const restoredPlayer = useRef(null);
  // A settings return is a single seek. Polls, filter changes and later mixes
  // must never restart a previous preview or interrupt a producer's new one.
  useLayoutEffect(() => {
    if (restoredPreview) restoredPlayer.current?.restorePaused(restoredPreview.time);
  }, [restoredPreview]);
  return (
    <TrackSheetPlayback guest={guest} playbackRef={playbackRef}>
      <ul role="list" className="producer-track-sheet" data-layout={layout} aria-label={"Producer track " + layout}>
        {tracks.map((track) => (
          <TrackChannel key={track.id} compact={layout === "list"} track={track} project={projects.find((p) => p.track_ids.includes(track.id))}
            restoredPlayer={restoredPreview?.trackId === track.id && restoredPreview.mixId === track.current_version_id ? restoredPlayer : null}
            renderCover={renderCover} onOpenMix={onOpenMix} onOpenNote={onOpenNote} returnNoteId={returnNoteId} />
        ))}
      </ul>
    </TrackSheetPlayback>
  );
}
