import { revisions, worldFor } from "./worlds.mjs";
import { lensFinish } from "./lens-finish.mjs";
import { credits, polygon, star } from "./world-tools.mjs";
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
  label,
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

// Review keys are permanent, even when the scene behind a key evolves.
const refinedLooks = new Set(revisions);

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
  const intensity = unit(frame.intensity ?? 0.68) * (frame.reducedMotion ? 0.26 : 1);
  const refined = refinedLooks.has(frame.look);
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
    attack: Math.max(unit(frame.attack), refined ? unit(frame.impact) : 0) * intensity,
    kick: frame.reducedMotion ? 0 : unit(frame.kick ?? frame.attack) * intensity,
    snare: frame.reducedMotion ? 0 : unit(frame.snare ?? frame.attack) * intensity,
    footing: frame.reducedMotion || !intensity ? 0 : (frame.footing ?? 0),
    jumpHeight: frame.reducedMotion ? 0 : unit(frame.jumpHeight) * intensity,
    landing: frame.reducedMotion ? 0 : unit(frame.landing) * intensity,
    bandAt: (u) =>
      unit(sample(frame.bands, u, u < 0.23 ? frame.bass : u < 0.65 ? frame.mid : frame.treble)) *
      intensity,
    gesture: unit(frame.gesture ?? 0.5),
    intensity,
    motionTime: frame.reducedMotion ? 0 : frame.time || 0,
    waveAt: (t) => ((sample(frame.wave, t, 128) - 128) / 128) * intensity,
  };
  ctx.save();
  try {
    ctx.scale(scale, scale);
    rect(ctx, 0, 0, f.w, f.h, paper);
    if (worldFor(frame.look)) drawWorld(ctx, f);
    else draw(ctx, f);
    if (refined) lensFinish(ctx, f);
    grain(
      ctx,
      f.w,
      f.h,
      refined ? 0.064 + f.treble * 0.04 : [2, 4, 12].includes(frame.look) ? 0.092 : 0.045,
      refined ? Math.floor(f.motionTime * 14) : 0,
    );
  } finally {
    ctx.restore();
  }
}

