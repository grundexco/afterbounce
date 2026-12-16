"use client";
import { useRef, useEffect, useState, useMemo } from "react";
import { drawVisualizer, PALETTES } from "../../lib/visualizer-renderer.js";
import { visualizerStyles } from "../../lib/visualizer-styles.mjs";
import { readyTitleFont } from "../../lib/visualizer-titles.mjs";
import { mixMusic } from "../../lib/visualizer-music.mjs";
import { frameSizes, preferredFormat } from "../../lib/export-hook";
import { audioFrames } from "../../lib/audio-response.mjs";
import StyleSample from "../visualizer/style-sample";
import { Glyph } from "./controls";
import { stamp } from "./store";
import "./clip.css";
import { Brand, formats, directions, useLogo } from "./brand";
const fonts = {
  disc: "bricolage",
  halation: "bodoni",
  dyefront: "barlow",
  soapfilm: "manrope",
  tube: "barlow",
  bloom: "bodoni",
  phosphor: "manrope",
  slitscan: "barlow",
  flyer: "bricolage",
  ribbon: "bodoni",
  filings: "bricolage",
  cymatics: "manrope",
};
const colors = [
  "fluoro",
  "ember",
  "solar",
  "lime",
  "sage",
  "ice",
  "violet",
  "mono",
];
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
  "phase",
  "bars",
  "orbit",
];

