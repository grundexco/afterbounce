"use client";

import { Fragment, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatNoteTime, reviewQueue } from "../../lib/review-queue.mjs";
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

function noteByline(note) {
  const name = note.author?.trim();
  return name ? "By " + name : "Unknown reviewer";
}

function SheetNote({ entry, latest, onOpen, onAudition, onResolve, pending, error, titleId }) {
  const { track, mix, note } = entry;
  const source = ordinal(track, mix);
  const time = formatNoteTime(note.time);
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
          <span className="sheet-note-author" id={bodyId + "-author"}>{noteByline(note)}</span>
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
      <div className="sheet-note-actions">
        {earlier && Number.isFinite(note.time) && note.time >= 0 && note.time < latest.duration && (
          <button type="button" className="sheet-audition" aria-describedby={titleId + " " + bodyId}
            onClick={() => onAudition(note.time)}>
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M3 1.5v9L10 6z" /></svg>
            Hear latest at {time}
          </button>
        )}
        {onResolve && (
          <button type="button" className="sheet-resolve" id={"sheet-resolve-" + note.id}
            aria-disabled={!!pending} aria-label={"Resolve note at " + time + " on " + source}
            aria-describedby={bodyId + "-author " + bodyId} onClick={event => onResolve(entry, true, event.currentTarget)}>
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
              <circle cx="8" cy="8" r="6.3" /><path d="m4.8 8 2.1 2.1 4-4.2" />
            </svg>
            {pending === note.id ? "Resolving…" : "Resolve"}
          </button>
        )}
      </div>
      {error && <p className="sheet-write-error" role="alert">{error}</p>}
    </div>
  );
}

function ResolvedExcerpt({ body, id }) {
  const [expanded, setExpanded] = useState(false);
  const characters = Array.from(body);
  const long = characters.length > 160;
  const excerpt = long && !expanded
    ? characters.slice(0, 100).join("").trimEnd() + "…"
    : body;
  return (
    <>
      <span className="sheet-resolution-excerpt" id={id}>{excerpt}</span>
      {long && (
        <button type="button" className="sheet-note-disclosure" aria-expanded={expanded} aria-controls={id}
          onClick={() => setExpanded(!expanded)}>{expanded ? "Show less" : "Read full note"}</button>
      )}
    </>
  );
}