function stacked(c, f) {
  const { w, h, fg, accent, paper, bass, attack, mid, treble, motionTime } = f;
  const left = w * 0.085;
  const width = w * 0.83;
  const center = h * 0.59;
  const woven = f.lookMode !== "single";
  const count = woven ? 11 : 1;
  const height = h * (0.14 + f.gesture * 0.095);
  const positions = Array.from({ length: count }, (_, strand) => {
    const phase = ((strand + 0.5) / count) * TAU;
    return Array.from({ length: 100 }, (_, column) => {
      const u = column / 99;
      const angle = phase + u * (5.5 + f.gesture * 3.8) + motionTime * 0.85;
      const envelope = 0.24 + Math.sin(Math.PI * u) * (0.43 + bass * 0.24 + f.bandAt(u) * 0.29);
      const twist = Math.sin(angle + Math.sin(u * 13 - motionTime) * mid * 0.66);
      return {
        y: center + height * envelope * twist + height * f.waveAt(u) * 0.28,
        depth: Math.cos(angle),
      };
    });
  });
  glow(c, w / 2, center, w * 0.63, height * 1.9, accent, 0.14 + bass * 0.13);
  // Group short fiber segments by depth. Rear fibers are painted first at crossings.
  const steps = 10;
  const paths = typeof Path2D === "function" ? Array.from({ length: steps }, () => new Path2D()) : null;
  const inks = Array.from({ length: steps }, (_, i) => {
    const light = i / (steps - 1);
    return mix(mix(paper, accent, 0.43 + light * 0.56), fg, light ** 4 * 0.69);
  });
  for (const strand of positions) {
    for (let column = 1; column < strand.length; column++) {
      const point = strand[column];
      const depth = Math.round(((point.depth + 1) / 2) * (steps - 1));
      const x = left + (width * column) / 99;
      const previousY = strand[column - 1].y;
      if (paths) {
        paths[depth].moveTo(x - width / 99, previousY);
        paths[depth].lineTo(x + 0.5, point.y);
      } else {
        segment(c, x - width / 99, previousY, x + 0.5, point.y, inks[depth], 2 + depth * 0.55);
      }
    }
  }
  if (paths) {
    for (const [i, path] of paths.entries()) {
      c.strokeStyle = inks[i];
      c.lineWidth = 2 + i * (0.54 + treble * 0.08);
      c.stroke(path);
    }
  }
  for (const [i, strand] of positions.entries()) {
    const level = f.bandAt(i / count);
    const u = (motionTime * (0.14 + i * 0.013) + i * 0.36) % 1;
    const dot = strand[Math.round(u * 99)];
    const x = left + width * u;
    glow(c, x, dot.y, 18 + level * 38, 12 + attack * 42, accent, 0.39 + level * 0.48);
    disc(c, x, dot.y, 2 + level * 6, fg);
  }
  const marker = left + width * f.progress;
  segment(c, marker, center - height * 1.23, marker, center + height * 1.23, fg, 1.5);
  // Pin a little pearl to each crossing, even between samples.
  const column = Math.min(98, Math.floor(f.progress * 99));
  for (const strand of positions) {
    const y = lerp(strand[column].y, strand[column + 1].y, f.progress * 99 - column);
    const r = 2.5 + 5 * f.snare;
    disc(c, marker, y, r, fg, paper, 1.4);
  }
  disc(c, marker, center, 4 + attack * 9, accent, fg, 1.3);
  for (let i = 0; i < 104; i++) {
    const u = i / 103;
    const level = sample(f.peaks, u);
    const bar = 2 + h * 0.048 * level;
    rect(c, left + width * u, h * 0.86 - bar / 2, width / 183, bar, u <= f.progress ? accent : fg);
  }
  headline(c, f, left, h * 0.18, width, h * 0.15, fg);
  byline(c, f, left, h * 0.302, width, fg);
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
  const { w, h, fg, accent, bass, mid, treble, attack, motionTime: t } = f;
  const x = w * 0.5;
  const y = h * 0.49;
  const radius = Math.min(w * 0.335, h * 0.235);
  glow(c, x, y, radius * 2, radius * 1.8, accent, 0.17 + bass * 0.22);
  c.save();
  c.translate(x, y);
  // Tilt the entire system around a stable axis. Keep the type upright.
  c.rotate((f.gesture - 0.5) * Math.PI * 0.79);
  disc(c, 0, 0, radius, "#0c0d19", accent, 1.8);
  c.save();
  c.clip();
  for (let i = -9; i <= 9; i++) {
    const lat = i / 10;
    const rx = radius * Math.sqrt(1 - lat * lat);
    const py = radius * lat;
    const twist = Math.sin(i * 0.3 + t * 0.9) * (17 + mid * 41);
    c.beginPath();
    c.moveTo(-rx, py);
    c.bezierCurveTo(-rx * 0.34, py + twist, rx * 0.34, py - twist * 0.8, rx, py);
    c.strokeStyle = mix(accent, fg, 0.17 + treble * 0.26);
    c.globalAlpha = 0.43 + mid * 0.26;
    c.lineWidth = 1.8;
    c.stroke();
  }
  c.globalAlpha = 1;
  for (let j = 0; j < 9; j++) {
    const phase = t * 0.98 + (j * Math.PI) / 9;
    c.beginPath();
    c.ellipse(0, 0, Math.max(2, radius * Math.abs(Math.cos(phase))), radius, 0, 0, TAU);
    c.strokeStyle = accent + "99";
    c.lineWidth = 1.7 + bass;
    c.stroke();
  }
  // Lights on the front hemisphere travel with the rotating meridians.
  for (let i = 0; i < 280; i++) {
    const a = TAU * noise(i + 34) + t * 0.61;
    if (Math.cos(a) < 0) continue;
    const v = noise(i + 73) * 1.88 - 0.94;
    const px = radius * Math.sqrt(1 - v * v) * Math.sin(a);
    const light = f.bandAt((v + 1) * 0.5);
    disc(c, px, radius * v, 1.2 + light * 4.7, i % 4 ? accent : fg);
  }
  glow(c, radius * 0.14 * Math.sin(t), 0, radius * (0.35 + bass), radius * 0.16, accent, 0.84);
  c.restore();
  for (let i = 0; i < 72; i++) {
    const a = (i * TAU) / 72;
    const length = radius * (1.05 + 0.19 * f.bandAt(Math.abs(i / 36 - 1)));
    segment(
      c,
      Math.cos(a) * radius * 1.03,
      Math.sin(a) * radius * 1.03,
      Math.cos(a) * length,
      Math.sin(a) * length,
      accent,
      2.5,
    );
  }
  for (let j = 0; j < 3; j++) {
    const angle = (j - 1) * 0.22 + Math.sin(t * 0.36 + j) * 0.095;
    const span = Math.min(radius * (1.21 + j * 0.16 + bass * 0.105), h * 0.271, w * 0.475);
    c.beginPath();
    const limb = Math.acos(
      Math.sqrt(Math.max(0, (radius ** 2 / span ** 2 - 0.29 ** 2) / (1 - 0.29 ** 2))),
    );
    c.ellipse(0, 0, span, span * 0.29, angle, -limb, Math.PI + limb);
    c.strokeStyle = j === 1 ? fg + "99" : accent + "b0";
    c.lineWidth = 1.8 + attack * 1.5;
    c.stroke();
    const pos = (t * (1.62 - 0.32 * j) + 2.08 * j) % TAU;
    if (pos > Math.PI + limb && pos < TAU - limb) continue;
    const px = Math.cos(pos) * span;
    const py = Math.sin(pos) * span * 0.29;
    const qx = px * Math.cos(angle) - py * Math.sin(angle);
    const qy = px * Math.sin(angle) + py * Math.cos(angle);
    glow(c, qx, qy, 23 + 27 * attack, 23 + 27 * attack, accent, 0.79);
    disc(c, qx, qy, 4 + attack * 4, fg);
  }
  c.restore();
  headline(c, f, w * 0.5, h * 0.165, w * 0.81, h * 0.11, fg, "center", "audiowide");
  credits(c, f, w * 0.5, h * 0.807, w * 0.76, fg, 29, true);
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
  const { w, h, fg, accent, bass, treble, motionTime } = f;
  const x = w * 0.5;
  const y = h * 0.49;
  const radius = Math.min(w * 0.427, h * 0.286);
  const rotation = motionTime * ((TAU * 33.33) / 60);
  glow(c, x + 12, y + 19, radius * 1.27, radius * 1.27, "#17151b", 0.48);
  disc(c, x, y, radius, "#141318", "#070608", 3);
  c.save();
  c.clip();
  c.translate(x, y);
  c.rotate((f.gesture - 0.5) * Math.PI);
  const beam = gradient(c, 0, -radius, 0, radius, [
    [0, "#ffffff00"],
    [0.4, "#ffffff00"],
    [0.5, "#fff1d467"],
    [0.6, "#ffffff00"],
    [1, "#ffffff00"],
  ]);
  rect(c, -radius, -radius, radius * 2, radius * 2, beam, 0.72 + treble * 0.25);
  for (let i = 0; i < 58; i++) {
    const groove = radius * (0.397 + 0.0103 * i);
    disc(c, 0, 0, groove, null, i % 9 === 0 ? "#fff9ee42" : "#00000072", 1);
    const start = rotation + noise(i) * TAU;
    c.beginPath();
    c.arc(0, 0, groove, start, start + 0.12 + f.bandAt(i / 58) * 0.48);
    c.strokeStyle = i % 7 ? "#e9e4ff26" : "#fff6d577";
    c.lineWidth = 1.5;
    c.stroke();
  }
  c.restore();
  c.save();
  c.translate(x, y);
  c.rotate(rotation);
  const r = radius * 0.355;
  disc(c, 0, 0, r, accent, "#fff5cb", 2);
  c.clip();
  if (!material(c, f.materialImage, -r, -r, 2 * r, 2 * r)) {
    // A miniature sunrise woodcut and a pair of stamped speed/side marks.
    const ink = "#221721",
      stock = "#ffebbd";
    c.save();
    c.scale(r / 100, r / 100);
    for (let i = 0; i < 36; i++) {
      const a = (i * TAU) / 36;
      segment(c, 0, -31, Math.cos(a) * 160, Math.sin(a) * 160 - 31, stock, 1.7);
    }
    disc(c, 0, -31, 28, stock, ink, 1.8);
    polygon(
      c,
      [
        [-101, -24],
        [-75, -47],
        [-52, -21],
        [-29, -37],
        [-7, -16],
        [27, -45],
        [61, -23],
        [81, -37],
        [102, -17],
        [102, 101],
        [-101, 101],
      ],
      ink,
    );
    for (let i = 0; i < 6; i++) {
      const y = 24 + 5 * i;
      segment(c, -90, y, 90, y, i % 2 ? accent : stock, 1.3);
    }
    for (let i = -1; i <= 1; i++) star(c, i * 19, 64 - i * i * 4, i ? 4 : 8, 4, 0.34, stock);
    if (f.title || f.artist) {
      label(c, "A", -54, 2, 24, 16, stock, f.font || "manrope");
      label(c, "33⅓", 54, 2, 44, 15, stock, f.font || "manrope");
    }
    disc(c, 0, 0, 18, ink, stock, 1.6);
    c.restore();
  }
  c.restore();
  disc(c, x, y, r * 0.93, null, "#fff2caab", 1.5);
  disc(c, x, y, r * 0.89, null, "#fff2ca85", 1);
  disc(c, x, y, radius * 0.036, "#151216", "#a29a8d", 1.2);
  glow(c, x, y - radius * 0.8, radius * 0.29, radius * 0.047, "#fff5ca", 0.38 + bass * 0.25);
  // The stylus advances from the run-in groove to the locked groove.
  const stylusX = x + radius * (0.85 - 0.46 * f.progress),
    stylusY = y + radius * 0.2;
  const mountX = x + radius * 0.91,
    mountY = y - radius * 0.81;
  disc(c, mountX, mountY, radius * 0.088, "#27262b", "#c9bda0", 4);
  for (const [color, width] of [
    ["#08070c", 15],
    ["#bab5ac", 10],
    ["#f9efe0", 4],
  ]) {
    segment(c, mountX, mountY, stylusX + 12, stylusY - 23, color, width);
  }
  c.save();
  c.translate(stylusX, stylusY);
  c.rotate(0.52);
  rect(c, -14, -31, 28, 46, "#232127");
  rect(c, -12, 5, 24, 10, accent);
  rect(c, -8, -27, 16, 5, "#fbdfb8", 0.25 + 0.73 * treble);
  c.restore();
  headline(c, f, w * 0.095, h * 0.134, w * 0.81, h * 0.098, fg, "left", "manrope");
  credits(c, f, w * 0.5, h * 0.81, w * 0.76, fg, 30, true);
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
  const { w, h, paper, bass, attack, mid, treble, motionTime } = f;
  const accent = f.lookMode === "amber" ? "#ffbf5f" : f.accent;
  const x = w * 0.47,
    y = h * 0.437;
  const bend = (f.gesture - 0.36) * 0.062 + 0.017 * bass;
  const sweep = (motionTime * 0.25 + 0.08) % 1;
  const tear = Math.floor(motionTime * 7);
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
      const twitch = Math.sin(dx * 18 + motionTime * 3) * mid * 9;
      const left = x - type.width / 2 + i + twitch;
      const top = y - height / 2 + dx * dx * bend * h + Math.sin(dx * 9 - motionTime * 2) * bass * 13;
      c.globalAlpha = 0.26;
      c.drawImage(type, i, 0, width, type.height, left + 4 + attack * 12, top + 2, width + 0.3, height);
      c.globalAlpha = 1;
      c.drawImage(type, i, 0, width, type.height, left, top, width + 0.45, height);
    }
  } else {
    headline(c, f, x, y, w * 0.736, Math.min(0.31 * h, 320), accent, "center", face);
  }
  if (type && attack > 0.13) {
    for (let band = 0; band < 7; band++) {
      const py = Math.floor(noise(tear * 31 + band) * (type.height - 4));
      const shift = (noise(tear + band * 83) - 0.5) * (30 + 142 * attack);
      c.globalAlpha = 0.45 + attack * 0.45;
      c.drawImage(
        type,
        0,
        py,
        type.width,
        4,
        x - type.width / 2 + shift,
        y - type.height / 2 + py,
        type.width,
        4,
      );
    }
    c.globalAlpha = 1;
  }
  // Stereo-looking mirrored spectrum under a single live oscilloscope trace.
  // A linear lift keeps quiet passages visible. Silence still gives a flat line.
  const axis = h * 0.639;
  c.beginPath();
  for (let i = 0; i <= 144; i++) {
    const u = i / 144;
    const px = w * (0.11 + u * 0.73);
    const level = f.bandAt(Math.abs(2 * u - 1));
    const amp = Math.min(1, level * 1.32 + attack * 0.39);
    const span = h * 0.047 * amp;
    if (i % 2 === 0)
      rect(c, px - w * 0.0035, axis - span, w * 0.007, 2 * span, accent, 0.22 + 0.46 * amp);
    const signal = Math.tanh(2.4 * f.waveAt(u));
    c.lineTo(px, axis - signal * h * 0.047);
  }
  c.strokeStyle = accent + "60";
  c.lineWidth = 7 + 7 * attack;
  c.stroke();
  c.strokeStyle = mix(accent, "#ffffff", 0.34 + treble * 0.55);
  c.lineWidth = 2.7 + 1.7 * attack;
  c.stroke();
  credits(c, f, w * 0.48, h * 0.718, w * 0.71, accent, 30, true);
  rect(c, 0, h * sweep, w, h * 0.016, accent, 0.11 + treble * 0.24);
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

