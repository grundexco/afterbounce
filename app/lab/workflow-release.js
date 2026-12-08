"use client";
import { useEffect, useRef, useState } from "react";
import { savePNG, isSource, sampleLabels } from "./lab-core.mjs";
import {
  compareSlices,
  filmSlices,
  formats,
  hookWindow,
  matchGain,
  secondsLabel,
  snapshot,
  updateCampaign,
} from "./workflow-model.mjs";
import {
  Adjust,
  InsetChoice,
  Swatches,
  Thumb,
  lookName,
  printFrame,
  useLocalRows,
  useLoop,
} from "./workflow-shared";

const sourceChoices = Object.entries(sampleLabels).map(([value, name]) => ({ value, name }));
function SourceChoice({ config, player }) {
  return (
    <InsetChoice
      label="Mix"
      caption
      items={sourceChoices}
      value={config.source}
      render={(o) => (
        <span aria-hidden="true" className="wf-index">
          {sourceChoices.indexOf(o) + 1}
        </span>
      )}
      onChange={(source) => player.switchSource(source, player.time, player.playing)}
    />
  );
}

function MatchLevels({ config, player }) {
  const [match, setMatch] = useState(true);
  const trim = player.setTrim;
  useEffect(() => {
    if (!trim) return;
    trim(match ? matchGain(config.source) : 1);
    return () => trim(1);
  }, [match, config.source, trim]);
  return trim ? (
    <button type="button" aria-pressed={match} onClick={() => setMatch(!match)}>
      {match ? "Levels matched · −16 LUFS" : "Match listening levels"}
    </button>
  ) : null;
}

