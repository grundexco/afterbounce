"use client";
import { useEffect, useRef } from "react";
import { label } from "./look-tools.mjs";
import { drawLabLook } from "./look-renderer.mjs";
import { drawAmbitionOverlay } from "./ambition-render.mjs";
import samples from "./sample-overviews.json";
import { clamp, gestureAt } from "./lab-core.mjs";
import { drumMotion, shotCuts } from "./drum-timing.mjs";
let restFrame;
const rest = new Uint8Array(256).fill(128);
function cover(ctx, img, w, h) {
  const iw = img.naturalWidth || img.width,
    ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const z = Math.max(w / iw, h / ih);
  ctx.drawImage(img, (w - iw * z) / 2, (h - ih * z) / 2, z * iw, z * ih);
}
function typeLayer(ctx, f, kind) {
  const { width: w, height: h } = f;
  const unit = Math.min(w, h),
    record = kind === "record",
    scanning = kind === "scan";
  const discRadius = Math.min(0.437 * w, 0.24 * h);
  const textWidth = record ? discRadius * 1.09 : w * 0.74;
  const ink = record ? "#251d17" : "#201d18";
  const titleSize = unit * (record ? 0.047 : 0.083);
  const creditSize = unit * (record ? 0.036 : 0.048);
  ctx.save();
  ctx.translate(w * 0.47, h * (record ? 0.494 : scanning ? 0.33 : 0.68));
  ctx.rotate(record ? -0.1 : scanning ? 0 : -0.06);
  ctx.fillStyle = record ? "#ede8d9" : scanning ? "#ece6d7" : "#f0dfa7";
  if (record) {
    ctx.beginPath();
    ctx.ellipse(0, 0, discRadius * 0.67, discRadius * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillRect(-0.405 * w, -unit * 0.11, 0.81 * w, unit * 0.23);
    if (scanning && !f.reducedMotion && f.time > 0) {
      ctx.beginPath();
      ctx.rect(
        -0.405 * w,
        -unit * 0.11,
        0.81 * w * (0.12 + 0.88 * clamp(f.time / 1.7, 0, 1)),
        unit * 0.23,
      );
      ctx.clip();
    }
  }
  label(ctx, f.title, 0, -creditSize * 0.55, textWidth, titleSize, ink, f.font);
  label(ctx, f.artist, 0, titleSize * 0.72, textWidth, creditSize, ink, f.font);
  ctx.restore();
}
function stereoLayer(ctx, f) {
  const w = f.width,
    h = f.height,
    x = w * 0.5,
    y = h * 0.654;
  const width = Math.sqrt(clamp(f.widthEnergy, 0, 1)) * 0.38 * w;
  const height = h * (0.019 + 0.022 * f.bass);
  ctx.save();
  ctx.fillStyle = "#091311";
  ctx.fillRect(w * 0.08, y - h * 0.057, w * 0.84, h * 0.114);
  ctx.strokeStyle = "#b9edb3";
  ctx.lineWidth = Math.max(1, w * 0.003);
  ctx.beginPath();
  ctx.moveTo(x, y - h * 0.043);
  ctx.lineTo(x, y + h * 0.043);
  ctx.stroke();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const amount = (i + 1) / 7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(
        x + side * width * 0.29,
        y - amount * height * 1.42,
        x + side * width * 0.77,
        y - amount * height * 0.92,
        x + side * width,
        y,
      );
      ctx.bezierCurveTo(
        x + side * width * 0.63,
        y + amount * height,
        x + side * width * 0.23,
        y + amount * height * 1.35,
        x,
        y,
      );
      ctx.globalAlpha = 0.22 + 0.72 * amount;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x + side * width, y, w * 0.01, 0, Math.PI * 2);
    ctx.fillStyle = "#f4efe5";
    ctx.fill();
  }
  ctx.restore();
}
export function renderLabFrame(ctx, f, id, c) {
  if (id <= 14 || id >= 45 || id === 17 || id === 20 || id === 37) {
    const drums = drumMotion(c.source, f.time, f.bass);
    if (drums) f = { ...f, ...drums };
  }
  if (id === 15) {
    const energy = f[c.motionBand || "bass"] || 0;
    f = { ...f, bass: energy, gesture: 0.15 + 0.8 * energy };
  }
  if (id === 17 && f.time >= (c.sceneCue ?? 7.5)) f = { ...f, look: 10, accent: c.accent || "#ff654c" };
  if (id === 18)
    f = { ...f, look: { record: 8, scan: 3, tape: 7 }[c.typeScene || "tape"], title: "", artist: "" };
  if (id === 19 && c.gesturePlayback) f = { ...f, gesture: gestureAt(c.motionTake, f.time, f.gesture) };
  let shot;
  if (id === 20) {
    const cuts = shotCuts(c, f.duration);
    shot = f.time < cuts[0] ? 0 : f.time < cuts[1] ? 1 : 2;
    f = { ...f, look: [7, 3, 8][shot] };
  }
  if (id === 21 && c.seamStyle === "hold" && f.time > (c.loopOut ?? 9) - 0.7) {
    f = {
      ...f,
      time: (c.loopOut ?? 9) - 0.7,
      progress: ((c.loopOut ?? 9) - 0.7) / f.duration,
      wave: rest,
      bass: 0,
      mid: 0,
      attack: 0,
      treble: 0,
    };
  }
  ctx.save();
  try {
    drawLabLook(ctx, f);
    if (id === 18) typeLayer(ctx, { ...f, title: c.title, artist: c.artist }, c.typeScene || "tape");
    if (id === 19) {
      const x = f.width * (0.1 + 0.8 * f.gesture),
        w = f.width;
      const gr = ctx.createLinearGradient(x - w * 0.11, 0, x + w * 0.11, 0);
      gr.addColorStop(0, "rgba(255,244,206,0)");
      gr.addColorStop(0.5, "rgba(255,244,206,.21)");
      gr.addColorStop(1, "rgba(255,244,206,0)");
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, f.height);
    }
    if (id === 20 && c.shotPhotos?.[shot]) cover(ctx, c.shotPhotos[shot], f.width, f.height);
    if (id === 21 && c.seamStyle === "decay") {
      const opacity = clamp((f.time - (c.loopOut ?? 9) + 0.75) / 0.75, 0, 1);
      if (opacity) {
        const start = c.loopIn ?? 2;
        ctx.save();
        ctx.globalAlpha = opacity;
        // Crossfade a complete frame so grain and other layers keep their own alpha.
        if (!restFrame) restFrame = document.createElement("canvas");
        if (restFrame.width !== f.width || restFrame.height !== f.height) {
          restFrame.width = f.width;
          restFrame.height = f.height;
        }
        drawLabLook(restFrame.getContext("2d"), {
          ...f,
          time: start,
          progress: start / f.duration,
          attack: 0,
        });
        ctx.drawImage(restFrame, 0, 0);
        ctx.restore();
      }
    }
    if (id === 22) stereoLayer(ctx, f);
    if (id >= 30 && id <= 36 && c.shotLabel) {
      const w = f.width,
        h = f.height;
      ctx.save();
      ctx.fillStyle = "rgba(10,16,15,.88)";
      ctx.fillRect(0, h * 0.825, w, h * 0.067);
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f6f3e8";
      ctx.font = "700 " + Math.round(h * 0.03) + "px 'AB Barlow',sans-serif";
      ctx.fillText(String(c.shotLabel), w * 0.065, h * 0.858, w * 0.84);
      ctx.restore();
    }
    if (id >= 37 && id <= 44) drawAmbitionOverlay(ctx, f, c, id);
  } finally {
    ctx.restore();
  }
}
export function useLabCanvas(id, config, player, artwork) {
  const latest = useRef({ id, config, player }),
    draw = useRef(null);
  useEffect(() => {
    latest.current = { id, config, player, artwork };
    draw.current?.();
  }, [id, config, player.playing, player.time, player.duration, artwork]);
  useEffect(() => {
    const canvas = latest.current.player.canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0,
      previousT = -1,
      lastTick = -1,
      lastRender = 0,
      held = 0,
      envelope = [],
      lastSource = "",
      lastSignal = null,
      lastLook = 0,
      dirty = true;
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(render);
    };
    function render(stamp) {
      raf = 0;
      const { id, config: c, player: p } = latest.current;
      const el = p.audioRef.current,
        active = el && !el.paused && !el.ended && !document.hidden,
        time = Number(el?.currentTime) || 0,
        duration = p.duration || 20,
        s = samples[c.source] || samples.revision;
      if (!dirty && (!active || stamp - lastRender < (mq.matches ? 110 : 33))) {
        if (active) schedule();
        return;
      }
      dirty = false;
      lastRender = stamp;
      const [w, h] = c.aspect === "16:9" ? [800, 450] : c.aspect === "1:1" ? [640, 640] : [450, 800];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (
        c.source !== lastSource ||
        time < previousT - 0.05 ||
        time > previousT + 0.6 ||
        id !== lastLook
      ) {
        envelope = [];
        lastTick = -1;
        held = 0;
        lastSignal = null;
      }
      const jump = previousT < 0 ? 0 : Math.max(0, Math.min(0.15, time - previousT));
      previousT = time;
      lastSource = c.source;
      lastLook = id;
      const idx = Math.min(s.peaks.length - 1, Math.floor((time / duration) * s.peaks.length)),
        peak = s.peaks[Math.max(0, idx)];
      let a = active ? p.readGraph(time) : null;
      if (a) {
        lastSignal = a;
      } else
        a = lastSignal || {
          wave: Uint8Array.from(s.wave),
          bass: active ? peak * 0.48 : 0,
          mid: 0,
          treble: 0,
          attack: 0,
          widthEnergy: 0,
        };
      if (active && Math.floor(time * 12) !== lastTick) {
        lastTick = Math.floor(time * 12);
        envelope.push(a.bass);
        if (envelope.length > 96) envelope.shift();
      }
      if (id === 16) {
        held = Math.max(a.bass, held * Math.exp(-jump / (c.releaseMode === "lingering" ? 1.15 : 0.06)));
        a = { ...a, bass: held, gesture: held };
      }
      const f = {
        ...c,
        ...a,
        artwork: latest.current.artwork,
        width: w,
        height: h,
        look: c.look,
        time,
        duration,
        progress: clamp(time / duration, 0, 1),
        history: envelope,
        peaks: s.peaks,
        reducedMotion: mq.matches,
      };
      renderLabFrame(ctx, f, id, c);
      if (active) schedule();
    }
    draw.current = () => {
      dirty = true;
      schedule();
    };
    draw.current();
    const update = draw.current;
    mq.addEventListener("change", update);
    document.fonts?.ready.then(() => draw.current?.());
    return () => {
      draw.current = null;
      cancelAnimationFrame(raf);
      mq.removeEventListener("change", update);
    };
  }, []);
}
