"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useGuestAudio } from "../../lib/guest-api";
import { mixCaption } from "../../lib/revision-brief.mjs";
import { ComparisonPlayer } from "../mix-comparison";

// The main player keeps its recording and clock while this audition owns its audio.
export default function CheckFeedback({ track, source, target, cue, guest, volume, onBack, onResolve }) {
  const blob = useGuestAudio(guest && source ? source.id : null);
  const heading = useRef(null), saving = useRef(false), back = useRef(null);
  const [pending, setPending] = useState(false), [error, setError] = useState("");
  useLayoutEffect(() => { heading.current?.focus(); }, []);
  async function resolve() {
    if (saving.current || !cue || cue.resolved) return;
    saving.current = true;
    setPending(true);
    setError("");
    const trigger = document.activeElement;
    try {
      await onResolve(source, cue);
      if (document.activeElement === trigger || document.activeElement === document.body) back.current?.focus();
    } catch { setError("Couldn’t save the note status. You can retry or return to the brief."); }
    finally { saving.current = false; setPending(false); }
  }
  const decision = source && cue && (
    <div className="brief-decision">
      <p role="status">{cue.resolved ? "Resolved on " : "Open note on "}{mixCaption(track, source)}</p>
      <div>
        <button type="button" ref={back} className="button secondary" onClick={onBack}>Back to brief</button>
        {!cue.resolved && <button type="button" className="button primary" disabled={pending}
          onClick={resolve}>{pending ? "Saving…" : "Resolve source note"}</button>}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
  return <section className="brief-check">
    <h3 ref={heading} tabIndex={-1}>Check feedback</h3>
    {source && target && cue ? <>
      <p className="brief-help">Hear the cue on A, then switch to B to check the revision.</p>
      {blob?.error ? <><p role="alert">The source audio could not be opened in this browser.</p>{decision}</> :
        <ComparisonPlayer track={track} version={source} choice={target} otherMixes={[target]}
          note={cue} initialTime={cue.time} sourceA={guest ? blob?.url : "/api/audio/" + source.id}
          volume={volume} guest={guest} showTimeline={false} afterTransport={decision} />}
    </> : <>
      <p role="status">This note or recording is no longer available.</p>
      <button type="button" ref={back} className="button secondary" onClick={onBack}>Back to brief</button>
    </>}
  </section>;
}
