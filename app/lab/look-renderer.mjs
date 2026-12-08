import { worldFor } from "./worlds.mjs";
import { drawWorld } from "./world-renderer.mjs";
import {
  TAU,
  byline,
  contrast,
  disc,
  glow,
  gradient,
  grain,
  headline,
  lerp,
  material,
  mix,
  noise,
  rect,
  sample,
  segment,
  typeset,
  unit,
} from "./look-tools.mjs";

const editions = [
  [stacked, "#162994", "#ff6948"],
  [needle, "#eee7d7", "#13704e"],
  [scan, "#111018", "#ff6e47"],
  [threads, "#eae7d8", "#bd3419"],
  [orbit, "#0b080e", "#ff4526"],
  [seam, "#080616", "#fe854e"],
  [consoleDesk, "#191714", "#fa6c32"],
  [sleeve, "#eddbbd", "#ff5045"],
  [tube, "#031516", "#92ffdc"],
  [duotone, "#ece3ce", "#1d39c3"],
  [cells, "#140d1e", "#ff7336"],
  [paperCut, "#efd749", "#2842ae"],
  [concert, "#0f0c11", "#f23437"],
  [pixelSea, "#17143b", "#ffad77"],
];

function fullHex(value, fallback) {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  if (/^#[0-9a-f]{3}$/i.test(value)) return value.replace(/[0-9a-f]/gi, (digit) => digit + digit);
  return fallback;
}

export function drawLabLook(ctx, frame) {
  const [draw, stock, ink] = editions[frame.look - 1] || editions[0];
  const { width, height } = frame;
  if (!(width > 0 && height > 0)) return;
  const scale = Math.min(width, height) / 720;
  const paper = fullHex(frame.paper, stock);
  const accent = fullHex(frame.accent, ink);
  const intensity = unit(frame.intensity ?? 0.8) * (frame.reducedMotion ? 0.26 : 1);
  const f = {
    ...frame,
    w: width / scale,
    h: height / scale,
    paper,
    accent,
    fg: contrast(paper),
    title: String(frame.title ?? "Melody to master"),
    artist: frame.artist || "",
    metadata: [frame.bpm && frame.bpm + " BPM", frame.key].filter(Boolean).join(" / "),
    progress: unit(frame.progress ?? frame.time / frame.duration),
    bass: unit(frame.bass) * intensity,
    mid: unit(frame.mid) * intensity,
    treble: unit(frame.treble) * intensity,
    attack: unit(frame.attack) * intensity,
    gesture: unit(frame.gesture ?? 0.5),
    intensity,
    waveAt: (t) => ((sample(frame.wave, t, 128) - 128) / 128) * intensity,
  };
  ctx.save();
  try {
    ctx.scale(scale, scale);
    rect(ctx, 0, 0, f.w, f.h, paper);
    if (worldFor(frame.look)) drawWorld(ctx, f);
    else draw(ctx, f);
    grain(ctx, f.w, f.h, [2, 4, 10, 12].includes(frame.look) ? 0.092 : 0.045);
  } finally {
    ctx.restore();
  }
}

function stacked(c, f) {
  const { w, h, fg, accent, paper, bass, attack, mid } = f;
  const x = 0.09 * w,
    width = 0.76 * w;
  segment(c, x, 0.11 * h, x + width, 0.11 * h, fg, 2);
  for (let i = 0; i < 156; i++) {
    const t = i / 155,
      level = sample(f.peaks, t);
    const height = Math.max(2, h * 0.075 * level * level);
    rect(c, x + width * t, 0.175 * h - height / 2, width / 210, height, t < f.progress ? accent : fg);
  }
  segment(c, x + f.progress * width, 0.125 * h, x + f.progress * width, 0.226 * h, accent, 3);
  headline(c, f, x, 0.32 * h, width, Math.min(195, 0.16 * h), fg);
  byline(c, f, x, 0.44 * h, width, fg);
  for (let i = 0; i <= 12; i++) {
    const y = h * (0.489 + i * 0.025);
    segment(c, 0, y, w, y, mix(paper, fg, 0.23), 0.8);
  }
  const y = 0.64 * h;
  const half = h * 0.12 * (0.35 + f.gesture * 0.88);
  const woven = f.lookMode === "woven";
  for (let n = 0; n < (woven ? 17 : 5); n++) {
    const v = n / (woven ? 16 : 4) - 0.5;
    c.strokeStyle = Math.abs(v) < 0.02 ? fg : mix(paper, accent, 0.94 - Math.abs(v) * 0.45);
    c.lineWidth = Math.abs(v) < 0.02 ? 5 : 2;
    c.beginPath();
    for (let j = 0; j <= 204; j++) {
      const t = j / 204,
        u = (t - 0.5) * 2;
      const env = Math.exp(-u * u * (6 - 3 * bass));
      const shape = Math.sin(u * 13 + v * (woven ? 7 : 0.6) + bass * 0.7);
      const value = shape * (0.34 + 0.77 * bass + attack * 0.33) + f.waveAt(t) * 0.54 + v * mid;
      c.lineTo(t * w, y + half * env * value);
    }
    c.stroke();
  }
  disc(c, 0.5 * w, y, 6 + attack * 18, accent, fg, 1.5);
}

function needle(c, f) {
  const { w, h, fg, paper, accent, bass, attack, gesture } = f;
  const x = w * (0.48 + 0.31 * gesture),
    y = h * 0.48;
  headline(c, f, 0.085 * w, 0.198 * h, 0.74 * w, 0.14 * h, fg, "left", "barlow");
  const span = Math.min(0.25 * w, 0.15 * h);
  for (let i = 0; i < 42; i++) {
    const t = i / 41,
      level = sample(f.history, t, 0) * f.intensity;
    const px = lerp(-span, x, t),
      radius = span * (0.12 + 0.47 * level + 0.34 * t);
    const py = y + 0.25 * span * Math.sin(t * 9) * (0.48 + level);
    const ink = [accent, "#7255ca", "#e48029"][i % 3];
    glow(c, px, py, radius * 1.4, radius * 1.1, ink, 0.16);
    if (i % 3 === 0) disc(c, px, py, radius, null, mix(paper, ink, 0.78), 1.4);
  }
  glow(c, x, y, span * (0.48 + bass), span * 1.62, accent, 0.82);
  disc(c, x, y, span * (0.71 + 0.4 * bass), null, accent, 5);
  disc(c, x, y, span * (0.65 + 0.4 * bass), null, accent, 1.3);
  segment(c, x, 0.29 * h, x, 0.688 * h, fg, 1.4);
  segment(c, 0, y, w, y, fg, 0.85);
  for (let j = 0; j < 96; j++) {
    const u = noise(j),
      r = span * (0.33 + u + attack * 1.1),
      a = TAU * noise(j + 99);
    disc(c, x + Math.cos(a) * r, y + Math.sin(a) * r, noise(374 + j) * (1.5 + 5 * attack), accent);
  }
  disc(c, x, y, 6 + attack * 15, fg);
  byline(c, f, 0.085 * w, 0.745 * h, 0.76 * w, fg, "right");
}

function scan(c, f) {
  const { w, h, fg, paper, accent, attack } = f;
  const x = 0.09 * w,
    y = 0.13 * h,
    width = 0.77 * w,
    height = 0.495 * h;
  const steps = 131,
    progress = f.lookMode === "proof" ? 1 : f.progress;
  rect(c, x, y, width, height, mix(paper, accent, 0.08));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      a = t * TAU;
    const peak = sample(f.peaks, t);
    const span = width * (0.07 + 0.21 * peak * peak) * (0.45 + f.gesture * 0.75);
    const px = x + width * (0.5 + 0.124 * Math.sin(a * 1.75) + 0.043 * Math.sin(a * 7.5));
    const py = y + height * t;
    const opacity = t <= progress ? 0.98 : 0.23;
    const color = mix(accent, fg, unit(peak * peak * peak));
    const line = gradient(c, px - span, py, px + span, py, [
      [0, accent + "00"],
      [0.2, accent],
      [0.55, color],
      [1, accent + "00"],
    ]);
    rect(c, px - span, py, 2 * span, (height / steps) * 0.91, line, opacity);
  }
  if (progress < 1) {
    const py = y + height * progress;
    glow(c, x + width * 0.5, py, width * 0.69, 10 + 40 * attack, accent, 0.75);
    segment(c, x, py, x + width, py, fg, 2 + 5 * attack);
  }
  headline(c, f, x, 0.692 * h, width, 0.093 * h, fg);
  byline(c, f, x, 0.774 * h, width, fg);
}