// Deliberately drive each scene from the media clock, so a buffering source never skips a cut.
function Sequence({ config, patch, player, shots, film = false }) {
  const [run, setRun] = useState(null);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const request = useRef(null);
  const latest = useRef(null);
  const epoch = useRef(0);
  const active = useRef(false);
  const stopCapture = useRef(null);
  useEffect(() => {
    latest.current = { player, patch, config };
  });
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      epoch.current++;
      request.current?.abort();
      stopCapture.current?.();
    };
  }, []);
  function stop(cancel = true) {
    epoch.current++;
    request.current?.abort();
    setPreparing(false);
    if (cancel) stopCapture.current?.();
    stopCapture.current = null;
    setBusy(false);
    setRun(null);
    player.pause();
  }
  async function start(index, one = false, record = false) {
    const token = ++epoch.current;
    const scene = shots[index],
      target = player.audioRef.current;
    if (!target) return;
    if (!one) {
      player.pause();
      setRun(null);
      setPreparing(true);
      player.setMessage("");
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      try {
        await player.prepareSources(
          shots.map((shot) => shot.source),
          controller.signal,
        );
      } catch {
        if (active.current && token === epoch.current) {
          controller.abort();
          setPreparing(false);
          player.setMessage("The mixes couldn’t load. Check your connection and try the edit again.");
        }
        return;
      }
      if (!active.current || token !== epoch.current) return;
      setPreparing(false);
      if (document.hidden) return;
    }
    const show = (shot) => {
      patch({ look: shot.look || config.look, shotLabel: shot.label });
      player.switchSource(shot.source, shot.start, true);
    };
    const current = { index, one, record, token, shots, started: false };
    setRun(current);
    show(scene);
    if (record) setBusy(true);
  }
  useEffect(() => {
    if (!run) return;
    const { index, shots: edit, token, one, record } = run;
    const shot = edit[index];
    const timer = setInterval(async () => {
      if (epoch.current !== token) return;
      const { player: p, patch: apply, config: c } = latest.current;
      const el = p.audioRef.current;
      if (!el || el.error || c.source !== shot.source) {
        if (stopCapture.current) stopCapture.current();
        stopCapture.current = null;
        setRun(null);
        setBusy(false);
        return;
      }
      if (el.paused && !el.ended) return;
      if (run.waiting) return;
      if (!run.started) {
        run.started = true;
        if (record && index === 0) {
          run.waiting = true;
          stopCapture.current = p.cancelRecording;
          const started = await p.recordClip(
            edit.reduce((sum, item) => sum + item.length, 0),
            film ? "Melody to master" : "Revision teaser",
            true,
          );
          if (epoch.current !== token || !active.current) return;
          run.waiting = false;
          if (!started) {
            stopCapture.current = null;
            setRun(null);
            setBusy(false);
            p.pause();
            return;
          }
        }
      }
      if (el.currentTime < shot.start + shot.length - 0.025 && !el.ended) return;
      if (one || index === edit.length - 1) {
        if (record) p.finishRecording();
        stopCapture.current = null;
        setRun(null);
        setBusy(false);
        p.pause();
        return;
      }
      const next = edit[index + 1];
      run.waiting = true;
      apply({ look: next.look || c.look, shotLabel: next.label });
      p.switchSource(next.source, next.start, true);
      setRun({ index: index + 1, shots: edit, one, record, token, started: false });
    }, 24);
    return () => clearInterval(timer);
  }, [run, film]);
  useEffect(() => {
    if (!player.recording && busy && run?.record && run.started && !run.waiting && stopCapture.current) {
      stopCapture.current = null;
      setRun(null);
      setBusy(false);
      player.pause();
    }
  }, [player.recording, busy, run, player.pause]);
  return (
    <>
      <div className="wf-story">
        {shots.map((s, i) => (
          <button
            className="wf-wide"
            key={s.source}
            type="button"
            disabled={preparing || busy || player.recording}
            aria-pressed={run?.index === i}
            onClick={() => start(i, true)}
          >
            <Thumb
              config={{ ...config, source: s.source }}
              look={s.look || config.look}
              time={s.start}
            />
            <span>
              {s.label}
              <small>
                {secondsLabel(s.start)} – {secondsLabel(s.start + s.length)}
              </small>
            </span>
          </button>
        ))}
      </div>
      <div className="wf-row">
        {run || preparing ? (
          <button type="button" className="wf-primary" onClick={() => stop()}>
            {preparing ? "Cancel loading" : busy ? "Cancel edit" : "Stop preview"}
          </button>
        ) : (
          <button
            type="button"
            className="wf-primary"
            disabled={player.recording}
            onClick={() => start(0)}
          >
            Preview {film ? "film" : "cut"}
          </button>
        )}
        <button
          type="button"
          disabled={preparing || Boolean(run) || busy || player.recording}
          onClick={() => start(0, false, true)}
        >
          Record {shots.reduce((sum, s) => sum + s.length, 0)}s edit
        </button>
      </div>
      <MatchLevels config={config} player={player} />
      {preparing && <small role="status">Loading the mixes before the first cut…</small>}
    </>
  );
}
export function Film(props) {
  const [length, setLength] = useState(3);
  return (
    <>
      <div className="wf-grid" role="group" aria-label="Scene length">
        {[2, 3, 4].map((s) => (
          <button
            key={s}
            type="button"
            disabled={props.player.recording}
            aria-pressed={s === length}
            onClick={() => setLength(s)}
          >
            {s}s per shot
          </button>
        ))}
      </div>
      <Sequence {...props} film shots={filmSlices(length)} />
    </>
  );
}
export function Teaser(props) {
  const [a, setA] = useState(4),
    [b, setB] = useState(4),
    [locked, setLocked] = useState(true),
    [cut, setCut] = useState(3);
  return (
    <>
      <Adjust
        label="A · Drum arrangement"
        value={Math.min(a, 20 - (locked ? Math.max(cut, 6 - cut) : cut))}
        min={0}
        max={20 - (locked ? Math.max(cut, 6 - cut) : cut)}
        step={0.1}
        format={secondsLabel}
        onChange={(n) => {
          setA(n);
          if (locked) setB(n);
        }}
      />
      <button
        type="button"
        aria-pressed={locked}
        onClick={() => {
          setLocked(!locked);
          if (!locked) setB(a);
        }}
      >
        {locked ? "In-points linked" : "Link in-points"}
      </button>
      {!locked && (
        <Adjust
          label="B · Final master"
          value={Math.min(b, 14 + cut)}
          min={0}
          max={14 + cut}
          step={0.1}
          format={secondsLabel}
          onChange={setB}
        />
      )}
      <Adjust
        label="Switch to B after"
        min={1}
        max={5}
        step={0.5}
        value={cut}
        onChange={setCut}
        format={(n) => n.toFixed(1) + "s"}
      />
      <Sequence
        {...props}
        shots={compareSlices(
          locked ? Math.min(a, 20 - Math.max(cut, 6 - cut)) : a,
          locked ? Math.min(a, 20 - Math.max(cut, 6 - cut)) : b,
          cut,
        )}
      />
    </>
  );
}

