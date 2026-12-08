"use client";
import { useEffect, useRef, useState } from "react";
import overviews from "./sample-overviews.json";
import { drawLabLook } from "./look-renderer.mjs";
import { looks } from "./looks";
import { useWorldArt } from "./use-world-art";
import { formats, swatches, typefaces } from "./workflow-model.mjs";

// Settings and review notes are deliberately isolated from both demo and hosted projects.
export function useLocalRows(name, validate) {
  const [rows, setRows] = useState([]);
  const [warning, setWarning] = useState("");
  const key = "afterbounce.lab.experiment.v1." + name;
  useEffect(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(key) || "[]");
      if (Array.isArray(raw))
        setRows(raw.filter((row) => row && typeof row === "object" && validate(row)).slice(0, 36));
    } catch {
      setWarning("Browser storage unavailable. Changes will last for this visit.");
    }
  }, [key, validate]);
  function save(next) {
    setRows(next);
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
      setWarning("");
    } catch {
      setWarning("Could not save in this browser. Changes will last for this visit.");
    }
  }
  return [rows, save, warning];
}

export function lookName(id) {
  return looks.find((look) => look.id === id)?.name || "Look " + id;
}

export function printFrame(canvas, config, aspect, scale = 1, energy = {}) {
  const signal = overviews[config.source] || overviews.revision;
  const format = formats.find((f) => f.aspect === aspect) || formats[0];
  const width = Math.round(format.width * scale),
    height = Math.round(format.height * scale);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.save();
  const time = energy.time ?? 6.4;
  try {
    drawLabLook(ctx, {
      ...config,
      aspect,
      width,
      height,
      time,
      duration: 20,
      progress: time / 20,
      bass: 0.6,
      mid: 0.46,
      treble: 0.25,
      attack: 0.17,
      widthEnergy: 0.51,
      wave: signal.wave,
      peaks: signal.peaks,
      history: signal.peaks.slice(0, 48),
      reducedMotion: true,
      gesture: config.gesture ?? 0.5,
      ...energy,
    });
  } finally {
    ctx.restore();
  }
}

export function Thumb({ config, look = config.look, aspect = "1:1", time = 6.4 }) {
  const { image: artwork, loading, error } = useWorldArt(look);
  const canvas = useRef(null);
  const {
    title,
    artist,
    font,
    accent,
    paper,
    bpm,
    key,
    materialImage,
    intensity,
    gesture,
    lookMode,
    source,
  } = config;
  useEffect(() => {
    // A partial frame without its painting can look like a different preset.
    if (loading) return;
    let current = true;
    const draw = () => {
      if (current && canvas.current)
        printFrame(
          canvas.current,
          {
            title,
            artist,
            font,
            accent,
            paper,
            bpm,
            key,
            materialImage,
            intensity,
            gesture,
            lookMode,
            source,
            look,
            artwork,
          },
          aspect,
          0.19,
          { time },
        );
    };
    draw();
    if (document.fonts?.status === "loading") document.fonts.ready.then(draw);
    return () => {
      current = false;
    };
  }, [
    title,
    artist,
    font,
    accent,
    paper,
    bpm,
    key,
    materialImage,
    intensity,
    gesture,
    lookMode,
    source,
    look,
    artwork,
    loading,
    aspect,
    time,
  ]);
  if (error) return <span className="wf-thumb lb-thumb-state">Open to retry</span>;
  return (
    <canvas ref={canvas} className="wf-thumb" aria-hidden="true" data-loading={loading || undefined} />
  );
}

export function InsetChoice({ label, items, value, onChange, render, caption }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null),
    options = useRef(null);
  const selected = items.find((option) => option.value === value) || items[0];
  function close() {
    setOpen(false);
    toggle.current?.focus({ preventScroll: true });
  }
  function onKey(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const nodes = [...options.current.querySelectorAll("button")],
      active = nodes.indexOf(document.activeElement);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? nodes.length - 1
          : (active + (/Up|Left/.test(e.key) ? -1 : 1) + nodes.length) % nodes.length;
    e.preventDefault();
    e.stopPropagation();
    nodes[next].focus();
  }
  useEffect(() => {
    if (open) options.current?.querySelector('button[aria-pressed="true"]')?.focus();
  }, [open]);
  return (
    <div className="wf-chooser">
      <button
        ref={toggle}
        type="button"
        className="wf-wide"
        aria-label={caption ? undefined : label + " " + selected.name}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {render?.(selected)}
        <span>
          {caption && <small>{label} </small>}
          {selected.name}
        </span>
        <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div
          ref={options}
          role="group"
          aria-label={label + " options"}
          className="wf-options"
          onKeyDown={onKey}
        >
          {items.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={option.value === selected.value}
              onClick={() => {
                onChange(option.value);
                close();
              }}
            >
              {render?.(option)}
              <span>{option.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function FaceChoice({ config, patch }) {
  const faces = [["", "Style default"], ...typefaces].map(([value, name]) => ({ value, name }));
  return (
    <InsetChoice
      label="Typeface"
      caption
      items={faces}
      value={config.font || ""}
      render={(option) => (
        <span aria-hidden="true" className={"wf-face wf-" + option.value}>
          Aa
        </span>
      )}
      onChange={(font) => patch({ font })}
    />
  );
}

export function Swatches({ config, patch }) {
  return (
    <div className="wf-grid" role="group" aria-label="Ink">
      {swatches.map(({ accent, paper, name }) => (
        <button
          type="button"
          key={name}
          aria-pressed={accent === config.accent}
          onClick={() => patch({ accent, paper })}
        >
          <i className="wf-dot" style={{ backgroundColor: accent }} />
          {name}
        </button>
      ))}
    </div>
  );
}

export function Adjust({
  label,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  format = (v) => Math.round(100 * v) + "%",
  onChange,
}) {
  return (
    <label className="wf-range">
      <span>{label}</span>
      <span>{format(value)}</span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function useLoop(player) {
  const [loop, setLoop] = useState(null);
  const recent = useRef(player);
  useEffect(() => {
    recent.current = player;
  });
  useEffect(() => {
    if (!loop) return;
    const timer = setInterval(() => {
      const audio = recent.current.audioRef.current;
      if (!audio || audio.paused) return;
      if (audio.currentTime >= loop.end - 0.035 || audio.currentTime < loop.start - 0.035)
        recent.current.seek(loop.start);
    }, 40);
    const audio = recent.current.audioRef.current;
    const repeat = () => {
      recent.current.seek(loop.start);
      recent.current.play();
    };
    audio?.addEventListener("ended", repeat);
    return () => {
      clearInterval(timer);
      audio?.removeEventListener("ended", repeat);
    };
  }, [loop]);
  return [loop, setLoop];
}