function threads(c, f) {
  const { w, h, fg, accent, bass, treble, attack } = f;
  const x = w * 0.49,
    y = h * 0.43,
    scale = Math.min(w * 0.355, h * 0.226);
  const pull = 0.42 + f.gesture * 0.64 + bass * 0.4;
  for (let i = 0; i < 62; i++) {
    const a = noise(i) * TAU,
      b = a + 1.8 + noise(i + 113) * 3;
    const radius = (scale * (0.35 + noise(i + 93) * 0.98)) / pull;
    const dx = Math.cos(a + treble * 0.4) * radius;
    const dy = Math.sin(a + treble * 0.4) * radius;
    const bx = radius * Math.cos(b),
      by = radius * Math.sin(b);
    const p = (i / 61 - 0.5) * 32;
    c.beginPath();
    c.moveTo(x + dx * 1.4, y + dy * 1.4);
    c.bezierCurveTo(x + bx * 1.2, y + by * 0.8, x - dx * 0.4, y - dy * 0.24, x + p, y - p * 0.35);
    c.bezierCurveTo(x + bx * 0.33, y + by * 0.41, x + dx * 0.16, y + dy * 0.3, x - bx * 0.8, y - by);
    c.strokeStyle = i % 11 === 0 ? accent : fg;
    c.globalAlpha = i % 11 === 0 ? 0.85 : 0.14 + noise(188 + i) * 0.49;
    c.lineWidth = 0.75 + noise(i + 62) * 1.8;
    c.stroke();
    disc(c, x + bx * 0.24, y + by * 0.24, noise(i + 104) * (1 + 4 * attack), fg);
  }
  c.globalAlpha = 1;
  disc(c, x, y, 4 + attack * 15, accent);
  rect(
    c,
    0,
    h * 0.554,
    w,
    h * 0.446,
    gradient(c, 0, h * 0.554, 0, h * 0.747, [
      [0, f.paper + "00"],
      [0.53, f.paper + "a8"],
      [1, f.paper],
    ]),
  );
  headline(c, f, 0.83 * w, 0.683 * h, 0.7 * w, 0.103 * h, fg, "right", "bodoni");
  byline(c, f, 0.09 * w, 0.776 * h, 0.74 * w, fg, "right");
}

