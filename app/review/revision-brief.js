"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { briefFile, briefNotes, briefTarget, earlierBriefCue, mixCaption } from "../../lib/revision-brief.mjs";
import { formatNoteTime } from "../../lib/review-queue.mjs";
import CheckFeedback from "./check-feedback";

export default function RevisionBrief({ track, version, guest, volume, onCheck, onOpen, onResolve }) {
  const [source, setSource] = useState(version.id);
  const [notice, setNotice] = useState("");
  const mix = track.versions.find(v => v.id === source) || version;
  const notes = briefNotes(mix);
  const [check, setCheck] = useState(null);
  const origin = useRef(null), list = useRef(null), selector = useRef(null);
  const target = briefTarget(track, mix, version);
  const earlier = mix.id === version.id ? earlierBriefCue(track, mix) : null;
  useLayoutEffect(() => {
    if (check || !origin.current) return;
    const button = Array.from(list.current?.querySelectorAll("[data-check-cue]") || [])
      .find(el => el.dataset.checkCue === origin.current);
    (button || selector.current)?.focus();
    origin.current = null;
  }, [check]);
  function begin(sourceMix, cue, revision) {
    onCheck();
    origin.current = cue.id;
    setCheck({source:sourceMix.id, cue:cue.id, target:revision.id});
  }
  function download(labels) {
    const file = briefFile(track, mix, labels);
    const url = URL.createObjectURL(new Blob([file.text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Prepared " + file.name);
  }
  if (check) {
    const a = track.versions.find(v => v.id === check.source);
    const b = track.versions.find(v => v.id === check.target);
    return <CheckFeedback track={track} source={a} target={b} cue={a?.comments.find(c => c.id === check.cue)}
      guest={guest} volume={volume} onResolve={onResolve} onBack={() => setCheck(null)} />;
  }
  return <div className="revision-brief" ref={list}>
    <p className="brief-intro">Take open notes into your next session. Each brief follows one recording of <strong>{track.title}</strong>.</p>
    <label className="brief-source">Source recording
      <select ref={selector} value={mix.id} onChange={e => { setSource(e.target.value); setNotice(""); }}>
        {track.versions.map(v => <option key={v.id} value={v.id}>{mixCaption(track, v)} · {briefNotes(v).length} open</option>)}
      </select>
    </label>
    {earlier && <section className="brief-earlier" aria-label="Earlier feedback">
      <small>Earlier feedback · {mixCaption(track, earlier.source)}</small>
      <p><time>{formatNoteTime(earlier.cue.time)}</time> {earlier.cue.body}</p>
      <button type="button" data-check-cue={earlier.cue.id} className="button secondary"
        onClick={() => begin(earlier.source, earlier.cue, version)}>Check against {mixCaption(track, version)}</button>
    </section>}
    <div className="brief-rule"><strong>{notes.length} open {notes.length === 1 ? "note" : "notes"}</strong><span>In playback order</span></div>
    {notes.length ? <ol className="brief-cues">
      {notes.map(note => <li key={note.id}><button type="button" onClick={() => onOpen(mix, note)}>
        <time>{formatNoteTime(note.time)}</time><span><small>{note.author}</small>{note.body}</span>
        <span aria-hidden="true">↗</span></button>
        {target && <button className="brief-list-compare" type="button" data-check-cue={note.id}
          aria-label={"Check " + formatNoteTime(note.time) + " against " + mixCaption(track, target)}
          onClick={() => begin(mix, note, target)}>Check against {mixCaption(track, target)}</button>}
      </li>)}
    </ol> : <p className="brief-empty">No open notes on this recording. Choose another mix or add a timestamped note in the player.</p>}
    <div className="brief-exports">
      <button className="button primary" disabled={!notes.length} onClick={() => download(false)}>Download checklist</button>
      <button className="button secondary" disabled={!notes.length} onClick={() => download(true)}>Export Audacity labels</button>
    </div>
    <p className="brief-help">In Audacity, open this recording and choose File → Import → Labels to place the notes on its timeline.</p>
    <span className="review-sr-only" role="status">{notice}</span>
  </div>;
}
