"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { savePNG, downloadFile } from "./lab-core.mjs";
import { demoWaveform } from "../../lib/demo-master.mjs";
import samples from "./sample-overviews.json";
import {
  clamp,
  cueIndex,
  cueUrl,
  insertCue,
  insertEvent,
  openingScore,
  nearestPoint,
  pads,
  readInstrument,
  signalNames,
  suggestScore,
  validCuts,
  validScore,
  validStroke,
  validTake,
} from "./ambition-score.mjs";
import { cueMatrix, paintCueCode } from "./ambition-print.mjs";
import "./ambition-controls.css";

const catalog = [
  [
    "Direct the song",
    "Cut between scenes on the audio clock.",
    "Find accents in the mix, then move a cut or add a scene at the playhead.",
    "A cue sheet for the demo excerpt, saved in this browser.",
    Director,
  ],
  [
    "Perform live",
    "Trigger a scene and ride the light.",
    "Record a take, tap the pads or press Q, W, E and R, then replay it.",
    "Browser controls and fullscreen output. Pad performances stay on this device.",
    Performance,
  ],
  [
    "Playable sleeve",
    "Move a reflection across the record.",
    "Drag the light across the sleeve or use the arrow keys. Copy a link to the result.",
    "The link opens the public sample with your lighting position and playback cue.",
    InteractiveSleeve,
  ],
  [
    "Designer instrument",
    "Build a reusable look and credit its maker.",
    "Choose the signal and the scene, then save or import an instrument file.",
    "Local instrument files include the designer’s credit and usage terms.",
    Instrument,
  ],
  [
    "One world for an EP",
    "Carry a single circular motif through three compositions.",
    "Choose a chapter or play all three. Change the ink across the set.",
    "Three chapter studies on one excerpt. Save a sleeve for each chapter.",
    Chapters,
  ],
  [
    "Physical edition",
    "Put a playable moment on a printed sleeve.",
    "Scrub to a moment, pin it, then download the poster and scan the code.",
    "The PNG links to the public master excerpt at your cue.",
    PrintEdition,
  ],
  [
    "Draw an instrument",
    "Make your own mark move with the mix.",
    "Draw in one stroke. Pick a point and assign it to bass, attack or highs.",
    "The latest shape and response are stored locally.",
    Drawing,
  ],
  [
    "Session film",
    "Tell the story behind the record in three cuts.",
    "Add photos or clips, set the cuts and play the sequence.",
    "The demo mix supplies the soundtrack. Local images and muted clips last until you leave this idea.",
    SessionFilm,
  ],
];
export const ambitions = catalog.map(([name, description, tryIt, scope], index) => ({
  id: index + 37,
  name,
  description,
  tryIt,
  scope,
}));

export default function AmbitionControls(props) {
  const Panel = catalog[props.id - 37]?.[4];
  return Panel ? (
    <div className="ab-ambition">
      <Panel key={props.id} {...props} />
    </div>
  ) : null;
}