function orbit(c, f) {
  const { w, h, fg, accent, bass, mid, treble, attack } = f;
  const x = 0.505 * w,
    y = 0.466 * h,
    radius = Math.min(0.344 * w, 0.21 * h) * (0.83 + 0.25 * bass);
  glow(c, x, y, radius * 1.52, radius * 1.46, accent, 0.14 + 0.14 * bass);
  const tilt = (f.gesture - 0.5) * 1.7 + 0.14 * mid;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  for (let i = 0; i < 44; i++) {
    const t = i / 44,
      angle = t * TAU;
    const width = radius * (0.05 + 0.87 * Math.abs(Math.sin(angle * 0.5)));
    c.beginPath();
    c.ellipse(0, 0, width, radius, 0.13 * Math.sin(angle * 4 + mid) + treble * 0.24, 0, TAU);
    c.strokeStyle = accent;
    c.globalAlpha = 0.23 + 0.56 * t;
    c.lineWidth = 0.8 + attack * 1.4;
    c.stroke();
  }
  c.globalAlpha = 1;
  disc(c, 0, 0, radius, null, accent, 2);
  segment(c, -w, 0, w, 0, accent, 1);
  glow(c, 0, 0, radius * (0.54 + attack), radius * (0.06 + 0.4 * attack), accent, 0.96);
  glow(c, 0, 0, radius * (0.26 + attack), radius * 0.03, fg, 0.97);
  disc(c, 0, 0, 4 + 14 * attack, fg);
  disc(c, -radius * 1.16, 0, radius * 0.12, null, accent, 2);
  c.restore();
  headline(c, f, 0.47 * w, 0.175 * h, 0.74 * w, 0.111 * h, fg, "center", "manrope");
  byline(c, f, 0.09 * w, 0.76 * h, 0.76 * w, fg);
}

function seam(c, f) {
  const { w, h, accent, fg, bass, mid, attack, treble } = f;
  const y = h * 0.548,
    center = w * (0.49 + 0.034 * mid);
  const reach = w * (0.24 + f.gesture * 0.58);
  glow(c, center, y, reach, h * (0.068 + 0.19 * bass), accent, 0.62);
  glow(c, center, y, reach * 1.4, h * 0.054, "#7822ff", 0.64);
  for (let i = 0; i < 36; i++) {
    const u = noise(i + 5),
      x = center + reach * (u - 0.5);
    const height =
      (0.015 + 0.155 * attack + 0.067 * treble) * h * noise(i) * (0.26 + Math.abs(f.waveAt(u)));
    const ink = i % 5 === 0 ? accent : fg;
    glow(c, x, y, 2 + noise(i + 31) * 9, height * 1.5, ink, 0.68);
    const dx = f.lookMode === "fan" ? (x - center) * 0.56 : 0;
    segment(c, x - dx, y + height, x + dx, y - height, ink, 0.55 + noise(i + 42) * 1.8);
  }
  segment(c, 0, y, w, y, accent, 4 + 7 * bass);
  segment(c, 0, y, w, y, fg, 1.5);
  glow(c, center, y, reach * 0.57, 3 + 14 * attack, fg);
  headline(c, f, 0.09 * w, 0.265 * h, 0.76 * w, Math.min(0.22 * h, 220), fg, "left", "barlow");
  byline(c, f, 0.09 * w, 0.72 * h, 0.76 * w, fg, "right");
}

