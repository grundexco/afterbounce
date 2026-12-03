"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { groupTimelineComments, markerSize, playbackComment } from "../../lib/timeline-comments.mjs";
import "./timeline-comments.css";

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
}

function excerpt(body) {
  const text = Array.from(body);
  return text.length > 200 ? text.slice(0, 199).join("").trimEnd() + "…" : body;
}

// The button needs room for a finger. Its leader still touches the waveform at
// each original timestamp, even when labels move inward or merge on a phone.
function cueLeader(group, width, duration) {
  const center = Math.min(width, markerSize) / 2;
  const start = group.x - center;
  const ticks = Array.from(new Set(group.notes.map(note =>
    Math.max(0.5, Math.min(width - 0.5, width * note.time / duration)) - start
  )));
  const left = Math.min(center, ticks[0]);
  const right = Math.max(center, ticks.at(-1));
  return ticks.map(x => `M${x} 0V5.5`).join(" ") +
    ` M${left} 5.5H${right} M${center} 5.5V12`;
}

export default function TimelineComments({ comments, duration, playbackTime, activeNoteId, onSelect, formatTime, browsable = false, sourceLabel }) {
  const region = useRef(null);
  const rail = useRef(null);
  const panel = useRef(null);
  const browseButton = useRef(null);
  const focusNote = useRef(null);
  const resizingMarker = useRef(null);
  const [width, setWidth] = useState(0);
  const [openId, setOpenId] = useState(null);
  const [browseAll, setBrowseAll] = useState(false);
  const [hoverOnly, setHoverOnly] = useState(false);
  const previewId = useId();
  const hasNotes = comments.length > 0;
  const sourceSuffix = sourceLabel ? ` on ${sourceLabel}` : "";
  const noteNoun = comments.length === 1 ? "note" : "notes";
  const groups = useMemo(() => groupTimelineComments(comments, duration, width), [comments, duration, width]);
  const openGroup = !browseAll && openId && groups.find(group => group.notes.some(note => note.id === openId));

  const previewNotes = useMemo(() => browseAll ? groups.flatMap(group => group.notes) : openGroup?.notes, [browseAll, groups, openGroup]);
  const cue = previewNotes ? null : playbackComment(groups, playbackTime);
  const caption = cue && cue.note.id !== activeNoteId ? cue : null;

  useLayoutEffect(() => {
    const el = rail.current;
    if (!el) return;
    let lastWidth;
    const measure = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth === lastWidth) return;
      lastWidth = nextWidth;
      const focused = document.activeElement;
      resizingMarker.current = focused?.parentElement === el ? focused : null;
      setWidth(nextWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNotes]);

  useLayoutEffect(() => {
    const previous = resizingMarker.current;
    resizingMarker.current = null;
    // A narrower lane can merge the focused marker into an earlier one. A
    // pointer click or Tab to another control during resize takes precedence.
    if (!previous || previous.isConnected || document.activeElement !== document.body) return;
    const index = groups.findIndex(group => group.notes.some(note => note.id === previous.dataset.markerCue));
    rail.current?.children[index]?.focus({ preventScroll: true });
    if (previous.getAttribute("aria-expanded") === "false") setOpenId(null);
  }, [groups]);

  useLayoutEffect(() => {
    if (!focusNote.current || !previewNotes?.length) return;
    const rows = panel.current.querySelectorAll("button[data-cue]");
    const row = Array.from(rows).find(button => button.dataset.cue === focusNote.current);
    focusNote.current = null;
    (row || rows[0])?.focus();
  }, [previewNotes]);

  useEffect(() => {
    if (!openId && !browseAll) return;
    const outside = event => {
      if (!region.current?.contains(event.target)) {
        setOpenId(null);
        setBrowseAll(false);
      }
    };
    // Finish activating the outside control before the in-flow preview collapses.
    document.addEventListener("click", outside);
    return () => document.removeEventListener("click", outside);
  }, [openId, browseAll]);

  function openList(group) {
    setHoverOnly(false);
    const first = group.notes[0];
    if (openGroup === group) panel.current?.querySelector("button[data-cue]")?.focus();
    else {
      focusNote.current = first.id;
      setOpenId(first.id);
    }
  }
  function close() {
    if (browseAll) browseButton.current?.focus();
    else rail.current?.querySelector('[aria-expanded="true"]')?.focus();
    setBrowseAll(false);
    setOpenId(null);
  }
  function markerKeys(event, index) {
    let target;
    switch (event.key) {
      case "ArrowLeft": target = Math.max(0, index - 1); break;
      case "ArrowRight": target = Math.min(groups.length - 1, index + 1); break;
      case "Home": target = 0; break;
      case "End": target = groups.length - 1; break;
      case "ArrowDown":
        event.preventDefault();
        openList(groups[index]);
        return;
      default: return;
    }
    event.preventDefault();
    rail.current.children[target]?.focus();
  }

  if (!hasNotes) return null;
  return (
    <section className="timeline-notes" aria-label={"Timeline comments" + sourceSuffix} ref={region}
      onPointerLeave={event => {
        if (event.pointerType === "mouse" && hoverOnly) setOpenId(null);
      }}
      onFocus={() => setHoverOnly(false)}
      onKeyDown={event => {
        if (event.key === "Escape" && previewNotes) {
          event.preventDefault();
          close();
        }
      }}>
      <div className="timeline-note-rail" ref={rail}>
        {groups.map((group, index) => {
          const first = group.notes[0], count = group.notes.length;
          const expanded = group === openGroup;
          const badge = count > 1 ? count : initials(first.author);
          return (
            <button key={first.id} className="timeline-marker" type="button" style={{ left: group.x }}
              aria-label={count === 1 ? `${badge} · Hear ${first.author}’s note at ${formatTime(first.time)}` :
                `${count} timeline notes near ${formatTime(first.time)}`}
              data-marker-cue={first.id} data-cluster={count > 1 || undefined} data-at-playhead={caption?.group === group || undefined}
              aria-expanded={expanded || false} aria-controls={expanded ? previewId : undefined}
              aria-current={group.notes.some(note => note.id === activeNoteId) || undefined}
              onPointerEnter={event => {
                if (event.pointerType === "mouse" && !browseAll && !panel.current?.contains(document.activeElement)) {
                  setHoverOnly(!region.current.contains(document.activeElement));
                  setOpenId(first.id);
                }
              }}
              onFocus={() => { setBrowseAll(false); setOpenId(first.id); }}
              onKeyDown={event => markerKeys(event, index)}
              onClick={event => {
                setBrowseAll(false);
                if (count > 1) openList(group);
                else { setOpenId(first.id); onSelect(first, event.currentTarget); }
              }}>
              <svg className="timeline-cue-leader" aria-hidden="true" focusable="false">
                <path d={cueLeader(group, width, duration)} />
              </svg>
              <span aria-hidden="true">{badge}</span>
            </button>
          );
        })}
        {caption && (
          <div className="timeline-caption" role="note" aria-label="Comment at playhead"
            style={{ "--cue-position": (100 * caption.group.x / width) + "%" }}>
            <div className="timeline-caption-source">
              <time dateTime={`PT${caption.note.time}S`}>{formatTime(caption.note.time)}</time>
              <strong>{caption.note.author}</strong>
              {caption.count > 1 && <span aria-label={caption.count - 1 + " more at this time"}>+{caption.count - 1}</span>}
            </div>
            <span className="timeline-caption-body">{excerpt(caption.note.body)}</span>
          </div>
        )}
      </div>
      {browsable && (
        <button type="button" className="timeline-browse" ref={browseButton}
          aria-expanded={browseAll} aria-controls={browseAll ? previewId : undefined}
          onClick={() => {
            setOpenId(null);
            setHoverOnly(false);
            focusNote.current = browseAll ? null : (caption?.note.id ?? activeNoteId ?? groups[0]?.notes[0]?.id);
            setBrowseAll(!browseAll);
          }}>
          <span>{browseAll ? "Hide" : "Browse"} {comments.length} {sourceLabel ? noteNoun + sourceSuffix : "timeline " + noteNoun}</span>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {previewNotes && (
        <div id={previewId} className="timeline-preview" data-hover-only={hoverOnly || undefined} ref={panel}>
          {!browseAll && <div className="timeline-preview-head">
            <strong>{previewNotes.length === 1 ? "Timeline note" : previewNotes.length + " timeline notes"}</strong>
            <button type="button" className="timeline-close" onClick={close} aria-label="Close timeline notes">×</button>
          </div>}
          <ul className="timeline-preview-list" aria-label={browseAll ? "All notes on " + (sourceLabel || "this mix") : undefined} onKeyDown={event => {
            const rows = Array.from(event.currentTarget.querySelectorAll("button[data-cue]"));
            const index = rows.indexOf(event.target);
            if (index < 0) return;
            let next;
            switch (event.key) {
              case "ArrowDown": next = Math.min(index + 1, rows.length - 1); break;
              case "ArrowUp": next = Math.max(index - 1, 0); break;
              case "Home": next = 0; break;
              case "End": next = rows.length - 1; break;
              default: return;
            }
            event.preventDefault();
            rows[next].focus();
          }}>
            {previewNotes.map(note => (
              <li key={note.id}>
                <button type="button" data-cue={note.id} className="timeline-replay"
                  aria-current={note.id === activeNoteId || undefined}
                  onFocus={() => { if (!browseAll) setOpenId(note.id); }}
                  onClick={() => onSelect(note, browseAll ? browseButton.current : rail.current?.querySelector('[aria-expanded="true"]'))}>
                  <time dateTime={`PT${note.time}S`}>
                    <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor" aria-hidden="true"><path d="M1 1v10l8-5z" /></svg>
                    <span className="review-sr-only">Play from </span>{formatTime(note.time)}
                  </time>
                  <span><strong>{note.author}{note.resolved ? " · Resolved" : ""}</strong><span className="timeline-excerpt">{browseAll ? note.body : excerpt(note.body)}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