function TrackFeedback({ id, titleId, track, latest, notes, compact, expanded, returnNoteId, onOpen, onAudition, onSetNoteResolved }) {
  const [moreOpen, setMoreOpen] = useState(() => !!returnNoteId && notes.slice(1).some(({ note }) => note.id === returnNoteId));
  const [recent, setRecent] = useState(null);
  const [pending, setPending] = useState(null);
  const [failure, setFailure] = useState(null);
  const returnFocus = useRef(null);
  const undoButton = useRef(null);
  const previousMix = recent && track.versions.find(mix => mix.id === recent.mixId);
  const previousNote = previousMix?.comments.find(note => note.id === recent.noteId && note.resolved);
  const visible = !compact || (expanded && (notes.length > 0 || !!previousNote));

  useLayoutEffect(() => {
    // If a different session reopened or removed this note, its next resolution belongs to that session.
    if (recent && !pending && !previousNote) {
      setRecent(null);
      returnFocus.current = null;
      return;
    }
    const target = returnFocus.current;
    if (!target) return;
    const button = target.undo ? undoButton.current : document.getElementById("sheet-resolve-" + target.noteId);
    if (button?.getClientRects().length) {
      button.focus();
      returnFocus.current = null;
    }
  }, [recent, previousNote, notes, moreOpen, pending]);

  async function setResolved(entry, resolved, trigger) {
    if (pending) return;
    trigger.focus({ preventScroll: true });
    const noteId = entry.note.id;
    const index = notes.findIndex(row => row.note.id === noteId);
    setFailure(null);
    setPending(noteId);
    try {
      await onSetNoteResolved(entry, resolved);
      // A slow request must leave someone who tabbed away on their chosen control.
      if (document.activeElement === trigger || (!trigger.isConnected && document.activeElement === document.body)) {
        returnFocus.current = { undo: resolved, noteId };
      }
      if (!resolved && recent.index > 0) setMoreOpen(true);
      setRecent(resolved ? { noteId, mixId: entry.mix.id, index } : null);
    } catch (error) {
      setFailure({ noteId, message: error.message || (resolved ? "Couldn’t resolve this note. Try again." : "Couldn’t reopen this note. Try Undo again.") });
    } finally {
      setPending(null);
    }
  }

  const receiptIndex = previousNote ? Math.min(recent.index, notes.length) : -1;
  const receiptTime = previousNote && formatNoteTime(previousNote.time);
  const receipt = previousNote && (
    <div className="sheet-resolution">
      <div className="sheet-resolution-text">
        <div className="sheet-resolution-heading" role="status">
          <strong>Resolved · {ordinal(track, previousMix)} at {receiptTime}</strong>
          <span className="sheet-note-author" id={id + "-resolved-author"}>{noteByline(previousNote)}</span>
        </div>
        <ResolvedExcerpt key={previousNote.id} body={previousNote.body} id={id + "-resolved-body"} />
      </div>
      <button type="button" className="sheet-undo" ref={undoButton}
        aria-label={"Undo resolution of note at " + receiptTime + " on " + ordinal(track, previousMix)}
        aria-describedby={id + "-resolved-author " + id + "-resolved-body"} aria-disabled={!!pending}
        onClick={event => setResolved({ track, mix: previousMix, note: previousNote }, false, event.currentTarget)}>
        {pending === previousNote.id ? "Undoing…" : "Undo"}
      </button>
      {failure?.noteId === previousNote.id && <p className="sheet-write-error" role="alert">{failure.message}</p>}
    </div>
  );
  function renderNote(entry, index) {
    return (
      <Fragment key={entry.note.id}>
        <SheetNote entry={entry} latest={latest} titleId={titleId} onOpen={onOpen} onAudition={onAudition}
          onResolve={onSetNoteResolved && setResolved} pending={pending}
          error={failure?.noteId === entry.note.id ? failure.message : ""} />
        {receiptIndex === index + 1 && receipt}
      </Fragment>
    );
  }
  const remaining = notes.length - 1;
  return (
    <div className="sheet-feedback" id={id} hidden={!visible}>
      <span className={"sheet-label" + (notes.length ? " sheet-has-notes" : "")}>
        {notes.length ? notes.length + (notes.length === 1 ? " open note" : " open notes") : "No open notes"}
      </span>
      {visible && receiptIndex === 0 && receipt}
      {visible && notes.length > 0 && renderNote(notes[0], 0)}
      {visible && remaining > 0 && (
        <details className="sheet-more-notes" open={moreOpen} onToggle={event => setMoreOpen(event.currentTarget.open)}>
          <summary>{remaining} more {remaining === 1 ? "note" : "notes"}</summary>
          {moreOpen && notes.slice(1).map((entry, i) => renderNote(entry, i + 1))}
        </details>
      )}
    </div>
  );
}

function TrackChannel({ track, project, renderCover, onOpenMix, onOpenNote, onSetNoteResolved, returnNoteId, restoredPlayer, compact }) {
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
  const facts = [project?.name, latest.bpm && latest.bpm + " BPM", latest.musical_key, track.share_token && "Shared"].filter(Boolean);
  const noteCount = notes.length + (notes.length === 1 ? " open note" : " open notes");
  const feedback = <TrackFeedback key="feedback" id={feedbackId} titleId={titleId} track={track} latest={latest} notes={notes}
    compact={compact} expanded={expanded} returnNoteId={returnNoteId} onOpen={onOpenNote}
    onSetNoteResolved={onSetNoteResolved} onAudition={seconds => player.current?.playFrom(seconds)} />;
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
        <TrackSheetPlayer track={track} version={latest} playerRef={player} libraryControls showTimeline={!compact || expanded} />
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

export default function ProducerTrackSheet({ layout = "sheet", tracks, projects, guest, renderCover, onOpenMix, onOpenNote, onSetNoteResolved, returnNoteId, playbackRef, restoredPreview }) {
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
            renderCover={renderCover} onOpenMix={onOpenMix} onOpenNote={onOpenNote} onSetNoteResolved={onSetNoteResolved} returnNoteId={returnNoteId} />
        ))}
      </ul>
    </TrackSheetPlayback>
  );
}