function consoleDesk(c, f) {
  const { w, h, paper, accent, fg, bass, mid, treble } = f;
  const vanishingX = w * (0.15 + 0.7 * f.gesture),
    vanishingY = h * 0.25;
  const at = (lane, depth) => vanishingX + lane * (0.028 + 0.148 * depth) * w;
  const depthY = (depth) => vanishingY + h * (0.11 + 0.65 * depth * depth);
  const illumination = gradient(c, 0, 0.3 * h, 0, h, [
    [0, "#a29c86"],
    [0.25, "#595946"],
    [1, "#24211e"],
  ]);
  rect(c, 0, 0.348 * h, w, 0.66 * h, illumination);
  for (let lane = -8; lane <= 8; lane++) {
    segment(c, at(lane, 0), depthY(0), at(lane, 1.1), depthY(1.1), paper, 2);
    const channel = lane + 0.5;
    const level = [bass, mid, treble][Math.abs(lane) % 3];
    for (let j = 0; j < 9; j++) {
      const step = 0.14 + j * 0.028;
      const light = j / 9 < level + 0.14 ? (j < 6 ? "#c3ee91" : accent) : "#34352c";
      segment(
        c,
        at(channel - 0.18, step),
        depthY(step),
        at(channel + 0.18, step),
        depthY(step),
        light,
        2.8,
      );
    }
    const amount = 0.66 - 0.19 * level;
    segment(c, at(channel, 0.45), depthY(0.45), at(channel, 0.7), depthY(0.7), paper, 6);
    const sliderX = at(channel, amount),
      sliderY = depthY(amount);
    rect(c, sliderX - 19, sliderY - 5, 38, 15, "#171613");
    rect(c, sliderX - 19, sliderY - 9, 38, 11, "#eadfbf");
    rect(c, sliderX - 19, sliderY - 5, 38, 2, paper);
  }
  for (const depth of [0.81, 0.97]) {
    for (let lane = -7; lane <= 7; lane++) {
      const x = at(lane + 0.5, depth),
        y = depthY(depth),
        radius = depth * 46;
      const active = (lane === -1 || lane === 2) && depth < 0.9;
      const fill = active ? accent : "#393934";
      const shade = gradient(c, x - radius, 0, x + radius, 0, [
        [0, "#100f0c"],
        [0.38, fill],
        [1, "#0c0c09"],
      ]);
      glow(c, x + radius * 0.66, y + 15, radius * 2.2, radius, paper, 0.92);
      rect(c, x - radius, y - 46, radius * 2, 51, shade);
      c.beginPath();
      c.ellipse(x, y - 46, radius, radius * 0.45, 0, 0, TAU);
      c.fillStyle = fill;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = "#b0a587";
      c.stroke();
      segment(c, x, y - 46, x + radius * 0.7 * Math.sin(lane + mid), y - 56, fg, 4);
    }
  }
  c.save();
  c.translate(0.47 * w, 0.208 * h);
  c.rotate(-0.034);
  rect(c, -0.395 * w, -0.103 * h, 0.79 * w, 0.206 * h, "#e8dfbc");
  headline(c, f, -0.365 * w, -0.025 * h, 0.71 * w, 0.108 * h, "#201b14", "left", "barlow");
  byline(c, f, -0.365 * w, 0.061 * h, 0.71 * w, "#201b14");
  c.restore();
}

