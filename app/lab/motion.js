"use client";
import { useEffect, useRef, useState } from "react";
import { clamp, seamLevels } from "./lab-core.mjs";
import { shotCuts } from "./drum-timing.mjs";
import samples from "./sample-overviews.json";
export const motions = [
  [
    15,
    "Give each sound a job",
    "Change which part of the mix moves the main form.",
    "Play the excerpt and switch from bass to treble.",
    "Separate frequency bands from the stereo mix.",
  ],
  [
    16,
    "Give silence a shape",
    "Set how long the ink takes to settle after a hit.",
    "Compare tight and lingering on the same passage.",
    "A real audio envelope with two release times.",
  ],
  [
    17,
    "Switch on a phrase",
    "Mark where the picture should change scenes.",
    "Set a cue, then play through the cut.",
    "One editable scene change with optional four-beat bar snapping.",
  ],
  [
    18,
    "Score the typography",
    "Choose how the title becomes part of the artwork.",
    "Try tape, record label and scan reveal. Type a longer artist name.",
    "Three compositions with fitted credits.",
  ],
  [
    19,
    "Perform the motion",
    "Record a finger movement while the hook plays.",
    "Press Record take, drag across the pad, then replay it.",
    "A local gesture take timed to the excerpt.",
  ],
  [
    20,
    "Cut on impact",
    "Cut three shots to the kicks and snares in the mix.",
    "Play a cut to check the timing. Nudging switches to free timing.",
  ],
  [
    21,
    "Make the loop land",
    "Hear the last beat lead straight back into the first.",
    "Set your in and out points, choose an ending, then audition the seam.",
    "The visual treatment never changes the selected audio endpoints.",
  ],
  [
    22,
    "Show stereo width",
    "Watch the center and sides of the actual two-channel mix.",
    "Play, fold the audio to mono, and watch the wings close.",
    "Live mid/side measurement and a real mono monitor.",
  ],
].map(([id, name, description, tryIt, scope]) => ({ id, name, description, tryIt, scope }));
function Choices({ label, items, value, onChange }) {
  return (
    <fieldset className="lb-field">
      <legend>{label}</legend>
      <div className="lab-actions">
        {items.map(([key, s]) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
            {s}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
const fmt = (n) => Number(n || 0).toFixed(2) + " s";
export default function MotionControls({ id, config: c, patch, player: p }) {
  const [status, setStatus] = useState(""),
    [taking, setTaking] = useState(false),
    [slot, setSlot] = useState(0);
  const points = useRef([]),
    gesture = useRef(0.5),
    seam = useRef(null),
    pad = useRef(null),
    live = useRef(true);
  const now = () => p.audioRef.current?.currentTime ?? p.time;
  const t = now(),
    cuts = id === 20 ? shotCuts(c, p.duration) : null,
    cue = c.sceneCue ?? 7.5,
    g = c.motionTake || [],
    a = c.loopIn ?? 2,
    b = c.loopOut ?? 9;
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      seam.current = null;
    };
  }, []);
  useEffect(() => {
    if (id !== 21 || !p.playing || !seam.current) return;
    const af = p.audioRef.current;
    let token;
    const tick = () => {
      if (!seam.current || !af || af.paused) return;
      const time = af.currentTime;
      if (seam.current === "out" && time >= b) {
        seam.current = "in";
        p.seek(a);
      } else if (seam.current === "in" && time >= Math.min(a + 0.9, b)) {
        seam.current = null;
        p.pause();
        setStatus("Seam audition finished.");
        return;
      }
      token = requestAnimationFrame(tick);
    };
    token = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(token);
  }, [id, p.playing, a, b, p.pause, p.seek, p.audioRef]);
  useEffect(() => {
    if (id === 19 && taking && !p.playing && p.time >= p.duration - 0.15) {
      setTaking(false);
      patch({ motionTake: points.current.slice(), gesturePlayback: true });
    }
  }, [id, taking, p.time, p.playing, p.duration, patch]);
  async function pointFile(file) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 16 * 1024 * 1024) {
      setStatus("Choose an image smaller than 16 MB.");
      return;
    }
    const u = URL.createObjectURL(file),
      im = new Image();
    try {
      im.src = u;
      await im.decode();
      if (!live.current) return;
      const cvs = document.createElement("canvas"),
        scale = Math.min(1, 1000 / Math.max(im.width, im.height));
      cvs.width = Math.max(1, Math.round(im.width * scale));
      cvs.height = Math.max(1, Math.round(im.height * scale));
      cvs.getContext("2d").drawImage(im, 0, 0, cvs.width, cvs.height);
      const photos = [...(c.shotPhotos || [])];
      photos[slot] = cvs;
      patch({ shotPhotos: photos });
      setStatus("Still attached to shot " + (slot + 1) + ".");
    } catch {
      if (live.current) setStatus("This image could not be opened.");
    } finally {
      URL.revokeObjectURL(u);
    }
  }
  function move(v) {
    const value = clamp(v, 0, 1);
    gesture.current = value;
    if (taking && points.current.length < 2000) {
      const at = now();
      if (at < (points.current.at(-1)?.t || 0))
        points.current = points.current.filter((item) => item.t < at);
      const prev = points.current.at(-1);
      if (!prev || at - prev.t >= 0.025) points.current.push({ t: at, v: value });
    }
    patch({ gesture: value, gesturePlayback: false });
  }
  function position(e) {
    const r = e.currentTarget.getBoundingClientRect();
    move((e.clientX - r.left) / r.width);
  }
  function cut(i, value, nudge = false) {
    if (i !== 0 && i !== 1) return;
    const copy = [...cuts];
    copy[i] = clamp(
      value,
      i === 0 ? 0.15 : copy[0] + 0.15,
      i === 0 ? copy[1] - 0.15 : p.duration - 0.15,
    );
    patch({ cutTimes: copy, snapTo: nudge ? "free" : c.snapTo });
  }
  switch (id) {
    case 15:
      return (
        <>
          <Choices
            label="Drive the main shape with"
            items={[
              ["bass", "Bass"],
              ["mid", "Mids"],
              ["treble", "Treble"],
            ]}
            value={c.motionBand || "bass"}
            onChange={(motionBand) => patch({ motionBand })}
          />
          <p className="lb-hint">Size follows your selected band. Attacks sharpen the edge.</p>
        </>
      );
    case 16:
      return (
        <>
          <Choices
            label="After a hit"
            items={[
              ["tight", "Tight"],
              ["lingering", "Lingering"],
            ]}
            value={c.releaseMode || "tight"}
            onChange={(releaseMode) => patch({ releaseMode })}
          />
          <button
            onClick={() => {
              p.seek(4);
              void p.play();
            }}
          >
            Audition from 4 seconds
          </button>
        </>
      );
    case 17:
      return (
        <>
          <div className="lab-actions">
            <button
              onClick={() =>
                patch({
                  sceneCue: clamp(
                    c.snapCue
                      ? (c.downbeat || 0) +
                          Math.round((t - (c.downbeat || 0)) / (240 / (+c.bpm || 61))) *
                            (240 / (+c.bpm || 61))
                      : t,
                    0,
                    p.duration - 0.2,
                  ),
                })
              }
            >
              Mark cut here
            </button>
            <button
              onClick={() => {
                p.seek(Math.max(0, cue - 1.5));
                void p.play();
              }}
            >
              Hear the cut
            </button>
          </div>
          <label className="lb-control">
            Cut at {fmt(cue)}
            <input
              type="range"
              min="0"
              max={p.duration - 0.2}
              step=".05"
              value={cue}
              onChange={(e) => patch({ sceneCue: +e.target.value })}
            />
          </label>
          <label className="lb-check">
            <input
              type="checkbox"
              checked={!!c.snapCue}
              onChange={(e) => patch({ snapCue: e.target.checked })}
            />
            Snap new cue to a bar
          </label>
          {c.snapCue && (
            <button onClick={() => patch({ downbeat: t })}>
              Set first downbeat here · {fmt(c.downbeat || 0)}
            </button>
          )}
        </>
      );
    case 18:
      return (
        <>
          <Choices
            label="Title placement"
            items={[
              ["tape", "Console tape"],
              ["record", "Record label"],
              ["scan", "Scanner reveal"],
            ]}
            value={c.typeScene || "tape"}
            onChange={(typeScene) => patch({ typeScene })}
          />
          <label className="lb-control">
            Title
            <input maxLength="120" value={c.title} onChange={(e) => patch({ title: e.target.value })} />
          </label>
          <label className="lb-control">
            Artist
            <input
              maxLength="100"
              value={c.artist}
              onChange={(e) => patch({ artist: e.target.value })}
            />
          </label>
        </>
      );
    case 19:
      return (
        <>
          <div
            className="lb-gesture"
            ref={pad}
            role="slider"
            tabIndex="0"
            aria-label="Light position"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(c.gesture * 100)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              position(e);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) position(e);
            }}
            onKeyDown={(e) => {
              if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                e.preventDefault();
                move(gesture.current + (e.key === "ArrowLeft" ? -0.04 : 0.04));
              }
            }}
          >
            <span style={{ left: c.gesture * 100 + "%" }} />
            Drag to move the light
          </div>
          <div className="lab-actions">
            <button
              onClick={async () => {
                if (taking) {
                  setTaking(false);
                  patch({ motionTake: points.current.slice(), gesturePlayback: true });
                  p.pause();
                } else {
                  p.seek(0);
                  points.current = [{ t: 0, v: c.gesture }];
                  patch({ gesturePlayback: false });
                  if (await p.play()) setTaking(true);
                }
              }}
            >
              {taking ? "Finish take" : "Record take"}
            </button>
            <button
              disabled={taking || !g.length}
              onClick={() => {
                patch({ gesturePlayback: true });
                p.seek(0);
                void p.play();
              }}
            >
              Replay take
            </button>
          </div>
          <small>
            {taking
              ? "Recording your movement"
              : g.length
                ? g.length + " points in this take"
                : "Use the pad or the arrow keys."}
          </small>
        </>
      );
    case 20:
      return (
        <>
          <Choices
            label="Snap cuts to"
            items={[
              ["kick", "Kick"],
              ["snare", "Snare"],
              ["both", "Both"],
              ["free", "Free"],
            ]}
            value={c.snapTo ?? "both"}
            onChange={(snapTo) => patch({ snapTo, ...(snapTo === "free" ? { cutTimes: cuts } : {}) })}
          />
          <Choices
            label="Edit shot"
            items={[
              [0, "Shot 1"],
              [1, "Shot 2"],
              [2, "Shot 3"],
            ]}
            value={slot}
            onChange={(i) => {
              setSlot(i);
              p.pause();
              p.seek(i === 0 ? 0 : cuts[i - 1] + 0.02);
            }}
          />
          <label className="lb-control">
            Replace shot {slot + 1} with your still
            <input type="file" accept="image/*" onChange={(e) => pointFile(e.target.files?.[0])} />
          </label>
          {[0, 1].map((i) => (
            <div className="lb-cut" key={i}>
              <button
                className="lb-hear-cut"
                aria-label={"Hear cut " + (i + 1)}
                aria-description={fmt(cuts[i])}
                onClick={() => {
                  p.seek(Math.max(0, cuts[i] - 0.8));
                  void p.play();
                }}
              >
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
                  <path d="M2 1 13 7 2 13Z" fill="currentColor" />
                </svg>
                <span>
                  Cut {i + 1} · {fmt(cuts[i])}
                </span>
              </button>
              <button
                aria-label={"Move cut " + (i + 1) + " earlier"}
                onClick={() => cut(i, cuts[i] - 0.1, true)}
              >
                −0.1
              </button>
              <button aria-label={"Set cut " + (i + 1) + " here"} onClick={() => cut(i, now())}>
                Cut here
              </button>
              <button
                aria-label={"Move cut " + (i + 1) + " later"}
                onClick={() => cut(i, cuts[i] + 0.1, true)}
              >
                +0.1
              </button>
            </div>
          ))}
          <small role="status">{status}</small>
        </>
      );
    case 21:
      return (
        <>
          <label className="lb-control">
            Loop in · {fmt(a)}
            <input
              type="range"
              min="0"
              max={Math.max(0, b - 0.5)}
              step=".05"
              value={a}
              onChange={(e) => patch({ loopIn: +e.target.value })}
            />
          </label>
          <label className="lb-control">
            Loop out · {fmt(b)}
            <input
              type="range"
              min={a + 0.5}
              max={p.duration - 0.05}
              step=".05"
              value={b}
              onChange={(e) => patch({ loopOut: +e.target.value })}
            />
          </label>
          <Choices
            label="Picture at the seam"
            items={[
              ["cut", "Hard cut"],
              ["decay", "Decay"],
              ["hold", "Hold"],
            ]}
            value={c.seamStyle || "cut"}
            onChange={(seamStyle) => patch({ seamStyle })}
          />
          <button
            onClick={() => {
              seam.current = "out";
              p.seek(Math.max(a, b - 0.9));
              void p.play();
              setStatus("Playing out, then in.");
            }}
          >
            Audition the seam
          </button>
          <small>{seamLevels(samples[c.source].peaks, a, b, p.duration)}</small>
          <p role="status" className="lb-hint">
            {status}
          </p>
        </>
      );
    case 22:
      return (
        <>
          <Choices
            label="Listen and compare"
            items={[
              [false, "Stereo"],
              [true, "Fold to mono"],
            ]}
            value={!!c.monitorMono}
            onChange={(monitorMono) => patch({ monitorMono })}
          />
          <p className="lb-hint">
            The center stays put. The two wings follow the measured difference between the left and right
            channels.
          </p>
        </>
      );
    default:
      return null;
  }
}