const validCue = (row) =>
  Number.isFinite(row.time) &&
  row.time >= 0 &&
  row.time <= 20 &&
  row.config &&
  Number.isInteger(row.config.look) &&
  row.config.look >= 1 &&
  row.config.look <= 14 &&
  isSource(row.config.source);
const validNote = (row) => validCue(row) && typeof row.text === "string";
function cueOf(config, player) {
  return {
    config: snapshot(config),
    time: Math.min(20, player.audioRef.current?.currentTime ?? player.time),
  };
}
function cueLabel(row) {
  return sampleLabels[row.config.source] + " · " + secondsLabel(row.time);
}
function recall(row, patch, player, play = false) {
  patch({ ...snapshot(row.config), materialImage: null });
  player.switchSource(row.config.source, row.time, play);
}
export function FrameReview({ config, patch, player }) {
  const [notes, save, warning] = useLocalRows("frame-notes", validNote);
  const [pin, setPin] = useState(null),
    [draft, setDraft] = useState("");
  function capture() {
    player.pause();
    setPin(cueOf(config, player));
  }
  function add() {
    if (!draft.trim() || !pin) return;
    save([{ ...pin, text: draft.trim(), done: false }, ...notes]);
    setDraft("");
    setPin(null);
  }
  return (
    <>
      <SourceChoice config={config} player={player} />
      <InsetChoice
        label="Artwork"
        caption
        items={[1, 4, 8, 9, 14].map((value) => ({ value, name: lookName(value) }))}
        value={config.look}
        render={(item) => <Thumb config={config} look={item.value} />}
        onChange={(look) => patch({ look })}
      />
      <button type="button" onClick={capture} className="wf-primary">
        {pin ? "Move pin here" : "Pin this frame"} · {secondsLabel(player.time)}
      </button>
      {pin && (
        <>
          <small>
            {cueLabel(pin)} · {lookName(pin.config.look)}
          </small>
          <label>
            Picture note
            <textarea
              rows={3}
              maxLength={500}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="The credit gets lost in the reflection."
            />
          </label>
          <div className="wf-row">
            <button type="button" disabled={!draft.trim() || notes.length >= 36} onClick={add}>
              Save picture note
            </button>
            <button
              type="button"
              onClick={() => {
                setPin(null);
                setDraft("");
              }}
            >
              Discard
            </button>
          </div>
        </>
      )}
      {notes.length >= 36 && <small>Remove a note to make room for another.</small>}
      {notes.map((item, i) => (
        <div className="wf-entry" key={i}>
          <button type="button" className="wf-wide" onClick={() => recall(item, patch, player)}>
            <Thumb config={item.config} time={item.time} />
            <span>
              {cueLabel(item)}
              <small>{lookName(item.config.look)}</small>
            </span>
          </button>
          <span>{item.text}</span>
          <div className="wf-row">
            <button
              type="button"
              aria-pressed={Boolean(item.done)}
              onClick={() => save(notes.map((n) => (n === item ? { ...n, done: !n.done } : n)))}
            >
              {item.done ? "Reopen picture note" : "Resolve picture note"}
            </button>
            <button
              type="button"
              aria-label={"Remove note " + (i + 1)}
              onClick={() => save(notes.filter((n) => n !== item))}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      {warning && <small role="status">{warning}</small>}
    </>
  );
}

export function Shortlist({ config, patch, player }) {
  const [entries, save, warning] = useLocalRows("hooks", validCue);
  const [loop, setLoop] = useLoop(player);
  function collect() {
    const candidate = cueOf(config, player);
    candidate.time = hookWindow(candidate.time).start;
    save([...entries, { ...candidate, pick: false }]);
  }
  function listen(item) {
    setLoop(hookWindow(item.time));
    recall(item, patch, player, true);
  }
  return (
    <>
      <SourceChoice player={player} config={config} />
      <button className="wf-primary" type="button" disabled={entries.length >= 6} onClick={collect}>
        {entries.length < 6
          ? "Save 4s from " + secondsLabel(hookWindow(player.time).start)
          : "Six hooks saved"}
      </button>
      {loop && (
        <button
          type="button"
          onClick={() => {
            setLoop(null);
            player.pause();
          }}
        >
          Stop audition
        </button>
      )}
      {entries.map((item, i) => (
        <div className="wf-entry" key={i}>
          <button type="button" className="wf-wide" onClick={() => listen(item)}>
            <Thumb config={item.config} time={item.time} />
            <span>
              Listen · {cueLabel(item)}
              <small>{lookName(item.config.look)}</small>
            </span>
          </button>
          <div className="wf-row">
            <button
              type="button"
              aria-pressed={Boolean(item.pick)}
              onClick={() => save(entries.map((n) => ({ ...n, pick: n === item && !item.pick })))}
            >
              {item.pick ? "Favorite" : "Choose favorite"}
            </button>
            <button
              type="button"
              aria-label={"Remove hook " + (i + 1)}
              onClick={() => save(entries.filter((n) => n !== item))}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      <MatchLevels player={player} config={config} />
      {warning && <small role="status">{warning}</small>}
    </>
  );
}

const initialDraft = formats.map((f, i) => ({
  ...f,
  look: [1, 8, 6][i],
  source: "original",
  start: [2, 6, 14][i],
}));
export function Campaign({ config, patch, player }) {
  const [clips, setClips] = useState(initialDraft);
  const [previous, setPrevious] = useState(null);
  const [choice, setChoice] = useState([0, 1]);
  const [offset, setOffset] = useState(0);
  const [loop, setLoop] = useLoop(player);
  const proposal = updateCampaign(clips, choice, offset);
  function listen(clip) {
    const { look, aspect, source, start } = clip;
    patch({ look, aspect });
    setLoop(hookWindow(start));
    player.switchSource(source, start, true);
  }
  return (
    <>
      {clips.map((clip, i) => (
        <div key={clip.aspect} className="wf-entry">
          <label className="wf-check">
            <input
              type="checkbox"
              disabled={clip.source === "revision"}
              checked={choice.includes(i)}
              onChange={() =>
                setChoice(choice.includes(i) ? choice.filter((v) => v !== i) : [...choice, i])
              }
            />
            {clip.name}
          </label>
          <small>
            {sampleLabels[clip.source]} · {secondsLabel(clip.start)}
          </small>
          <div className="wf-row">
            <button type="button" onClick={() => listen(clip)}>
              Listen now
            </button>
            {choice.includes(i) && (
              <button type="button" onClick={() => listen(proposal[i])}>
                Try master · {secondsLabel(proposal[i].start)}
              </button>
            )}
          </div>
        </div>
      ))}
      {loop && (
        <button
          type="button"
          onClick={() => {
            player.pause();
            setLoop(null);
          }}
        >
          Stop audition
        </button>
      )}
      <Adjust
        label="Shift selected cues"
        min={-2}
        max={2}
        step={0.1}
        value={offset}
        format={(v) => (v > 0 ? "+" : "") + v.toFixed(1) + "s"}
        onChange={setOffset}
      />
      <div className="wf-row">
        <button
          type="button"
          className="wf-primary"
          disabled={!choice.length}
          onClick={() => {
            setPrevious(clips);
            setClips(proposal);
            setChoice([]);
            setOffset(0);
          }}
        >
          Update {choice.length} {choice.length === 1 ? "clip" : "clips"}
        </button>
        <button
          type="button"
          disabled={!previous}
          onClick={() => {
            setClips(previous);
            setChoice([]);
            setPrevious(null);
          }}
        >
          Undo update
        </button>
      </div>
    </>
  );
}

export function Pack({ config, patch, player }) {
  const [status, setStatus] = useState("");
  const [encoding, setEncoding] = useState(false);
  async function savePoster(f) {
    const c = document.createElement("canvas");
    const time = player.audioRef.current?.currentTime ?? player.time;
    const frame = player.playing ? player.readGraph(time) : null;
    printFrame(c, config, f.aspect, 1, { time, ...frame });
    setEncoding(true);
    setStatus("Preparing " + f.name + "…");
    try {
      await savePNG(c, f.name + " - " + sampleLabels[config.source] + ".png");
      setStatus("Prepared " + f.name + " · " + f.width + " × " + f.height + ".");
    } catch {
      setStatus("Could not render this poster. Try another size.");
    } finally {
      setEncoding(false);
    }
  }
  return (
    <>
      {formats.map((f) => (
        <div key={f.aspect} className="wf-row">
          <button
            type="button"
            className="wf-wide"
            aria-pressed={f.aspect === config.aspect}
            disabled={player.recording}
            onClick={() => patch({ aspect: f.aspect })}
          >
            <Thumb config={config} aspect={f.aspect} />
            <span>
              {f.name}
              <small>
                {f.width} × {f.height}
              </small>
            </span>
          </button>
          <button
            type="button"
            disabled={encoding}
            aria-label={"Save " + f.name + " PNG"}
            onClick={() => savePoster(f)}
          >
            PNG
          </button>
        </div>
      ))}
      <button
        type="button"
        className="wf-primary"
        disabled={player.recording}
        onClick={() => {
          player.seek(hookWindow(player.time).start);
          player.recordClip(4, "Release pack - " + config.aspect.replace(":", "x"));
        }}
      >
        Record 4s · {config.aspect}
      </button>
      {status && <small role="status">{status}</small>}
    </>
  );
}

export function Sleeve({ config, patch, player }) {
  const [credits, setCredits] = useState(true);
  const [open, setOpen] = useState(false);
  const dialog = useRef(null),
    screen = useRef(null);
  const original = useRef(null);
  function enter() {
    original.current = config.artist;
    player.pause();
    player.seek(0);
    setOpen(true);
    if (!credits) patch({ artist: "" });
    dialog.current.showModal();
  }
  function leave() {
    setOpen(false);
    player.pause();
    if (!credits) patch({ artist: original.current });
  }
  useEffect(() => {
    if (!open) return;
    let frame,
      previous = -1;
    const paint = (now) => {
      const src = player.canvasRef.current,
        c = screen.current;
      if (c && src && now - previous >= 40) {
        if (c.width !== src.width) c.width = src.width;
        if (c.height !== src.height) c.height = src.height;
        c.getContext("2d").drawImage(src, 0, 0);
        previous = now;
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [open, player.canvasRef]);
  return (
    <>
      <SourceChoice config={config} player={player} />
      <Swatches config={config} patch={patch} />
      <button type="button" aria-pressed={credits} onClick={() => setCredits(!credits)}>
        {credits ? "Artist credit visible" : "Artist credit hidden"}
      </button>
      <button type="button" className="wf-primary" onClick={enter}>
        Preview listener view
      </button>
      <dialog className="wf-dialog" aria-label="Listening sleeve" ref={dialog} onClose={leave}>
        <div className="wf-row">
          <span>Listener preview</span>
          <button type="button" onClick={() => dialog.current.close()}>
            Close
          </button>
        </div>
        <button
          type="button"
          className="wf-screen"
          aria-label={player.playing ? "Pause sleeve" : "Play sleeve"}
          onClick={() => (player.playing ? player.pause() : player.play())}
        >
          <canvas ref={screen} aria-hidden="true" />
          {!player.playing && <span aria-hidden="true">▶</span>}
        </button>
        <strong>{config.title}</strong>
        {credits && <span>{config.artist}</span>}
        <Adjust
          label={sampleLabels[config.source]}
          value={player.time}
          min={0}
          max={player.duration || 20}
          step={0.1}
          format={secondsLabel}
          onChange={player.seek}
        />
      </dialog>
    </>
  );
}
