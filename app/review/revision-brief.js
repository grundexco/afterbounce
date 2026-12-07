"use client";

import { useState } from "react";
import { briefFile, briefNotes, mixCaption } from "../../lib/revision-brief.mjs";
import { formatNoteTime } from "../../lib/review-queue.mjs";

export default function RevisionBrief({ track, version, onOpen }) {
  const [source, setSource] = useState(version.id);
  const [notice, setNotice] = useState("");
  const mix = track.versions.find(v => v.id === source) || version;
  const notes = briefNotes(mix);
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
  return <div className="revision-brief">
    <p className="brief-intro">Take open notes into your next session. Each brief follows one recording of <strong>{track.title}</strong>.</p>
    <label className="brief-source">Source recording
      <select value={mix.id} onChange={e => { setSource(e.target.value); setNotice(""); }}>
        {track.versions.map(v => <option key={v.id} value={v.id}>{mixCaption(track, v)} · {briefNotes(v).length} open</option>)}
      </select>
    </label>
    <div className="brief-rule"><strong>{notes.length} open {notes.length === 1 ? "note" : "notes"}</strong><span>In playback order</span></div>
    {notes.length ? <ol className="brief-cues">
      {notes.map(note => <li key={note.id}><button type="button" onClick={() => onOpen(mix, note)}>
        <time>{formatNoteTime(note.time)}</time><span><small>{note.author}</small>{note.body}</span>
        <span aria-hidden="true">↗</span></button></li>)}
    </ol> : <p className="brief-empty">No open notes on this recording. Choose another mix or add a timestamped note in the player.</p>}
    <div className="brief-exports">
      <button className="button primary" disabled={!notes.length} onClick={() => download(false)}>Download checklist</button>
      <button className="button secondary" disabled={!notes.length} onClick={() => download(true)}>Export Audacity labels</button>
    </div>
    <p className="brief-help">In Audacity, open this recording and choose File → Import → Labels to place the notes on its timeline.</p>
    <span className="review-sr-only" role="status">{notice}</span>
  </div>;
}