function sleeve(c, f) {
  const { w, h, fg, accent, bass, mid, attack } = f;
  const x = w * 0.47,
    y = h * 0.494;
  const radius = Math.min(0.437 * w, 0.24 * h);
  const angle = (f.gesture - 0.5) * TAU + mid * 0.34;
  glow(c, x + 22, y + 28, radius * 1.25, radius * 1.24, "#17151b", 0.62);
  disc(c, x, y, radius, "#17161b", "#15151a", 3);
  c.save();
  c.clip();
  for (let i = 0; i < 4; i++) {
    const a = angle + (i * TAU) / 4;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    const beam = gradient(c, 0, -radius * 0.5, 0, radius * 0.5, [
      [0, "#fffdf100"],
      [0.37, accent + "66"],
      [0.49, "#d2f7ebbb"],
      [0.6, "#ac95fd99"],
      [1, "#ffffff00"],
    ]);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(radius, -radius * 0.53);
    c.lineTo(radius, radius * 0.53);
    c.closePath();
    c.globalAlpha = (i % 2 === 0 ? 0.88 : 0.33) + attack * 0.11;
    c.fillStyle = beam;
    c.fill();
    c.restore();
  }
  for (let i = 0; i < 65; i++) {
    disc(c, x, y, radius * (0.382 + 0.0094 * i), null, i % 7 === 0 ? "#fcfff64a" : "#00000052", 1.2);
  }
  c.restore();
  disc(c, x, y, radius * 0.356, accent, "#fff5cb", 2);
  c.save();
  c.clip();
  const labelSize = 0.72 * radius;
  if (!material(c, f.materialImage, x - labelSize / 2, y - labelSize / 2, labelSize, labelSize)) {
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12,
        r = radius * (0.22 + bass * 0.052);
      segment(
        c,
        x + Math.cos(a) * 0.09 * radius,
        y + Math.sin(a) * 0.09 * radius,
        x + Math.cos(a) * r,
        y + Math.sin(a) * r,
        contrast(accent),
        4,
      );
    }
  }
  c.restore();
  disc(c, x, y, radius * 0.04, "#141415", "#eee5ce", 1.4);
  headline(c, f, 0.086 * w, 0.172 * h, 0.77 * w, 0.105 * h, fg, "left", "manrope");
  byline(c, f, 0.086 * w, 0.774 * h, 0.77 * w, fg);
}

// Shape the entire line before bending the glass. Slicing the finished lettering
// keeps ligatures, accents and joined scripts intact while the signal changes.
let screenType;
function phosphor(block, width, accent) {
  if (typeof document === "undefined") return null;
  if (screenType?.spec === block && screenType.accent === accent) return screenType.canvas;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(block.size * (block.lines.length + 0.45));
  const g = canvas.getContext("2d");
  g.font = block.font;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = accent;
  block.lines.forEach((line, n) => {
    const center = canvas.height / 2 + (n - (block.lines.length - 1) / 2) * block.size;
    g.fillText(line, canvas.width / 2, center, width * 0.98);
  });
  screenType = { spec: block, canvas, accent };
  return canvas;
}

function tube(c, f) {
  const { w, h, paper, bass, attack } = f;
  const accent = f.lookMode === "amber" ? "#ffbf5f" : f.accent;
  const x = w * 0.47,
    y = h * 0.437;
  const bend = (f.gesture - 0.4) * 0.15 + 0.03 * bass;
  const face = f.font || "barlow";
  const title = face === "bodoni" ? f.title : f.title.toUpperCase();
  const block = typeset(c, title, w * 0.736, Math.min(0.31 * h, 320), face, 2);
  rect(c, 0, 0, w, h, "#090a0b");
  c.save();
  c.beginPath();
  c.roundRect(w * 0.041, h * 0.06, w * 0.918, h * 0.88, 60);
  c.clip();
  rect(c, 0, 0, w, h, paper);
  glow(c, x, y, w * 0.7, h * 0.614, accent, 0.18 + bass * 0.15);
  const type = phosphor(block, w * 0.75, accent);
  if (type) {
    const pitch = Math.max(1, Math.ceil(type.width / 144));
    for (let i = 0; i < type.width; i += pitch) {
      const dx = ((i + pitch / 2) / type.width) * 2 - 1;
      const width = Math.min(pitch, type.width - i);
      const height = type.height * (1 + 0.2 * dx * dx * f.gesture);
      const left = x - type.width / 2 + i;
      const top = y - height / 2 + dx * dx * bend * h;
      c.globalAlpha = 0.26;
      c.drawImage(type, i, 0, width, type.height, left + 4 + attack * 12, top + 2, width + 0.3, height);
      c.globalAlpha = 1;
      c.drawImage(type, i, 0, width, type.height, left, top, width + 0.45, height);
    }
  } else {
    headline(c, f, x, y, w * 0.736, Math.min(0.31 * h, 320), accent, "center", face);
  }
  byline(c, f, 0.113 * w, 0.718 * h, 0.734 * w, accent);
  for (let i = 0; i < w; i += 4) rect(c, i, 0, 1, h, "#0e1226", 0.42);
  for (let i = 0; i < h; i += 6) rect(c, 0, i, w, 1.4, "#0b1013", 0.39);
  glow(c, 0.29 * w, 0.09 * h, 0.41 * w, 0.09 * h, "#d9ffff", 0.15);
  c.restore();
}