let printLettering;
function printMask(c, f, columns, rows, pitch) {
  if (typeof document === "undefined" || !f.title) return null;
  const spec = typeset(c, f.title.toUpperCase(), f.w * 0.84, f.h * 0.31, f.font || "anton", 2);
  if (
    printLettering?.spec === spec &&
    printLettering.columns === columns &&
    printLettering.rows === rows
  ) {
    return printLettering.mask;
  }
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const ink = canvas.getContext("2d", { willReadFrequently: true });
  ink.scale(1 / pitch, 1 / pitch);
  ink.font = spec.font;
  ink.fillStyle = "#000";
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  for (const [i, line] of spec.lines.entries()) {
    ink.fillText(line, f.w * 0.5, f.h * 0.49 + (i - (spec.lines.length - 1) / 2) * spec.size);
  }
  const mask = ink.getImageData(0, 0, columns, rows).data;
  printLettering = { spec, columns, rows, mask };
  return mask;
}

// A folded, two-plate tour print. Both plates use the same contour so the
// outline stays in register while the sound bends the paper.
function contourPrint(c, f, edge) {
  const { w, h, paper, accent, mid, motionTime: t } = f;
  const border = Math.min(w, h) * 0.052;
  c.save();
  c.beginPath();
  c.rect(border, border, w - border * 2, h - border * 2);
  c.clip();
  rect(c, 0, 0, w, h, accent);
  const cx = edge + w * 0.05 * Math.sin(t * 0.54);
  const cy = h * 0.476;
  // Draw nested, solid shapes from outside in, leaving tapered bands.
  for (let ring = 39; ring >= 1; ring--) {
    const r = ring / 39;
    const amplitude = 0.075 + 0.055 * mid + f.bandAt(r) * 0.065;
    c.beginPath();
    for (let j = 0; j <= 100; j++) {
      const a = (j * TAU) / 100;
      const u =
        r * (1 + amplitude * Math.sin(a * 5 - t * 1.3 + r * 7) + 0.072 * Math.sin(a * 3 + t + r * 5));
      const x = cx + w * (u * Math.cos(a) * 0.95 + 0.13 * Math.sin(r * 8 - t * 0.72));
      const y = cy + h * (u * Math.sin(a) * 0.78 + 0.033 * Math.cos(a * 2 + t) * r);
      c.lineTo(x, y);
    }
    c.closePath();
    c.fillStyle = ring % 2 ? accent : paper;
    c.fill();
  }
  c.restore();
  for (const x of [border / 2, w - border / 2]) {
    for (const y of [border / 2, h - border / 2]) {
      disc(c, x, y, 7, null, accent, 1.5);
      segment(c, x - 12, y, x + 12, y, accent, 1.7);
      segment(c, x, y - 12, x, y + 12, accent, 1.7);
    }
  }
}