export default function ClipMaker({
  mix,
  source,
  title,
  artist,
  close,
  jobs,
  kit,
  saveKit,
  kitWarning,
  guest,
}) {
  const { duration } = mix;
  const player = useRef(null),
    canvas = useRef(null),
    graph = useRef(null);
  const [font, setFont] = useState(kit.font || ""),
    [credit, setCredit] = useState(kit.credit ?? artist),
    [logo, setLogo] = useState(kit.logo || "");
  const brandLogo = useLogo(logo);
  const [style, setStyle] = useState(kit.style || "disc"),
    [palette, setPalette] = useState(kit.palette || "ember"),
    [aspect, setAspect] = useState("9:16");
  const [text, toggleText] = useState(true),
    [showBpm, toggleTempo] = useState(false),
    [showKey, toggleKey] = useState(false);
  const [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0);
  const [start, setStart] = useState(0),
    [end, setEnd] = useState(duration);
  const [selection, select] = useState(null),
    [error, setError] = useState("");
  const [format, setFormat] = useState(null);
  const output = jobs.videos.find((item) => item.id === selection);
  const busy = output && !output.url && !output.error;
  const current = !!output?.url;
  const fileType = (output ? output.ext === "mp4" : format?.includes("mp4"))
    ? "MP4"
    : "WebM";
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
      font: font || fonts[style] || "bricolage",
      brandLogo,
      response: "dynamic",
      title: title.slice(0, 80),
      subtitle: credit.slice(0, 80),
      showTitle: text,
      musicInfo: mixMusic(mix, { showBpm, showKey }),
    }),
    [
      style,
      palette,
      aspect,
      title,
      credit,
      font,
      brandLogo,
      mix,
      text,
      showBpm,
      showKey,
    ],
  );
  const recipe = useMemo(
    () => ({ settings, start, end }),
    [settings, start, end],
  );

  useEffect(() => {
    window.scrollTo(0, 0);
    preferredFormat().then(setFormat);
    player.current.volume = 0.85 * (mix.trim || 1);
    const el = player.current;
    return () => {
      el.pause();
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
  const pendingLogo = !!logo && !brandLogo;
  function batch() {
    if (
      !format ||
      pendingLogo ||
      output ||
      jobs.videos.some((v) => !v.url && !v.error)
    )
      return;
    player.current.pause();
    const alternatives = directions.filter((d) => d[1] !== style).slice(0, 2);
    for (const [, look, color, face] of alternatives) {
      jobs.enqueue({
        recipe: {
          ...recipe,
          settings: {
            ...settings,
            style: look,
            palette: color,
            font: font || face,
          },
        },
        format,
        source,
        title,
        mix,
      });
    }
    select(jobs.enqueue({ recipe, format, source, title, mix }));
  }
  function record() {
    if (!format || jobs.full || output) return;
    player.current.pause();
    setError("");
    select(jobs.enqueue({ recipe, format, source, title, mix }));
  }
  return (
    <main className="film-room">
      <header>
        <button onClick={close}>
          <Glyph name="back" /> Project
        </button>
        <h1>Make a visualizer</h1>
        {output ? (
          <button className="ink-btn" onClick={() => select(null)}>
            Make another
          </button>
        ) : (
          <button
            className="ink-btn"
            onClick={record}
            disabled={!format || jobs.full || pendingLogo}
          >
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
        <div className="film-trim">
          <div className="trim-legend">
            <span>
              {stamp(start)} – {stamp(end)}
            </span>
            <span>
              {jobs.full && !output
                ? "Queue full · 3 exports"
                : format
                  ? (end - start).toFixed(1) +
                    " sec · " +
                    fileType +
                    " with audio"
                  : "Video recording isn’t available in this browser."}
            </span>
            <button
              disabled={!!output}
              onClick={() => {
                setStart(0);
                setEnd(duration);
                seek(0);
              }}
            >
              Full track
            </button>
          </div>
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
                      height:
                        6 + (94 * n) / Math.max(0.001, ...mix.peaks) + "%",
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
                disabled={!!output}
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
                disabled={!!output}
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
                disabled={!!output}
              />
            </div>
            <time>{stamp(time)}</time>
          </div>
        </div>
        {output ? (
          <section className="export-panel" aria-label="Video export">
            {jobs.videos.length > 1 && (
              <p>
                Find all exports under Recent videos on this track. Keep the tab
                visible until they finish.
              </p>
            )}
            <div>
              <p className="export-meta">
                {output.style} · {aspect} · {output.duration}s
              </p>
              <h2>{title}</h2>
            </div>
            {output.fallback && (
              <small role="status">
                MP4 encoding failed on this device. Using WebM for this clip.
              </small>
            )}
            {busy && (
              <>
                <div role="status">
                  {output.state === "queued"
                    ? "Waiting for the previous video"
                    : "Exporting " + fileType}
                </div>
                <strong>{output.progress}%</strong>
                <progress
                  aria-label="Video export"
                  max={100}
                  value={output.progress}
                />
                <p>
                  Download your {fileType} here or under Recent videos on this
                  track. You can work on other tracks while it finishes.
                </p>
                <small>
                  Keep this tab visible. Hiding it restarts the current clip.
                </small>
                {output.restarted && (
                  <small role="status">
                    Restarted after the tab was hidden.
                  </small>
                )}
                <button
                  className="stop-export"
                  onClick={() => jobs.remove(output.id)}
                >
                  Cancel export
                </button>
              </>
            )}
            {output.error && (
              <>
                <p role="alert">{output.error}</p>
                <button onClick={() => jobs.remove(output.id)}>
                  Return to design
                </button>
              </>
            )}
            {current && (
              <>
                <p role="status">100% · Ready to download</p>
                <video
                  controls
                  playsInline
                  preload="metadata"
                  src={output.url}
                  aria-label="Finished video"
                />
                <a className="ink-btn" href={output.url} download={output.name}>
                  Download {output.ext.toUpperCase()}
                </a>
                <small>
                  Also in Recent videos on this track until you leave the
                  workspace. Keep a copy on your device.
                </small>
              </>
            )}
          </section>
        ) : (
          <fieldset className="film-tools">
            <legend>Design</legend>
            <b>{title}</b>
            <p>
              {artist} · {mix.label}
            </p>
            <div className="film-presets">
              <select
                aria-label="Social format"
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  const [, size, max] = formats[Number(e.target.value) - 1];
                  setAspect(size);
                  const from =
                    max === Infinity ? 0 : Math.min(start, duration - gap);
                  setStart(from);
                  setEnd(Math.min(duration, from + max));
                  seek(from);
                }}
              >
                <option value="">Social format · choose a preset</option>
                {formats.map(([label, r, limit], i) => (
                  <option value={i + 1} key={r + label}>
                    {label}
                    {Number.isFinite(limit) ? " · " + limit + "s" : ""}
                  </option>
                ))}
              </select>
              <select
                aria-label="Art direction"
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  const [, look, color, face] =
                    directions[Number(e.target.value) - 1];
                  setStyle(look);
                  setPalette(color);
                  setFont(face);
                }}
              >
                <option value="">Art direction</option>
                {directions.map(([label], i) => (
                  <option key={label} value={i + 1}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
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
              {colors.map((id) => (
                <button
                  key={id}
                  style={{
                    background:
                      "linear-gradient(120deg," +
                      PALETTES[id].lightDye +
                      "," +
                      PALETTES[id].shadowDye +
                      ")",
                  }}
                  title={PALETTES[id].name}
                  aria-label={PALETTES[id].name}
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
            <Brand
              {...{ font, setFont, credit, setCredit, logo, setLogo, guest }}
              warning={kitWarning}
              save={() => saveKit({ font, credit, logo, style, palette })}
            />
            <button
              className="soft-btn batch-video"
              disabled={
                !format ||
                pendingLogo ||
                jobs.videos.some((v) => !v.error && !v.url)
              }
              onClick={batch}
            >
              Export 3 variations
            </button>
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
        )}
      </div>
    </main>
  );
}