const halftones = new WeakMap();
function dotsFor(image, columns, rows) {
  if (!image || typeof document === "undefined") return null;
  const cache = halftones.get(image) || new Map();
  const key = columns + "x" + rows;
  if (cache.has(key)) return cache.get(key);
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = columns;
  sampleCanvas.height = rows;
  const g = sampleCanvas.getContext("2d");
  if (!material(g, image, 0, 0, columns, rows)) return null;
  const pixels = g.getImageData(0, 0, columns, rows).data;
  const values = new Float32Array(columns * rows);
  for (let i = 0; i < values.length; i++) {
    values[i] = 1 - (pixels[i * 4] * 0.3 + pixels[i * 4 + 1] * 0.59 + pixels[i * 4 + 2] * 0.11) / 255;
  }
  cache.set(key, values);
  halftones.set(image, cache);
  return values;
}

function duotone(c, f) {
  const { w, h, paper, accent, fg, mid, attack } = f;
  const top = h * 0.27,
    height = h * 0.418;
  const edge = w * (0.14 + 0.67 * f.gesture + 0.08 * attack);
  const pitch = Math.max(w, height) / 64;
  const horizontal = Math.ceil(w / pitch);
  const vertical = Math.ceil(height / pitch);
  const map = dotsFor(f.materialImage, horizontal, vertical);
  c.save();
  c.beginPath();
  c.rect(0, top, w, height);
  c.clip();
  for (let row = 0; row < vertical; row++) {
    const y = top + row * pitch;
    const cut = edge + pitch * (noise(row) * 2.6 + Math.sin(0.25 * row + mid) * 2);
    rect(c, 0, y, cut, pitch + 1, accent);
    for (let col = 0; col < horizontal; col++) {
      const x = (col + 0.5) * pitch;
      const u = col / horizontal - 0.5,
        v = row / vertical - 0.5;
      const intensity = map
        ? map[row * horizontal + col]
        : 0.5 + 0.49 * Math.sin(53 * Math.hypot(u, v) + Math.sin(9 * u + mid) * 4);
      const radius = pitch * (0.04 + 0.63 * intensity);
      if (radius > 1) disc(c, x, y + pitch / 2, radius, x > cut ? accent : paper);
    }
  }
  c.restore();
  headline(c, f, 0.081 * w, 0.175 * h, 0.771 * w, 0.13 * h, fg);
  byline(c, f, 0.081 * w, 0.745 * h, 0.771 * w, fg, "right");
}

function cells(c, f) {
  const { w, h, accent, bass, mid, treble, attack } = f;
  const extent = Math.min(0.82 * w, 0.5 * h),
    p = extent / 17;
  const u = f.lookMode === "disperse" ? 0.68 + attack * 0.28 : attack;
  const colors = [accent, "#b563ff", "#ffce87", "#f13975"];
  glow(c, 0.47 * w, 0.493 * h, extent * 0.78, extent * 0.68, "#7934bd", 0.37);
  for (let j = -8; j <= 8; j++) {
    for (let i = -8; i <= 8; i++) {
      const seed = (j + 8) * 17 + i + 8;
      const radius = Math.hypot(i, j);
      const mask = Math.cos(radius * 1.14 + mid * 3 - i * 0.27);
      if (radius > 8.55 || mask + noise(seed) * 1.6 < 0.65 - bass) continue;
      const x = 0.47 * w + p * (i + u * 5 * (noise(seed + 100) - 0.5));
      const y = 0.493 * h + p * (j + u * 5 * (noise(seed + 321) - 0.5));
      const size = p * (0.34 + f.gesture * 0.52 + treble * 0.14) * (1 - u * 0.58);
      const ink = colors[noise(seed + 713) < 0.48 ? 0 : 1 + Math.floor(noise(seed + 519) * 3)];
      rect(c, x - size * 0.65, y - size * 0.65, size * 1.3, size * 1.3, ink, 0.2);
      rect(c, x - size * 0.5, y - size * 0.5, size, size, ink, 0.28 + 0.67 * noise(seed + 244));
      rect(c, x - size * 0.5, y - size * 0.5, size, 1.6, "#fff2cb", 0.59);
    }
  }
  headline(c, f, 0.085 * w, 0.164 * h, 0.75 * w, 0.111 * h, f.fg);
  byline(c, f, 0.085 * w, 0.771 * h, 0.75 * w, f.fg);
}

