"use client";
import {useLayoutEffect, useRef} from "react";
import {auditionLooks} from "../../lib/look-audition.mjs";
import {preciseTime} from "../../lib/hook-range";

export default function LookAudition({session, canvas, choice, onChoose, onFinish, playing, play, replay,
  time, volume, setVolume, animate, error, lookName, settings, changed}) {
  const dialog = useRef(null), title = useRef(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    title.current.focus({preventScroll:true});
    return () => el.close();
  }, []);
  return <dialog className="look-audition" ref={dialog} aria-labelledby="audition-title"
    onCancel={event => { event.preventDefault(); onFinish(false); }}>
    <header>
      <div><small>VISUALIZER STUDIO</small><h2 id="audition-title" tabIndex={-1} ref={title}>Audition looks</h2></div>
      <button type="button" aria-label="Cancel audition" className="audition-close" onClick={() => onFinish(false)}>×</button>
    </header>
    <p className="look-range">Same passage for every look · {preciseTime(session.start)}–{preciseTime(session.end)}</p>
    <div className="look-workbench">
      <div className="look-monitor"><canvas ref={canvas} role="img" aria-label={lookName + " passage preview"} /></div>
      <div className="look-options">
        <div className="look-choices" role="group" aria-label="Look to audition">
          {[["current", "Your look"], ...Object.entries(auditionLooks).map(([key, look]) => [key, look.name])].map(([id,name]) =>
            <button type="button" key={id} aria-pressed={choice === id} onClick={() => onChoose(id)}>{name}</button>)}
        </div>
        <p className="look-detail" role="status">{auditionLooks[choice]?.detail || "Your settings before this audition."}
          <span className="look-specs">{settings.palette} · {settings.response || "classic"} · {Math.round(settings.intensity*100)}% intensity</span></p>
        <div className="look-transport">
          <button type="button" className="button secondary" onClick={play}>{playing ? "Pause passage" : "Play passage"}</button>
          <button type="button" className="text-button" onClick={replay}>From start</button>
          <time>{preciseTime(time)}</time>
        </div>
        <label className="look-volume">Volume<input aria-label="Passage volume" type="range" min="0" max="1" step=".05" value={volume} onChange={e => setVolume(Number(e.target.value))}/></label>
        {!animate && <p className="look-detail">Motion preview is off. Audio still plays.</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
    <footer>
      <button type="button" className="button secondary" onClick={() => onFinish(false)}>Cancel</button>
      <button type="button" className="button primary" disabled={!changed} onClick={() => onFinish(true)}>Use this look</button>
    </footer>
  </dialog>;
}