function useLocal(key, fallback, valid) {
  const name = "afterbounce:lab:" + key + ":1";
  const [value, setValue] = useState(fallback);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(name));
      if (valid(saved)) setValue(saved);
    } catch {
      /* Private browsing still supports a temporary take. */
    }
    setReady(true);
  }, [name]);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem(name, JSON.stringify(value));
      } catch {
        /* Session only. */
      }
    }
  }, [ready, name, value]);
  return [value, setValue];
}
const timeLabel = (time) => (Math.round(time * 100) / 100).toFixed(2) + "s";
const durationOf = (player) => (player.duration > 0 ? player.duration : demoWaveform.duration);
const progressOf = (player) => clamp((player.time || 0) / durationOf(player));
// A timeupdate event can skip a quick pair of pad hits. Read the media clock
// while playing, and only update React when we cross an actual cut.
function useCueClock(player, cues, enabled = true) {
  const { playing, audioRef } = player;
  const duration = durationOf(player);
  const [index, setIndex] = useState(null);
  useEffect(() => {
    if (!playing || !enabled || !cues.length) return;
    let frame, previous;
    const tick = () => {
      const next = cueIndex(cues, (audioRef.current?.currentTime || 0) / duration);
      if (next !== previous) {
        setIndex(next);
        previous = next;
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [playing, audioRef, duration, cues, enabled]);
  return enabled && playing && index !== null && cues[index]
    ? index
    : cueIndex(cues, progressOf(player));
}
function updateScene(patch, pad, extra = {}) {
  const { look, accent } = pads[pad];
  patch({ look, accent, ...extra });
}

function Slider({
  name,
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  format = (n) => Math.round(n * 100) + "%",
}) {
  return (
    <label className="am-field">
      <span>{name}</span>
      <output>{format(value)}</output>
      <input
        aria-label={name}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}
function PadBank({ selected, choose, keys = "" }) {
  return (
    <div className="am-pads">
      {pads.map(({ name, accent }, i) => (
        <button type="button" key={name} aria-pressed={i === selected} onClick={() => choose(i)}>
          <i style={{ background: accent }} />
          {name}
          {keys && <kbd>{keys[i]}</kbd>}
        </button>
      ))}
    </div>
  );
}
function Signals({ value, choose }) {
  return (
    <div className="am-row">
      {Object.entries(signalNames).map(([id, name]) => (
        <button type="button" key={id} aria-pressed={value === id} onClick={() => choose(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}
function Director({ patch, player, config }) {
  const [backup, setBackup] = useState(null);
  const [score, setScore] = useLocal("score", openingScore, validScore);
  const duration = durationOf(player),
    at = progressOf(player);
  const current = Math.max(0, useCueClock(player, score)),
    cue = score[current];
  useEffect(() => updateScene(patch, cue.pad), [cue.pad, current]);
  function change(partial) {
    const next = score.map((item, i) => (i === current ? { ...item, ...partial } : item));
    if (!validScore(next)) return;
    setScore(next);
    setBackup(null);
    if (partial.at != null) player.seek(partial.at * duration);
  }
  const added = insertCue(score, at, (cue.pad + 1) % pads.length);
  return (
    <>
      <div className="am-strip" aria-label="Scene cues" role="group">
        {score.map(({ pad, at }, index) => (
          <button
            key={index}
            type="button"
            aria-pressed={current === index}
            onClick={() => player.seek(at * duration)}
            style={{ "--am-color": pads[pad].accent }}
          >
            <span>{pads[pad].name}</span>
            <small>{timeLabel(at * duration)}</small>
          </button>
        ))}
      </div>
      <PadBank selected={cue.pad} choose={(pad) => change({ pad })} />
      {current > 0 && (
        <Slider
          name="Cut time"
          value={cue.at}
          min={score[current - 1].at + 0.01}
          max={(score[current + 1]?.at ?? 1) - 0.01}
          step={0.001}
          format={(n) => timeLabel(n * duration)}
          onChange={(at) => change({ at })}
        />
      )}
      <div className="am-row">
        <button
          type="button"
          onClick={() => {
            player.seek(0);
            player.play();
          }}
        >
          Play score
        </button>
        <button
          type="button"
          onClick={() => {
            if (backup) {
              setScore(backup);
              setBackup(null);
            } else {
              setBackup(score);
              setScore(suggestScore(samples[config.source]?.peaks, config.source, duration));
            }
          }}
        >
          {backup ? "Undo accents" : "Find accents"}
        </button>
        <button
          type="button"
          disabled={added === score}
          onClick={() => {
            setScore(added);
            setBackup(null);
          }}
        >
          Add cue here
        </button>
        {current > 0 && (
          <button
            type="button"
            onClick={() => {
              setBackup(null);
              setScore(score.filter((_, i) => i !== current));
            }}
          >
            Remove cue
          </button>
        )}
      </div>
      <small>{score.length} of 8 cues · The opening scene stays at zero.</small>
    </>
  );
}

function Performance({ patch, player, config }) {
  const [take, saveTake] = useLocal("performance", [], validTake);
  const [state, setState] = useState("idle");
  const [pad, select] = useState(0);
  const [gain, setGain] = useState(config.intensity);
  const [notice, setNotice] = useState("");
  const draft = useRef([]),
    lastTime = useRef(0);
  function apply(nextPad, nextGain) {
    select(nextPad);
    setGain(nextGain);
    updateScene(patch, nextPad, { intensity: nextGain });
  }
  function perform(nextPad, nextGain) {
    if (state === "replay") setState("idle");
    if (state === "record") {
      const at = clamp((player.audioRef.current?.currentTime ?? player.time) / durationOf(player));
      draft.current = insertEvent(draft.current, { at, pad: nextPad, gain: nextGain });
    }
    apply(nextPad, nextGain);
  }
  useEffect(() => updateScene(patch, 0), []);
  useEffect(() => {
    const key = (e) => {
      const idx = "qwer".indexOf(e.key.toLowerCase());
      if (
        idx < 0 ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.target.closest?.("input,textarea,select,[contenteditable=true]")
      )
        return;
      e.preventDefault();
      perform(idx, gain);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const at = progressOf(player);
  const active = useCueClock(player, take, state === "replay");
  useEffect(() => {
    if (state === "replay" && take[active]) apply(take[active].pad, take[active].gain);
  }, [state, active, take]);
  useEffect(() => {
    if (state === "idle") return;
    if (at >= 0.999 || (lastTime.current > 0.94 && at < 0.06)) stop();
    lastTime.current = at;
  }, [at]);
  function stop() {
    if (state === "record") saveTake(draft.current);
    setState("idle");
    player.pause();
  }
  function begin(next) {
    lastTime.current = 0;
    player.seek(0);
    if (next === "record") draft.current = [{ at: 0, pad, gain }];
    setState(next);
    player.play();
  }
  async function fullscreen() {
    try {
      await player.canvasRef.current.requestFullscreen();
    } catch {
      setNotice("Fullscreen is unavailable in this browser. The pads still control the preview.");
    }
  }
  return (
    <>
      <PadBank selected={pad} choose={(n) => perform(n, gain)} keys="QWER" />
      <Slider name="Stage intensity" value={gain} onChange={(g) => perform(pad, g)} />
      <div className="am-row">
        {state === "idle" ? (
          <>
            <button type="button" onClick={() => begin("record")}>
              {take.length ? "New take" : "Record pads"}
            </button>
            <button type="button" disabled={!take.length} onClick={() => begin("replay")}>
              Replay take
            </button>
          </>
        ) : (
          <button type="button" onClick={stop}>
            {state === "record" ? "Save take" : "Stop replay"}
          </button>
        )}
        <button type="button" onClick={fullscreen}>
          Fullscreen
        </button>
      </div>
      <small role="status">
        {notice ||
          (state === "record"
            ? "Recording pads and intensity"
            : state === "replay"
              ? "Playing your pad take"
              : take.length
                ? take.length + " saved events · one local take"
                : "Ready for a first take")}
      </small>
    </>
  );
}

function pointerPoint(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  return [
    clamp((event.clientX - rect.left) / rect.width),
    clamp((event.clientY - rect.top) / rect.height),
  ];
}
function InteractiveSleeve({ patch, player }) {
  const [spot, setSpot] = useState([0.52, 0.46]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const light = new URLSearchParams(location.hash.slice(1)).get("light");
    if (light && /^\d{1,3},\d{1,3}$/.test(light))
      setSpot(light.split(",").map((n) => clamp(Number(n) / 100)));
  }, []);
  useEffect(() => patch({ look: 8, source: "revision", gesture: spot[0], ambitionSpot: spot }), [spot]);
  function move(e) {
    setSpot(pointerPoint(e));
    setStatus("");
  }
  function keys(event) {
    const direction = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[
      event.key
    ];
    if (!direction) return;
    event.preventDefault();
    setSpot(spot.map((v, i) => clamp(v + direction[i] * 0.04)));
    setStatus("");
  }
  async function copy() {
    const url =
      cueUrl(location.origin, 39, player.time) +
      "#light=" +
      spot.map((v) => Math.round(v * 100)).join(",");
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Copied the sleeve link.");
    } catch {
      setStatus(url);
    }
  }
  return (
    <>
      <button
        type="button"
        className="am-light"
        aria-label="Move the record light with arrow keys"
        onKeyDown={keys}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
        }}
        onClick={(e) => {
          if (!e.detail) setSpot([0.5, 0.5]);
        }}
      >
        <i style={{ left: spot[0] * 100 + "%", top: spot[1] * 100 + "%" }} />
      </button>
      <div className="am-row">
        <button
          type="button"
          onClick={() => {
            setSpot([0.5, 0.5]);
            setStatus("");
          }}
        >
          Center light
        </button>
        <button type="button" onClick={copy}>
          Copy sleeve link
        </button>
      </div>
      <small role="status">
        {status || "Light position · " + spot.map((n) => Math.round(n * 100) + "%").join(" / ")}
      </small>
    </>
  );
}

const defaultInstrument = {
  format: "afterbounce-instrument-1",
  name: "First light",
  credit: "Studio guest",
  terms: "Ask before reuse",
  signal: "attack",
  pad: 1,
  gain: 0.7,
};
function Instrument({ patch }) {
  const [preset, setPreset] = useLocal("instrument", defaultInstrument, readInstrument);
  const [notice, setNotice] = useState("");
  function change(changes) {
    setPreset({ ...preset, ...changes });
    setNotice("");
  }
  useEffect(
    () =>
      updateScene(patch, preset.pad, {
        ambitionSignal: preset.signal,
        ambitionGain: preset.gain,
        ambitionCredit: preset.credit,
      }),
    [preset.pad, preset.signal, preset.gain, preset.credit],
  );
  async function open(e) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    try {
      if (file.size > 4096) throw Error();
      const next = readInstrument(JSON.parse(await file.text()));
      if (!next) throw Error();
      setPreset(next);
      setNotice("Loaded " + next.name + " by " + next.credit + ".");
    } catch {
      setNotice("Choose a valid Afterbounce instrument JSON file.");
    }
  }
  return (
    <>
      <div className="am-pair">
        <label>
          Design
          <input value={preset.name} maxLength={45} onChange={(e) => change({ name: e.target.value })} />
        </label>
        <label>
          Credit
          <input
            value={preset.credit}
            maxLength={45}
            onChange={(e) => change({ credit: e.target.value })}
          />
        </label>
      </div>
      <label>
        Usage terms
        <input
          value={preset.terms || ""}
          maxLength={80}
          placeholder="Add terms to the file"
          onChange={(e) => change({ terms: e.target.value })}
        />
      </label>
      <PadBank selected={preset.pad} choose={(pad) => change({ pad })} />
      <Signals value={preset.signal} choose={(signal) => change({ signal })} />
      <Slider name="Ring movement" value={preset.gain} onChange={(gain) => change({ gain })} />
      <div className="am-row">
        <button
          type="button"
          disabled={!readInstrument(preset)}
          onClick={() =>
            downloadFile(
              new Blob([JSON.stringify(readInstrument(preset), null, 2)], { type: "application/json" }),
              "afterbounce-instrument.json",
            )
          }
        >
          Save instrument
        </button>
        <label className="am-file">
          Open instrument
          <input type="file" accept=".json,application/json" onChange={open} />
        </label>
      </div>
      {notice && <small role="status">{notice}</small>}
    </>
  );
}

const chapters = [
  ["Outline", 5],
  ["Surface", 8],
  ["Interior", 14],
];
function Chapters({ patch, player }) {
  const [ink, setInk] = useState("#f59c63");
  const [auto, setAuto] = useState(false);
  const [choice, setChoice] = useState(0);
  const i = auto ? Math.min(2, Math.floor(progressOf(player) * 3)) : choice;
  useEffect(() => patch({ look: chapters[i][1], accent: ink, ambitionChapter: i }), [i, ink]);
  return (
    <>
      <div className="am-row">
        {chapters.map(([name], j) => (
          <button
            key={name}
            type="button"
            aria-pressed={i === j}
            onClick={() => {
              setChoice(j);
              setAuto(false);
              player.seek((j * durationOf(player)) / 3);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="am-row">
        {[
          ["Copper", "#f59c63"],
          ["Mist", "#83e8e5"],
          ["Rose", "#ff8db1"],
        ].map(([name, color]) => (
          <button key={name} type="button" aria-pressed={ink === color} onClick={() => setInk(color)}>
            <i style={{ background: color }} />
            {name}
          </button>
        ))}
      </div>
      <div className="am-row">
        <button
          type="button"
          onClick={() => {
            setAuto(true);
            player.seek(0);
            player.play();
          }}
        >
          Play chapters
        </button>
        <button type="button" onClick={() => player.exportStill("chapter-" + (i + 1) + ".png")}>
          Save chapter {i + 1}
        </button>
      </div>
    </>
  );
}

function PrintEdition({ patch, player, config }) {
  const [cue, setCue] = useState(null);
  const [encoding, setEncoding] = useState(false);
  const [notice, setNotice] = useState("");
  const qr = useRef(null),
    frozen = useRef(null);
  useEffect(() => patch({ look: 3, lookMode: "proof", source: "revision" }), []);
  const link = cue === null ? "" : cueUrl(location.origin, 42, cue);
  const matrix = useMemo(() => (link ? cueMatrix(link) : null), [link]);
  function pin() {
    const source = player.canvasRef.current;
    if (!source?.width) return;
    player.pause();
    const frame = document.createElement("canvas");
    frame.width = source.width;
    frame.height = source.height;
    frame.getContext("2d").drawImage(source, 0, 0);
    frozen.current = frame;
    setCue(Math.min(durationOf(player) - 0.05, Math.max(0, player.audioRef.current?.currentTime || 0)));
    setNotice("");
  }
  useEffect(() => {
    if (matrix && qr.current) paintCueCode(qr.current.getContext("2d"), matrix, 0, 0, 4);
  }, [link]);
  async function save() {
    const source = frozen.current;
    if (!source?.width || !matrix) return;
    const page = document.createElement("canvas");
    page.width = 1600;
    page.height = 2200;
    const ctx = page.getContext("2d");
    ctx.fillStyle = "#f8f4e8";
    ctx.fillRect(0, 0, page.width, page.height);
    const scale = Math.min(1480 / source.width, 1630 / source.height);
    const w = source.width * scale,
      h = source.height * scale;
    ctx.drawImage(source, (page.width - w) / 2, 48 + (1630 - h) / 2, w, h);
    ctx.fillStyle = "#101917";
    ctx.fillRect(60, 1700, 1480, 3);
    ctx.font = "700 57px sans-serif";
    ctx.fillText(config.title || "Melody to master", 60, 1794, 1080);
    ctx.font = "32px sans-serif";
    ctx.fillText((config.artist || "Michelangelo") + "   /   " + timeLabel(cue), 60, 1850, 1080);
    demoWaveform.peaks.forEach((v, i) => ctx.fillRect(60 + i * 6.6, 1954 - v * 72, 4, v * 144));
    ctx.fillStyle = "#d32f34";
    ctx.fillRect(60 + (1056 * cue) / demoWaveform.duration, 1858, 7, 195);
    ctx.font = "25px sans-serif";
    ctx.fillText(link, 60, 2125, 1100);
    paintCueCode(ctx, matrix, 1190, 1780, 8);
    setEncoding(true);
    setNotice("Preparing poster…");
    try {
      await savePNG(page, "afterbounce-print.png");
      setNotice("Poster ready · 1600 × 2200 px");
    } catch {
      setNotice("Couldn’t create the PNG.");
    } finally {
      setEncoding(false);
    }
  }
  return (
    <>
      <div className="am-row">
        <button type="button" onClick={pin}>
          Pin {timeLabel(player.time || 0)}
        </button>
        <button type="button" onClick={save} disabled={!matrix || encoding}>
          Download poster
        </button>
      </div>
      {matrix && (
        <div className="am-qr">
          <canvas
            ref={qr}
            width="164"
            height="164"
            aria-label="QR for the pinned master excerpt"
            role="img"
          />
          <div>
            <strong>{timeLabel(cue)}</strong>
            <a href={link} target="_blank" rel="noreferrer">
              Open pinned cue ↗
            </a>
          </div>
        </div>
      )}
      {cue !== null && !matrix && (
        <small>
          The preview address is too long for this print. Open the public lab to make the poster.
        </small>
      )}
      {notice && <small role="status">{notice}</small>}
    </>
  );
}

const sketch = [
  [0.08, 0.75],
  [0.19, 0.37],
  [0.28, 0.56],
  [0.39, 0.22],
  [0.51, 0.77],
  [0.6, 0.47],
  [0.72, 0.65],
  [0.82, 0.25],
  [0.92, 0.4],
];
function Drawing({ patch }) {
  const [points, save] = useLocal("stroke", sketch, validStroke);
  const [signal, setSignal] = useLocal("stroke-signal", "bass", (value) =>
    Object.hasOwn(signalNames, value),
  );
  const [ink, setInk] = useState(null);
  const [focus, setFocus] = useLocal(
    "stroke-focus",
    null,
    (v) => v === null || (Number.isFinite(v) && v >= 0 && v <= 1),
  );
  const stroke = ink || points;
  const point = focus === null ? null : stroke[Math.round(focus * (stroke.length - 1))];
  useEffect(
    () => patch({ look: 6, ambitionSignal: signal, ambitionStroke: stroke, ambitionFocus: focus }),
    [stroke, signal, focus],
  );
  function finish() {
    if (validStroke(ink)) save(ink);
    setInk(null);
  }
  return (
    <>
      <svg
        className="am-sketch"
        role="img"
        aria-label={
          focus === null
            ? "Drawing pad. Drag to replace the current stroke."
            : "Touch the part of the stroke that should react."
        }
        viewBox="0 0 300 150"
        preserveAspectRatio="none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          if (focus === null) setInk([pointerPoint(e)]);
          else setFocus(nearestPoint(points, pointerPoint(e)));
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const point = pointerPoint(e);
          if (focus !== null) {
            setFocus(nearestPoint(points, point));
            return;
          }
          setInk((prev) =>
            !prev ? prev : [...(prev.length >= 256 ? prev.filter((_, i) => !(i % 2)) : prev), point],
          );
        }}
        onPointerUp={finish}
        onPointerCancel={() => setInk(null)}
      >
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
          points={stroke.map(([x, y]) => [x * 300, y * 150].join(",")).join(" ")}
        />
        {point && (
          <circle
            cx={point[0] * 300}
            cy={point[1] * 150}
            r={6}
            fill="#ff975f"
            stroke="white"
            strokeWidth={2}
          />
        )}
      </svg>
      <div className="am-row">
        <button type="button" aria-pressed={focus === null} onClick={() => setFocus(null)}>
          Draw
        </button>
        <button type="button" aria-pressed={focus !== null} onClick={() => setFocus(0.5)}>
          Pick a point
        </button>
      </div>
      {point && <Slider name="Focus along stroke" value={focus} onChange={setFocus} />}
      <Signals value={signal} choose={setSignal} />
      <div className="am-row">
        <button type="button" onClick={() => save(sketch)}>
          Zigzag
        </button>
        <button
          type="button"
          onClick={() =>
            save(
              Array.from({ length: 110 }, (_, i) => [
                0.5 + Math.sin(i * 0.115) * 0.39,
                0.5 + Math.sin(i * 0.23) * 0.38,
              ]),
            )
          }
        >
          Figure eight
        </button>
        <button type="button" onClick={() => save(points.map(([x, y]) => [1 - x, y]))}>
          Mirror
        </button>
      </div>
    </>
  );
}

const initialSlates = ["First idea", "At the desk", "Finished sleeve"];
function SessionFilm({ patch, player }) {
  const [captions, setCaptions] = useLocal(
    "slates",
    initialSlates,
    (v) => Array.isArray(v) && v.length === 3 && v.every((s) => typeof s === "string" && s.length <= 40),
  );
  const [shots, setShots] = useState([null, null, null]);
  const [notice, setNotice] = useState("");
  const pending = useRef([0, 0, 0]);
  const loaded = useRef([]);
  const [cuts, setCuts] = useLocal("film-cuts", [0.33, 0.67], validCuts);
  const timeline = useMemo(() => [0, ...cuts].map((at) => ({ at })), [cuts]);
  const i = Math.max(0, useCueClock(player, timeline));
  const capture = shots[i];
  useEffect(
    () => () => {
      loaded.current.forEach(releaseShot);
      pending.current = pending.current.map((n) => n + 1);
    },
    [],
  );
  useEffect(() => {
    patch({
      look: [1, 7, 8][i],
      ambitionSlate: { step: i + 1, caption: captions[i] || initialSlates[i] },
      ambitionShot: capture?.media ?? null,
    });
  }, [i, captions, capture]);
  useEffect(() => {
    const video = capture?.media;
    if (!video?.play) return;
    const refresh = () => patch({ ambitionShot: video });
    if (player.playing)
      video.play().catch(() => setNotice("The clip couldn’t play. Choose a different file."));
    else {
      video.pause();
      video.addEventListener("seeked", refresh);
    }
    return () => {
      video.removeEventListener("seeked", refresh);
      video.pause();
    };
  }, [capture, player.playing]);
  useEffect(() => {
    const video = capture?.media;
    if (!video?.play || !isFinite(video.duration) || !video.duration) return;
    const target = Math.max(0, player.time - durationOf(player) * timeline[i].at) % video.duration;
    if (Math.abs(video.currentTime - target) > 0.25) video.currentTime = target;
  }, [capture, player.time, i, timeline]);
  function releaseShot(shot) {
    if (!shot) return;
    if (shot.media?.pause) {
      shot.media.pause();
      shot.media.removeAttribute("src");
      shot.media.load();
    }
    URL.revokeObjectURL(shot.url);
  }
  function replace(index, shot) {
    releaseShot(loaded.current[index]);
    loaded.current[index] = shot;
    setShots((old) => old.map((item, j) => (index === j ? shot : item)));
  }
  async function add(e) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    const index = i,
      token = ++pending.current[index],
      url = URL.createObjectURL(file);
    const media = file.type.startsWith("video/") ? document.createElement("video") : new Image();
    const shot = { url, media };
    try {
      if (media.play) {
        media.muted = true;
        media.loop = true;
        media.playsInline = true;
        media.preload = "auto";
        await new Promise((resolve, reject) => {
          media.onloadeddata = resolve;
          media.onerror = reject;
          media.src = url;
        });
      } else {
        media.src = url;
        await media.decode();
      }
      if (token !== pending.current[index]) return releaseShot(shot);
      replace(index, shot);
      setNotice("Added to shot " + (index + 1) + ".");
    } catch {
      releaseShot(shot);
      setNotice("Try a supported image or short video.");
    }
  }
  return (
    <>
      <div className="am-row">
        {captions.map((_, j) => (
          <button
            type="button"
            key={j}
            aria-pressed={i === j}
            onClick={() => {
              player.pause();
              player.seek(durationOf(player) * timeline[j].at + 0.01);
            }}
          >
            Shot {j + 1}
            {shots[j] ? " ✓" : ""}
          </button>
        ))}
      </div>
      {i < 2 && (
        <Slider
          name={"Cut to shot " + (i + 2)}
          key={i}
          value={cuts[i]}
          min={timeline[i].at + 0.05}
          max={(cuts[i + 1] ?? 1) - 0.05}
          format={(n) => timeLabel(n * durationOf(player))}
          step={0.005}
          onChange={(n) => {
            player.pause();
            const next = cuts.map((c, j) => (j === i ? n : c));
            if (validCuts(next)) setCuts(next);
            if (progressOf(player) >= n) player.seek(timeline[i].at * durationOf(player));
          }}
        />
      )}
      <label>
        Shot {i + 1} caption
        <input
          maxLength={40}
          value={captions[i]}
          placeholder={initialSlates[i]}
          onChange={(e) => setCaptions(captions.map((s, j) => (j === i ? e.target.value : s)))}
        />
      </label>
      <div className="am-row">
        <label className="am-file">
          {capture ? "Replace media" : "Add photo or clip"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
            onChange={add}
          />
        </label>
        {capture && (
          <button
            type="button"
            onClick={() => {
              pending.current[i]++;
              replace(i, null);
              setNotice("");
            }}
          >
            Remove
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            player.seek(0);
            player.play();
          }}
        >
          Play film
        </button>
      </div>
      {notice && <small role="status">{notice}</small>}
    </>
  );
}