function paperCut(c, f) {
  const { w, h, fg, accent, mid, attack } = f;
  const x = 0.465 * w,
    y = 0.45 * h;
  const width = Math.min(0.72 * w, 0.72 * h),
    height = 0.43 * h;
  c.save();
  c.translate(x, y);
  c.rotate(0.085);
  rect(c, -width * 0.48, -height * 0.5, width, height, "#171912");
  c.rotate(-0.157);
  rect(c, -width * 0.52, -height * 0.5, width, height, "#f5e9d3");
  c.translate((f.gesture - 0.5) * width * 0.18, mid * height * 0.046);
  c.beginPath();
  if (f.lookMode === "oval") {
    c.ellipse(0, 0, width * 0.45, height * 0.44, -0.11, 0, TAU);
  } else {
    for (let i = 0; i < 72; i++) {
      const t = i / 71;
      c.lineTo(width * (t - 0.5), height * (-0.45 + noise(i) * 0.037 + 0.035 * Math.sin(t * 11)));
    }
    for (let i = 71; i >= 0; i--) {
      const t = i / 71;
      c.lineTo(width * (t - 0.5), height * (0.42 + noise(i + 81) * 0.044));
    }
    c.closePath();
  }
  c.clip();
  rect(c, -width / 2, -height / 2, width, height, accent);
  if (!material(c, f.materialImage, -width / 2, -height / 2, width, height)) {
    disc(c, 0, 0, width * 0.37, "#ff562b");
    disc(c, 0, 0, width * 0.29, "#f5e9d3");
    disc(c, width * 0.048, 0, width * 0.18, "#131514");
    disc(c, width * 0.1, -width * 0.072, width * 0.039, "#f5e9d3");
    for (let i = 0; i < 32; i++) {
      const py = ((i - 16) * height) / 32;
      rect(c, -width / 2, py, width, 0.93, "#141519", 0.3);
    }
  }
  c.restore();
  c.save();
  c.translate(0.47 * w, 0.596 * h);
  c.rotate(-0.064 + 0.013 * attack);
  rect(c, -0.38 * w, -0.065 * h, 0.76 * w, 0.13 * h, "#f7efdb");
  headline(c, f, 0, 0, 0.69 * w, 0.105 * h, "#171410", "center", "barlow");
  c.restore();
  byline(c, f, 0.09 * w, 0.748 * h, 0.74 * w, fg);
}

function concert(c, f) {
  const { w, h, fg, accent, paper, bass, mid, attack } = f;
  const bright = unit(0.06 + 0.64 * f.gesture + 0.24 * bass + 0.19 * attack);
  const red = mix(paper, accent, bright);
  rect(
    c,
    0,
    0,
    w,
    h,
    gradient(c, 0, 0, w, h, [
      [0, paper],
      [0.5, red],
      [1, paper],
    ]),
  );
  glow(c, w * (0.23 + 0.54 * f.gesture), 0.32 * h, w * 0.58, h * 0.69, accent, bright + 0.25);
  c.save();
  if (f.materialImage) {
    c.globalAlpha = 0.4 + 0.47 * bright;
    material(c, f.materialImage, 0, 0, w, h);
    c.globalCompositeOperation = "multiply";
    rect(c, 0, 0, w, h, accent, 0.62);
  } else {
    c.translate(0.424 * w, 0.464 * h);
    c.scale(Math.min(0.83, h / 1080), Math.min(0.83, h / 1080));
    // Profile, shoulder, hand and the microphone share one cut-paper silhouette.
    c.fillStyle = mix(accent, "#100b0e", 0.68 + 0.3 * bright);
    c.beginPath();
    c.moveTo(-229, 482);
    c.bezierCurveTo(-192, 256, -218, 134, -182, 20);
    c.quadraticCurveTo(-167, -48, -90, -58);
    c.lineTo(-77, -104);
    c.bezierCurveTo(-157, -217, -67, -298, 6, -269);
    c.bezierCurveTo(77, -286, 94, -228, 90, -180);
    c.lineTo(113, -145);
    c.lineTo(94, -140);
    c.lineTo(92, -108);
    c.quadraticCurveTo(88, -84, 51, -89);
    c.lineTo(43, -53);
    c.lineTo(99, -19);
    c.lineTo(121, 48);
    c.lineTo(167, -69);
    c.quadraticCurveTo(143, -130, 175, -124);
    c.quadraticCurveTo(235, -124, 212, -73);
    c.lineTo(171, 122);
    c.quadraticCurveTo(151, 158, 104, 125);
    c.lineTo(142, 482);
    c.closePath();
    c.fill();
    disc(c, 125, -123, 22, c.fillStyle);
    segment(c, 128, -123, 275, -100, c.fillStyle, 18);
    segment(c, 124, -134, 220, -119, mix(accent, paper, 0.5), 2);
    c.beginPath();
    c.moveTo(-182, 20);
    c.quadraticCurveTo(-167, -48, -90, -58);
    c.lineTo(-77, -104);
    c.bezierCurveTo(-157, -217, -67, -298, 6, -269);
    c.strokeStyle = accent;
    c.lineWidth = 4 + mid * 8;
    c.stroke();
  }
  c.restore();
  rect(
    c,
    0,
    0.46 * h,
    w,
    0.54 * h,
    gradient(c, 0, h * 0.46, 0, h * 0.78, [
      [0, paper + "00"],
      [0.45, paper + "a5"],
      [1, paper],
    ]),
  );
  headline(c, f, 0.47 * w, 0.654 * h, 0.755 * w, 0.131 * h, fg, "center", "bodoni");
  byline(c, f, 0.091 * w, 0.773 * h, 0.749 * w, fg);
}

