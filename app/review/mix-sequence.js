import { useLayoutEffect, useRef } from "react";
import { feedbackMixLabel } from "../../lib/review-queue.mjs";

export default function MixSequence({ track, version, shared, review, onChoose }) {
  const strip = useRef(null);
  useLayoutEffect(() => {
    const list = strip.current;
    const target = list?.querySelector('[aria-pressed="true"]');
    if (!target) return;
    const left = target.getBoundingClientRect().left - list.getBoundingClientRect().left;
    if (left < 0) list.scrollLeft += left - 2;
    else if (left + target.offsetWidth > list.clientWidth)
      list.scrollLeft += left + target.offsetWidth - list.clientWidth + 2;
  }, [version.id]);
  const mixes = [...track.versions].reverse();
  return <div className="mix-sequence" role="group" aria-label="Mix history">
    <div className="sequence-caption"><strong>Mix history</strong><span>{review ? "Switch at the playhead" : mixes.length + (mixes.length === 1 ? " recording" : " recordings")}</span></div>
    <div className="sequence-rows" data-short={mixes.length <= 4 || undefined} ref={strip}>{mixes.map((v, i) => {
      const count = shared ? v.comments.length : v.comments.filter(n => !n.resolved).length;
      return <button type="button" key={v.id} aria-pressed={v.id === version.id}
        onClick={() => onChoose(v.id)}>
        <span className="take-no" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
        <span className="take-lines"><strong>{feedbackMixLabel(track.versions, v)}</strong>
          <small>{review ? (v.id === version.id ? "Selected · " : "") : v.id === track.current_version_id && "Latest · "}{v.id === track.approved_version_id && "Approved · "}
            {count}{shared ? count === 1 ? " note" : " notes" : " open"}</small></span>
      </button>;
    })}</div>
  </div>;
}