function duotone(c, f) {
  const { w, h, paper, accent, mid, attack, motionTime: t } = f;
  const pitch = Math.max(w / 82, h / 119);
  const columns = Math.ceil(w / pitch);
  const rows = Math.ceil(h / pitch);
  const map = dotsFor(f.materialImage, columns, rows);
  const edge = w * (0.2 + 0.6 * f.gesture);
  if (!map) contourPrint(c, f, edge);
  else {
    const mask = printMask(c, f, columns, rows, pitch);
    // Print overlapping circles in two passes rather than flushing a fill for every dot.
    const plates = typeof Path2D === "function" ? [new Path2D(), new Path2D()] : null;
    const inks = [paper, accent];
    for (let row = 0; row < rows; row++) {
      const y = (row + 0.5) * pitch;
      const v = y / h;
      const cut = edge + pitch * (noise(row) * 2.4 + Math.sin(v * 19 - t * 1.8) * (3 + mid * 7));
      rect(c, 0, y - pitch / 2, cut, pitch + 0.5, accent);
      for (let col = 0; col < columns; col++) {
        const x = (col + 0.5) * pitch;
        const index = row * columns + col;
        const letter = mask && mask[index * 4 + 3] > 86;
        const outline =
          mask &&
          !letter &&
          (mask[(index - 1) * 4 + 3] > 86 ||
            mask[(index + 1) * 4 + 3] > 86 ||
            mask[(index - columns) * 4 + 3] > 86 ||
            mask[(index + columns) * 4 + 3] > 86);
        const tone = map[index];
        const r = pitch * (letter || outline ? 0.67 : 0.04 + tone * 0.36 + f.bandAt(v) * 0.12);
        const px = x + (letter ? 0 : Math.sin(v * 31 - t * 3) * pitch * attack * 0.86);
        const ink = letter || outline ? 0 : x > cut ? 1 : 0;
        if (plates) {
          plates[ink].moveTo(px + r, y);
          plates[ink].arc(px, y, r, 0, TAU);
        } else disc(c, px, y, r, inks[ink]);
      }
    }
    if (plates)
      for (const [i, color] of inks.entries()) {
        c.fillStyle = color;
        c.fill(plates[i]);
      }
  }
  // Keep crisp letter counters even when the surrounding print is coarse.
  if (f.title) {
    const spec = typeset(c, f.title.toUpperCase(), w * 0.84, h * 0.31, f.font || "anton", 2);
    c.font = spec.font;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.strokeStyle = paper;
    c.lineWidth = spec.size * 0.23;
    // Lay down every knockout before the ink so one line never erases another.
    for (const pass of ["strokeText", "fillText"]) {
      c.fillStyle = accent;
      for (const [i, line] of spec.lines.entries()) {
        const y = h * 0.49 + (i - (spec.lines.length - 1) / 2) * spec.size;
        c[pass](line, w * 0.5, y, w * 0.84);
      }
    }
  }
  if (f.artist || f.metadata) {
    rect(c, w * 0.148, h * 0.701, w * 0.704, h * 0.071, paper);
    credits(c, f, w * 0.5, h * 0.736, w * 0.65, accent, 31, true);
  }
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
    const px = (w * noise(j) + f.motionTime * (6 + j / 8)) % w;
    const py = horizon * noise(j + 118);
    const light = 0.38 + 0.3 * Math.sin(j + f.motionTime * 2) + f.treble * 0.3;
    rect(c, Math.floor(px / step) * step, Math.floor(py / step) * step, step, step, fg, light);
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
  // The specular highlight catches a four-pixel glint on the backbeat.
  if (f.snare > 0.04) {
    const arm = Math.ceil(5 * f.snare);
    const sx = x - Math.round((0.29 * r) / step) * step;
    const sy = y - Math.round((0.56 * r) / step) * step;
    rect(c, sx - arm * step, sy, (2 * arm + 1) * step, step, "#ffffe8");
    rect(c, sx, sy - arm * step, step, (2 * arm + 1) * step, "#ffffe8");
  }
  for (let layer = 0; layer < 2; layer++) {
    const tile = step * (4 + 2 * layer);
    const scroll = Math.floor(f.motionTime * (2 + layer));
    const ink = layer ? "#1e204b" : "#49467c";
    for (let i = 0; i * tile < w; i++) {
      const peak = (Math.sin((i + scroll) * 0.21) + 1) * 3;
      const level = f.bandAt((i * tile) / w);
      const height = Math.min(
        h * (0.22 - 0.149 * Math.sin((Math.PI * i * tile) / w)),
        tile * Math.floor(1 + peak * 0.65 + noise(i + scroll + layer * 51) * 2 + level * 2),
      );
      rect(c, i * tile, horizon - height, tile + 1, height, ink);
      for (let floor = 1; floor * step * 2.4 < height; floor++) {
        if (noise(33 * i + floor + scroll) < 0.13 + level * 0.64)
          rect(c, i * tile + step, horizon - floor * step * 2.4, step * 1.5, step, "#ffcf7d");
      }
    }
  }
  rect(c, 0, horizon, w, h - horizon, paper);
  for (let i = 0; i < 70; i++) {
    const v = i / 70,
      py = horizon + Math.floor((v * v * (h - horizon)) / step) * step;
    const broken = f.lookMode === "broken";
    const center =
      x +
      step *
        Math.floor(
          (noise(i) - 0.5) * (broken ? 24 : 7) +
            f.waveAt(v) * 10 +
            Math.sin(f.motionTime * 3 - i * 0.25) * (1 + mid * 6),
        );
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
  headline(c, f, 0.47 * w, 0.178 * h, 0.744 * w, 0.125 * h, fg, "center", "silkscreen");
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
  credits(c, f, w * 0.47, h * 0.76, w * 0.76, fg, 29, true);
}