function pixelSea(c, f) {
  const { w, h, accent, paper, fg, bass, mid, attack } = f;
  const horizon = h * (0.44 + 0.136 * f.gesture);
  const sky = gradient(c, 0, 0, 0, horizon, [
    [0, paper],
    [0.6, "#5a4b96"],
    [1, accent],
  ]);
  rect(c, 0, 0, w, horizon, sky);
  const step = Math.min(w, h) / 129;
  // Leave room for both title lines at the highest tide, including square crops.
  const r = Math.min(154, (horizon - 0.243 * h) / 2.08) * (1 + bass * 0.142);
  const x = 0.47 * w,
    y = horizon - 0.82 * r;
  glow(c, x, y, r * 1.8, r * 1.6, accent, 0.56);
  for (let j = 0; j < 44; j++) {
    const px = w * noise(j),
      py = horizon * noise(j + 118);
    rect(c, px, py, step, step, fg, 0.32 + noise(j + 80) * 0.54);
  }
  // Quantized vertical bands suggest a curved chrome surface.
  const colors = [
    "#231f42",
    "#44417d",
    "#7974b4",
    "#b4e0e1",
    "#fdf5d8",
    accent,
    paper,
    "#6961bf",
    "#a3cfdb",
  ];
  for (let j = -Math.floor(r / step); j <= Math.floor(r / step); j++) {
    const v = (j * step) / r;
    const n = Math.floor((Math.sqrt(1 - v * v) * r) / step);
    for (let i = -n; i <= n; i++) {
      const u = (i * step) / r;
      const k = v + 0.27 * u * u + 0.08 * Math.sin(5 * u + mid);
      const index = Math.floor(unit(0.58 + 0.58 * k) * (colors.length - 1));
      const shine = Math.hypot(u + 0.29, v + 0.56) < 0.11 + attack * 0.081;
      rect(c, x + i * step, y + j * step, step + 0.4, step + 0.4, shine ? "#fffedd" : colors[index]);
    }
  }
  rect(c, 0, horizon, w, h - horizon, paper);
  for (let i = 0; i < 70; i++) {
    const v = i / 70,
      py = horizon + Math.floor((v * v * (h - horizon)) / step) * step;
    const broken = f.lookMode === "broken";
    const center = x + step * Math.floor((noise(i) - 0.5) * (broken ? 24 : 7) + f.waveAt(v) * 10);
    const length = step * Math.round((r / step) * (1.7 - 0.87 * v) * (0.31 + 0.69 * noise(i + 21)));
    rect(
      c,
      center - length / 2,
      py,
      length,
      step * (broken ? 0.65 : 1),
      i % 3 ? accent : "#9cd2eb",
      1 - v,
    );
    rect(c, noise(i + 184) * w, py, step * (2 + noise(i + 71) * 11), step, "#5c67bd", 0.4);
  }
  headline(c, f, 0.47 * w, 0.178 * h, 0.744 * w, 0.125 * h, fg, "center", "barlow");
  rect(
    c,
    0,
    h * 0.67,
    w,
    h * 0.15,
    gradient(c, 0, h * 0.67, 0, h * 0.777, [
      [0, paper + "00"],
      [1, paper],
    ]),
  );
  byline(c, f, 0.085 * w, 0.76 * h, 0.76 * w, fg);
}
