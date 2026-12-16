"use client";
import { useRef, useEffect, useState, useMemo } from "react";
import { drawVisualizer, PALETTES } from "../../lib/visualizer-renderer.js";
import { visualizerStyles } from "../../lib/visualizer-styles.mjs";
import { readyTitleFont } from "../../lib/visualizer-titles.mjs";
import { mixMusic } from "../../lib/visualizer-music.mjs";
import { exportHook, frameSizes, recordingFormat } from "../../lib/export-hook";
import { audioFrames } from "../../lib/audio-response.mjs";
import StyleSample from "../visualizer/style-sample";
import { Glyph } from "./controls";
import { stamp } from "./store";
import "./clip.css";
const looks = [
  "disc",
  "halation",
  "dyefront",
  "soapfilm",
  "tube",
  "bloom",
  "phosphor",
  "slitscan",
  "flyer",
  "ribbon",
  "filings",
  "cymatics",
];

export default function ClipMaker({
  mix,
  source,
  title,
  artist,
  close,
  onExport,
}) {
  const { duration } = mix;
  const player = useRef(null),
    canvas = useRef(null),
    graph = useRef(null),
    job = useRef(null);
  const [style, setStyle] = useState("disc"),
    [palette, setPalette] = useState("ember"),
    [aspect, setAspect] = useState("9:16");
  const [text, toggleText] = useState(true),
    [showBpm, toggleTempo] = useState(false),
    [showKey, toggleKey] = useState(false);
  const [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0);
  const [start, setStart] = useState(0),
    [end, setEnd] = useState(duration);
  const [output, setOutput] = useState(null),
    [progress, setProgress] = useState(null),
    [error, setError] = useState("");
  const [format, setFormat] = useState(null);
  const busy = progress !== null;
  const [w, h] = frameSizes[aspect];
  const gap = Math.min(duration, 0.5);
  const settings = useMemo(
    () => ({
      style,
      palette,
      aspect,
      intensity: 0.83,
      edgeToEdge: true,
      film: true,
      font: "bricolage",
      response: "dynamic",
      title: title.slice(0, 80),
      subtitle: artist.slice(0, 80),
      showTitle: text,
      musicInfo: mixMusic(mix, { showBpm, showKey }),
    }),
    [style, palette, aspect, title, artist, mix, text, showBpm, showKey],
  );
  const recipe = useMemo(
    () => ({ settings, start, end }),
    [settings, start, end],
  );
  const current = output?.recipe === recipe;
  useEffect(() => {
    window.scrollTo(0, 0);
    setFormat(recordingFormat());
    player.current.volume = 0.85 * (mix.trim || 1);
    const hidden = () => {
      if (document.hidden && job.current) job.current.abort();
    };
    const warn = (e) => {
      if (job.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("beforeunload", warn);
      job.current?.abort();
      graph.current?.ctx.close();
      graph.current = null;
    };
  }, [mix.trim]);
  useEffect(() => {
    const el = player.current,
      c = canvas.current;
    let frame,
      previous = -1,
      stopped = false;
    function render(now) {
      if (stopped) return;
      const position = el.currentTime;
      if (playing && position >= end) {
        el.pause();
        el.currentTime = start;
        return;
      }
      if (previous < 0 || now - previous > 32) {
        const elapsed = Math.max(0, position - start);
        const signal =
          playing && graph.current
            ? graph.current.read(position, true)
            : {
                response: {
                  phase: position + 0.4,
                  attack: 0,
                  bass: 0.38,
                  mid: 0.28,
                  treble: 0.2,
                },
              };
        drawVisualizer(c.getContext("2d"), {
          width: c.width,
          height: c.height,
          time: position,
          progress: elapsed / (end - start),
          elapsed: playing ? elapsed : undefined,
          settings,
          ...signal,
        });
        previous = now;
      }
      if (playing) frame = requestAnimationFrame(render);
    }
    render(0);
    if (!playing)
      readyTitleFont(settings.font).then(() => {
        previous = -1;
        render(0);
      });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
  }, [playing, recipe, playing ? null : time]);
  function seek(next) {
    const el = player.current;
    el.currentTime = next;
    setTime(next);
  }
  async function toggle() {
    const el = player.current;
    if (!el.paused) {
      el.pause();
      return;
    }
    setError("");
    try {
      if (!graph.current && window.AudioContext) {
        const ctx = new AudioContext(),
          an = ctx.createAnalyser();
        const input = ctx.createMediaElementSource(el);
        input.connect(an);
        an.connect(ctx.destination);
        graph.current = { ctx, read: audioFrames(an) };
      }
      if (el.currentTime < start || el.currentTime >= end - 0.02) seek(start);
      await graph.current?.ctx.resume();
      await el.play();
    } catch {
      setError("Preview couldn’t start. Try playing again.");
    }
  }
  async function record() {
    if (!format || job.current) return;
    player.current.pause();
    setError("");
    const controller = new AbortController();
    job.current = controller;
    setProgress(0);
    try {
      const file = await exportHook(
        recipe,
        format,
        controller.signal,
        setProgress,
        source,
      );
      if (controller.signal.aborted) return;
      const ext = file.type.includes("mp4") ? "mp4" : "webm";
      const download = {
        recipe,
        url: URL.createObjectURL(file),
        ext,
        name:
          (title + " - " + mix.label).replace(/[^\p{L}\p{N} ._-]/gu, "_") +
          "." +
          ext,
        trackId: mix.track_id,
        label: mix.label,
        duration: (end - start).toFixed(1),
        style: visualizerStyles[style].name,
      };
      setOutput(download);
      onExport(download);
    } catch (err) {
      setError(
        controller.signal.aborted
          ? "Export stopped. Keep this tab visible while exporting."
          : err.message,
      );
    } finally {
      job.current = null;
      setProgress(null);
    }
  }
  return (
    <main className="film-room">
      <header>
        <button onClick={close} disabled={busy}>
          <Glyph name="back" /> Project
        </button>
        <h1>Make a visualizer</h1>
        {busy ? (
          <button onClick={() => job.current?.abort()}>Cancel export</button>
        ) : current ? (
          <a className="ink-btn" href={output.url} download={output.name}>
            Download {output.ext.toUpperCase()}
          </a>
        ) : (
          <button className="ink-btn" onClick={record} disabled={!format}>
            Export video
          </button>
        )}
      </header>
      <div className="film-body">
        <div className="film-stage">
          <canvas
            ref={canvas}
            width={w / 2}
            height={h / 2}
            style={{ aspectRatio: w / h }}
            aria-label="Visualizer preview"
          />
          <audio
            crossOrigin="anonymous"
            ref={player}
            src={source}
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          />
        </div>
        <fieldset className="film-tools" disabled={busy}>
          <legend>Design</legend>
          <b>{title}</b>
          <p>
            {artist} · {mix.label}
          </p>
          <div className="shape-tabs" role="group" aria-label="Frame shape">
            {Object.keys(frameSizes).map((r) => (
              <button
                key={r}
                aria-pressed={aspect === r}
                onClick={() => setAspect(r)}
              >
                {r}
              </button>
            ))}
          </div>
          <div className="film-palette" role="group" aria-label="Color">
            {Object.entries(PALETTES).map(([id, p]) => (
              <button
                key={id}
                style={{
                  background:
                    "linear-gradient(120deg," +
                    p.lightDye +
                    "," +
                    p.shadowDye +
                    ")",
                }}
                title={p.name}
                aria-label={p.name}
                aria-pressed={palette === id}
                onClick={() => setPalette(id)}
              />
            ))}
          </div>
          <div className="film-titles">
            <label>
              <input
                type="checkbox"
                checked={text}
                onChange={(e) => toggleText(e.target.checked)}
              />
              Title & artist
            </label>
            {mix.bpm && (
              <label>
                <input
                  type="checkbox"
                  checked={showBpm}
                  onChange={(e) => toggleTempo(e.target.checked)}
                />
                BPM
              </label>
            )}
            {mix.musical_key && (
              <label>
                <input
                  type="checkbox"
                  checked={showKey}
                  onChange={(e) => toggleKey(e.target.checked)}
                />
                Key
              </label>
            )}
          </div>
          <div className="film-styles">
            {looks.map((id) => (
              <button
                aria-pressed={style === id}
                key={id}
                onClick={() => setStyle(id)}
              >
                <StyleSample style={id} palette={palette} />
                {visualizerStyles[id].name}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="film-trim">
        <div className="trim-legend">
          <span>
            {stamp(start)} – {stamp(end)}
          </span>
          <span role="status">
            {busy
              ? progress + "% · Keep this tab visible"
              : current
                ? "100% · Ready to download"
                : format
                  ? (end - start).toFixed(1) +
                    " sec · " +
                    (format.includes("mp4") ? "MP4" : "WebM") +
                    " with audio"
                  : "Video recording isn’t available in this browser."}
          </span>
          <button
            disabled={busy}
            onClick={() => {
              setStart(0);
              setEnd(duration);
              seek(0);
            }}
          >
            Full track
          </button>
        </div>
        {busy && (
          <progress aria-label="Video export" max={100} value={progress} />
        )}
        {error && <p role="alert">{error}</p>}
        <div className="trim-controls">
          <button
            className="play-key"
            onClick={toggle}
            disabled={busy}
            aria-label={playing ? "Pause preview" : "Play preview"}
          >
            <Glyph name={playing ? "pause" : "play"} />
          </button>
          <div
            className="film-range"
            style={{
              "--left": (start / duration) * 100 + "%",
              "--right": (1 - end / duration) * 100 + "%",
            }}
          >
            <div className="trim-wave" aria-hidden="true">
              {mix.peaks.map((n, i) => (
                <i
                  style={{
                    height: 6 + (94 * n) / Math.max(0.001, ...mix.peaks) + "%",
                  }}
                  key={i}
                />
              ))}
            </div>
            <div className="trim-border" />
            <i
              className="trim-needle"
              style={{ left: (time / duration) * 100 + "%" }}
            />
            <input
              className="trim-scrub"
              type="range"
              aria-label="Preview position"
              min={0}
              max={duration}
              step=".01"
              value={time}
              onChange={(e) =>
                seek(Math.min(end, Math.max(start, +e.target.value)))
              }
              disabled={busy}
            />
            <input
              className="trim-handle"
              type="range"
              aria-label="Clip start"
              aria-valuetext={stamp(start)}
              min="0"
              max={duration}
              step=".01"
              value={start}
              onChange={(e) => {
                const n = Math.min(end - gap, +e.target.value);
                setStart(n);
                seek(n);
              }}
              disabled={busy}
            />
            <input
              className="trim-handle"
              type="range"
              aria-label="Clip end"
              aria-valuetext={stamp(end)}
              min="0"
              max={duration}
              step=".01"
              value={end}
              onChange={(e) => {
                const n = Math.max(start + gap, +e.target.value);
                setEnd(n);
                if (time >= n) seek(start);
              }}
              disabled={busy}
            />
          </div>
          <time>{stamp(time)}</time>
        </div>
        {output && !current && (
          <a className="text-link" href={output.url} download={output.name}>
            Download previous export
          </a>
        )}
      </div>
    </main>
  );
}
