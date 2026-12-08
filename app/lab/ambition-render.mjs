import { clamp } from "./ambition-score.mjs";

// The scene and PNG share the same composited canvas. All coordinates are
// proportional so a saved instrument can be replayed at a new aspect ratio.
export function drawAmbitionOverlay(ctx, frame, config, id) {
  if (id < 37 || id > 44) return;
  const { width: w, height: h, accent = "#ff955c", reducedMotion } = frame;
  const unit = Math.min(w, h);
  ctx.save();
  try {
    if (id === 39) {
      const x = (config.ambitionSpot?.[0] ?? 0.5) * w,
        y = (config.ambitionSpot?.[1] ?? 0.5) * h;
      const flare = ctx.createRadialGradient(x, y, 0, x, y, unit * 0.46);
      flare.addColorStop(0, "rgba(255,250,228,.48)");
      flare.addColorStop(0.28, "rgba(255,214,130,.23)");
      flare.addColorStop(1, "rgba(255,215,155,0)");
      ctx.fillStyle = flare;
      ctx.globalCompositeOperation = "screen";
      ctx.fillRect(0, 0, w, h);
    }
    if (id === 40 || id === 43) {
      const signal = frame[config.ambitionSignal] ?? frame.bass ?? 0;
      const amount = clamp(signal) * (reducedMotion ? 0.18 : 1) * (config.ambitionGain ?? 0.8);
      ctx.translate(w * 0.5, h * 0.49);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = accent;
      ctx.lineWidth = unit * 0.005;
      if (id === 40) {
        const r = unit * (0.19 + 0.18 * amount);
        for (let i = 0; i < 7; i++) {
          ctx.globalAlpha = 0.86 - i * 0.105;
          ctx.beginPath();
          ctx.arc(0, 0, r + i * unit * (0.012 + 0.012 * amount), 0.13 + i * 0.19, 4.7 + i * 0.19);
          ctx.stroke();
        }
        if (config.ambitionCredit) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#141616";
          ctx.fillRect(-0.395 * w, 0.295 * h, 0.68 * w, 0.06 * unit);
          ctx.fillStyle = "#f8f6ee";
          ctx.font = "600 " + unit * 0.028 + "px sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(
            "Visuals by " + config.ambitionCredit,
            -0.38 * w,
            0.295 * h + 0.03 * unit,
            0.65 * w,
          );
        }
      } else if (config.ambitionStroke?.length) {
        const points = config.ambitionStroke;
        for (let i = 2; i >= 0; i--) {
          ctx.beginPath();
          points.forEach(([x, y], j) => {
            const distance = j / Math.max(points.length - 1, 1) - (config.ambitionFocus ?? 0);
            const weight = config.ambitionFocus == null ? 1 : Math.exp(-distance * distance * 42);
            const power = weight * amount;
            const scale = unit * (0.7 + 0.28 * power + i * 0.035);
            const dx = (x - 0.5) * scale,
              dy = (y - 0.5) * scale * 0.6;
            const bend = (Math.sin(j * 0.16) * 0.036 - 0.08) * power * unit;
            if (j) ctx.lineTo(dx, dy + bend);
            else ctx.moveTo(dx, dy + bend);
          });
          ctx.lineWidth = unit * (i ? 0.007 : 0.013);
          ctx.globalAlpha = i ? 0.34 / i : 1;
          ctx.strokeStyle = i ? accent : "#fffbe9";
          ctx.shadowColor = "#151512";
          ctx.shadowBlur = unit * 0.012;
          ctx.stroke();
        }
      }
    }
    if (id === 41) {
      const chapter = config.ambitionChapter ?? 0,
        radius = unit * [0.12, 0.25, 0.52][chapter];
      ctx.translate(w * 0.48, h * 0.5);
      ctx.strokeStyle = "#fff7de";
      ctx.lineWidth = unit * 0.0025;
      for (let k = 0; k <= chapter * 5; k++) {
        ctx.globalAlpha = 0.8 - 0.06 * k;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, radius * (1 - 0.065 * k), k * 0.19, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (id === 44 && config.ambitionSlate) {
      const { step, caption } = config.ambitionSlate;
      const shot = config.ambitionShot;
      const iw = shot?.videoWidth || shot?.naturalWidth,
        ih = shot?.videoHeight || shot?.naturalHeight;
      if (iw && ih && (!shot.play || shot.readyState >= 2)) {
        const scale = Math.max(w / iw, h / ih);
        ctx.drawImage(shot, (w - iw * scale) / 2, (h - ih * scale) / 2, iw * scale, ih * scale);
      }
      ctx.fillStyle = "#101411";
      ctx.fillRect(w * 0.08, h * 0.12, w * 0.73, unit * 0.088);
      ctx.fillStyle = "#fcf9ee";
      ctx.font = "600 " + unit * 0.034 + "px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("0" + step + "  /  " + caption, w * 0.107, h * 0.12 + unit * 0.044, w * 0.677);
    }
  } finally {
    ctx.restore();
  }
}
