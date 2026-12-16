import {fitArtworkText} from "./fit-artwork-text.mjs";
import { flyerPress, tubeType, prismDisc } from "./visualizer-editions.js";
import { musicLine } from "./visualizer-music.mjs";
import { drawIntegratedTitle, drawMovingArt } from "./visualizer-composition.js";
import { visualizerStyles } from "./visualizer-styles.mjs";

/**
 * Local, deterministic Canvas 2D visualizer. A saved recipe and audio frame
 * reproduce the same image. Grain and particle placement stay fixed between frames.
 * Dimensions are drawing-buffer pixels; the caller owns DPR and audio lifecycle.
 */
export const PALETTES = Object.freeze({
  solar: Object.freeze({name:"Solar",background:"#221806",ink:"#fffce7",muted:"#bc9a68",
    accent:"#ffed55",secondary:"#ea8625",shadowDye:"#c57b12",lightDye:"#fff767"}),
  lime: Object.freeze({name:"Lime",background:"#0b2119",ink:"#f5ffe7",muted:"#8fbd93",
    accent:"#baff54",secondary:"#2daa72",shadowDye:"#078668",lightDye:"#c9ff57"}),
  violet: Object.freeze({name:"Violet",background:"#1e102e",ink:"#ffefff",muted:"#c097cd",
    accent:"#d783ff",secondary:"#7450c6",shadowDye:"#5824b2",lightDye:"#fb9de8"}),
  fluoro: Object.freeze({name:"Fluorescent",background:"#151319",ink:"#f1edda",muted:"#b9adab",
    accent:"#ff4879",secondary:"#3544cc",shadowDye:"#702552",lightDye:"#ffad43"}),
  sage: Object.freeze({
    name: "Sage",
    shadowDye: "#745f91",
    lightDye: "#f1cca0",
    background: "#111a17",
    ink: "#edf2e9",
    muted: "#82978b",
    accent: "#b9dac3",
    secondary: "#608775",
  }),
  ember: Object.freeze({
    name: "Ember",
    shadowDye: "#942d54",
    lightDye: "#ffd582",
    background: "#211613",
    ink: "#f5e9df",
    muted: "#ae897b",
    accent: "#e5aa83",
    secondary: "#ab6550",
  }),
  ice: Object.freeze({
    name: "Ice",
    shadowDye: "#4244aa",
    lightDye: "#a8e4e3",
    background: "#111a23",
    ink: "#e7eff5",
    muted: "#819cae",
    accent: "#a9d5e8",
    secondary: "#547f99",
  }),
  mono: Object.freeze({
    name: "Mono",
    shadowDye: "#62605d",
    lightDye: "#e1dcd1",
    background: "#171717",
    ink: "#f1eee7",
    muted: "#96938b",
    accent: "#e0dcd1",
    secondary: "#77776e",
  }),
});

export const DEFAULT_VISUALIZER_SETTINGS = Object.freeze({
  style: "orbit",
  palette: "sage",
  aspect: "9:16",
  intensity: 0.55,
  title: "",
  subtitle: "",
  showTitle: true,
});

const TAU = Math.PI * 2;
const clamp = (n, lo = 0, hi = 1) =>
  Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
const mix = (a, b, t) => a + (b - a) * t;
function sample(data, position, bipolar = false) {
  if (!data?.length) return 0;
  const at = clamp(position) * (data.length - 1);
  const i = Math.floor(at),
    next = Math.min(i + 1, data.length - 1);
  const value = mix(data[i], data[next], at - i);
  return bipolar ? (value - 128) / 128 : value / 255;
}
function band(data, from, to) {
  if (!data?.length) return 0;
  let sum = 0,
    count = 0;
  for (
    let i = Math.floor(from * data.length);
    i < Math.max(1, Math.floor(to * data.length));
    i++
  ) {
    sum += (data[i] || 0) / 255;
    count++;
  }
  return count ? sum / count : 0;
}
function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function print(
  ctx,
  text,
  x,
  y,
  size,
  color,
  weight = 400,
  align = "left",
  family = "sans-serif",
) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x, y);
}
// Older posters keep their single-line treatment whenever it fits at a readable size.
const posterLayouts=new WeakMap();
function posterType(ctx,config,width,headlineSize,creditSize) {
  const key=[config.title,config.subtitle,width,headlineSize,creditSize].join("\u0001");
  const old=posterLayouts.get(ctx);
  if(old?.key===key)return old;
  ctx.font=`500 ${headlineSize}px sans-serif`;
  const preferred=headlineSize*Math.max(.55,Math.min(1,width*.998/Math.max(1,ctx.measureText(config.title||"").width)));
  const layout={key,title:fitArtworkText(ctx,config.title,width,preferred,px=>`500 ${px}px sans-serif`),
    credit:fitArtworkText(ctx,config.subtitle,width,creditSize,px=>`400 ${px}px sans-serif`)};
  posterLayouts.set(ctx,layout);
  return layout;
}

function orbit(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, intensity, bass, mid, time, timeData, frequencyData, unit } =
    frame;
  const cx = x + width / 2,
    cy = y + height / 2;
  const radius = Math.min(width * 0.39, height * 0.43);
  const breathe = 1 + bass * intensity * 0.13;
  ctx.lineWidth = Math.max(0.7, unit * 0.0016);
  // Fine calibration circles make the audio contours read like a sound study.
  ctx.strokeStyle = palette.secondary;
  ctx.globalAlpha = 0.24;
  for (const factor of [0.32, 0.68, 1.12]) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * factor, 0, TAU);
    ctx.stroke();
  }
  for (let ring = 0; ring < 13; ring++) {
    const layer = ring / 12;
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const p = i / 240,
        angle = p * TAU + time * 0.025;
      const wave = sample(timeData, p, true);
      const spectrum = sample(frequencyData, Math.pow(p, 2));
      const fold = Math.sin(angle * 3 + time * 0.24 + layer * 2.6);
      const r =
        radius * (0.4 + layer * 0.52) * breathe +
        radius * (wave * 0.12 + spectrum * fold * 0.07) * intensity +
        radius *
          Math.sin(angle * 2 + layer * 1.8 + time * 0.09) *
          (0.035 + mid * intensity * 0.08);
      const px = cx + Math.cos(angle) * r,
        py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = ring % 4 === 0 ? palette.ink : palette.accent;
    ctx.globalAlpha = 0.24 + layer * 0.64;
    ctx.stroke();
  }
  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = palette.accent;
  const arm = unit * 0.008;
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const px = cx + Math.cos(a) * radius * 1.12,
      py = cy + Math.sin(a) * radius * 1.12;
    line(ctx, px - arm, py, px + arm, py);
    line(ctx, px, py - arm, px, py + arm);
  }
  ctx.globalAlpha = 1;
}

function ribbon(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, intensity, bass, mid, time, timeData, frequencyData, unit } =
    frame;
  const cy = y + height * 0.52;
  ctx.lineWidth = Math.max(0.6, unit * 0.0015);
  for (let layer = 0; layer < 29; layer++) {
    const depth = layer / 28,
      offset = (depth - 0.5) * height * 0.38;
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const p = i / 180,
        envelope = Math.pow(Math.sin(p * Math.PI), 0.8);
      const wave = sample(timeData, p, true);
      const spectral = sample(frequencyData, p * p);
      const sculpt =
        Math.sin(p * TAU * 1.1 + depth * 1.9 + time * 0.18) * 0.24 +
        Math.sin(p * TAU * 2.1 - depth * 1.3 - time * 0.12) * 0.07;
      const reactive =
        (wave * 0.13 + Math.sin(p * TAU * 5 + depth * 3) * spectral * 0.08) *
        intensity;
      const py =
        cy +
        offset * (0.4 + envelope * 0.6) +
        height * envelope * (sculpt * (0.7 + bass * intensity) + reactive);
      const px = x + p * width;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = layer % 7 === 0 ? palette.ink : palette.accent;
    ctx.globalAlpha = 0.15 + Math.sin(depth * Math.PI) * (0.52 + mid * 0.2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function bars(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, intensity, frequencyData, unit } = frame;
  const count = 40,
    gap = width * 0.007,
    barWidth = (width - gap * (count - 1)) / count;
  const base = y + height * 0.88,
    maxHeight = height * 0.75;
  ctx.strokeStyle = palette.secondary;
  ctx.lineWidth = Math.max(0.6, unit * 0.001);
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 5; i++)
    line(
      ctx,
      x,
      base - (maxHeight * i) / 4,
      x + width,
      base - (maxHeight * i) / 4,
    );
  ctx.globalAlpha = 1;
  for (let i = 0; i < count; i++) {
    const p = i / (count - 1);
    // Log-like distribution gives low and mid frequencies useful visual space.
    const level = sample(frequencyData, Math.pow(p, 2.2) * 0.82);
    const h = Math.max(
      unit * 0.009,
      Math.pow(level, 1.25) * maxHeight * (0.3 + intensity * 0.7),
    );
    const px = x + i * (barWidth + gap);
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.25 + level * 0.75;
    ctx.fillRect(px, base - h, barWidth, h);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = palette.ink;
    ctx.fillRect(px, base - h, barWidth, Math.max(unit * 0.002, 0.8));
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = palette.secondary;
    ctx.fillRect(px, base + unit * 0.01, barWidth, h * 0.12);
  }
  ctx.globalAlpha = 0.6;
  print(ctx, "LOW", x, base + height * 0.12, unit * 0.022, palette.muted);
  print(
    ctx,
    "HIGH",
    x + width,
    base + height * 0.12,
    unit * 0.022,
    palette.muted,
    400,
    "right",
  );
  ctx.globalAlpha = 1;
}

// A fixed film texture is shared by every frame on this context. Grain stays
// registered to the image as the sound changes the exposure underneath it.
const grainPatterns = new WeakMap();
function filmGrain(ctx, box, opacity = 0.68) {
  let pattern = grainPatterns.get(ctx);
  if (!pattern) {
    const tile = typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(96, 96) : ctx.canvas?.ownerDocument?.createElement("canvas");
    if (!tile) return;
    tile.width = tile.height = 96;
    const surface = tile.getContext("2d");
    if (!surface) return;
    const grain = surface.createImageData(96, 96);
    let seed = 1973;
    for (let n = 0; n < grain.data.length; n += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const ink = seed >>> 31 ? 255 : 0;
      grain.data[n] = grain.data[n + 1] = grain.data[n + 2] = ink;
      grain.data[n + 3] = 8 + ((seed >>> 18) & 55);
    }
    surface.putImageData(grain, 0, 0);
    pattern = ctx.createPattern(tile, "repeat");
    if (!pattern) return;
    grainPatterns.set(ctx, pattern);
  }
  ctx.fillStyle = pattern;
  ctx.globalAlpha = opacity;
  ctx.fillRect(box.x, box.y, box.width, box.height);
  ctx.globalAlpha = 1;
}

function bloom(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, bass, mid, treble, intensity, time, timeData } = frame;
  const low = bass * intensity, middle = mid * intensity, high = treble * intensity;
  const phase = time * 0.14 * intensity;
  const cx = x + width * 0.50, cy = y + height * 0.52;
  const rx = width * (0.36 + 0.05 * low), ry = height * (0.36 + 0.05 * low);
  const dye = ctx.createLinearGradient(x, cy + ry, x + width, cy - ry);
  dye.addColorStop(0, palette.shadowDye);
  dye.addColorStop(0.38 + 0.10 * middle, palette.secondary);
  dye.addColorStop(0.64 + 0.07 * high, palette.lightDye);
  dye.addColorStop(1, palette.accent);

  // Successive pools retreat toward an off-center dark core. Their rims
  // bunch into pigment lines where the waveform deforms the outer edge.
  for (let layer = 0; layer < 24; layer++) {
    const depth = layer / 23, radius = 1 - depth * 0.76;
    const shiftX = rx * depth * (0.32 + 0.04 * Math.sin(phase + middle));
    const shiftY = ry * depth * (-0.36 + 0.06 * Math.sin(phase * 0.65));
    ctx.beginPath();
    for (let step = 0; step <= 112; step++) {
      const u = step / 112, a = u * TAU;
      const ripple = sample(timeData, 0.5 - 0.5 * Math.cos(a), true) * intensity;
      const fold = 1 + (0.115 + low * 0.08) * Math.sin(3 * a + depth * 3 + phase) +
        (0.055 + middle * 0.05) * Math.sin(5 * a - depth * 4 - phase * 0.5) +
        (0.014 + high * 0.022) * Math.sin(11 * a + depth * 2) + 0.022 * ripple;
      const px = cx + shiftX + rx * radius * fold * Math.cos(a);
      const py = cy + shiftY + ry * radius * fold * Math.sin(a);
      if (step === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = layer === 0 ? dye : depth < 0.43 ? palette.lightDye : palette.background;
    ctx.globalAlpha = layer === 0 ? 0.98 : depth < 0.43 ? 0.032 : 0.19;
    ctx.fill();
    ctx.strokeStyle = depth < 0.52 ? palette.ink : palette.lightDye;
    ctx.lineWidth = Math.max(0.6, frame.unit * 0.0014);
    ctx.globalAlpha = 0.12 + 0.20 * Math.pow(Math.cos(depth * Math.PI * 4), 6);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  filmGrain(ctx, box);
}

function phasePrint(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, bass, mid, treble, intensity, time, timeData } = frame;
  const low = bass * intensity, middle = mid * intensity, high = treble * intensity;
  const phase = time * intensity * 0.12;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  // Each exposure is one family of curved ruling lines. Their crossings
  // change spacing with the low end and sharpen as the treble rises.
  for (let pass = 0; pass < 2; pass++) {
    const exposure = ctx.createLinearGradient(x, y + height, x + width, y);
    exposure.addColorStop(0, palette.background);
    exposure.addColorStop(0.28, pass ? palette.lightDye : palette.secondary);
    exposure.addColorStop(0.56 + 0.11 * middle, pass ? palette.shadowDye : palette.accent);
    exposure.addColorStop(0.82, pass ? palette.secondary : palette.lightDye);
    exposure.addColorStop(1, palette.background);
    ctx.strokeStyle = exposure;
    ctx.globalCompositeOperation = pass ? "screen" : "source-over";
    ctx.lineWidth = Math.max(0.72, frame.unit * (0.0028 + high * 0.001));
    for (let row = 0; row < 59; row++) {
      const depth = row / 58, offset = depth - 0.5;
      ctx.beginPath();
      for (let step = 0; step <= 68; step++) {
        const u = step / 68;
        const turn = (u - 0.5) * Math.PI;
        const bend = Math.sin(turn * 1.55 + (pass ? 1 : -1) * offset * (1.55 + low) + phase) *
          (0.14 + 0.06 * middle);
        const drift = pass ? (u - 0.5) * (0.50 + 0.18 * low) : -(u - 0.5) * 0.63;
        const tremor = sample(timeData, u, true) * intensity * 0.014 * Math.sin(Math.PI * u);
        const px = x + width * u;
        const py = y + height * (0.5 + offset * 0.56 + drift + bend + tremor);
        if (step === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.globalAlpha = (0.25 + 0.65 * Math.sin(Math.PI * depth)) * (pass ? 0.9 : 1);
      ctx.stroke();
    }
  }
  ctx.restore();
  filmGrain(ctx, box);
}

function halation(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, intensity, bass, mid, treble, time, timeData, frequencyData } = frame;
  const low = bass * intensity, middle = mid * intensity, high = treble * intensity;
  // Reserve the upper intensity range for extra kick travel. Squaring the
  // measured low band lets a downbeat pull away from a quiet sustain.
  const extraDrive = clamp((intensity - 0.65) / 0.35);
  const kickTravel = 0.12 * extraDrive * bass * bass;
  const drift = Math.sin(time * 0.16) * intensity;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  ctx.beginPath();
  ctx.rect(0, 0, 1, 1);
  ctx.clip();

  // Cross-section of a film light leak: dense shadow dye, an amber bloom
  // around the overexposed edge, then a more abrupt falloff into the emulsion.
  const exposure = ctx.createLinearGradient(-0.58, 0, 0.58, 0);
  exposure.addColorStop(0, palette.background);
  exposure.addColorStop(0.13, palette.shadowDye);
  exposure.addColorStop(0.29, palette.secondary);
  exposure.addColorStop(0.40 - 0.045 * low, palette.lightDye);
  exposure.addColorStop(0.475 - 0.025 * low, "#f5a35c");
  exposure.addColorStop(0.495 - 0.006 * high, "#ffe6ac");
  exposure.addColorStop(0.503, "#fff1cf");
  exposure.addColorStop(0.515 + 0.012 * high, "#d36a42");
  exposure.addColorStop(0.55 + 0.035 * low, "#73374b");
  exposure.addColorStop(0.67 + 0.06 * middle, palette.shadowDye);
  exposure.addColorStop(1, palette.background);

  function seam(depth) {
    const shoulder = Math.sin((depth * 1.3 - 0.12) * Math.PI + drift * 0.10);
    const grainEdge = sample(timeData, depth, true) * 0.009 +
      sample(frequencyData, depth * depth) * 0.006 * Math.sin(depth * 27);
    return 0.76 - depth * 0.55 + shoulder * (0.16 + middle * 0.09) +
      (low - middle) * 0.035 + kickTravel * Math.sin(Math.PI * depth) + intensity * grainEdge;
  }
  // Warp a single continuous gradient. A shear joins each narrow strip to
  // the next, so the brightest seam stays smooth even on a portrait export.
  const strips = 48;
  let previous = seam(0);
  ctx.fillStyle = exposure;
  for (let row = 0; row < strips; row++) {
    const top = row / strips, next = seam((row + 1) / strips);
    const slope = (next - previous) * strips;
    ctx.save();
    ctx.transform(1, 0, slope, 1, previous - slope * top, 0);
    ctx.fillRect(-1.2, top, 2.4, 1 / strips + 1 / height);
    ctx.restore();
    previous = next;
  }

  const shade = ctx.createRadialGradient(0.16, 0.82, 0.02, 0.16, 0.82, 0.93);
  shade.addColorStop(0, palette.background + "ef");
  shade.addColorStop(0.42, palette.background + "a4");
  shade.addColorStop(0.8, palette.shadowDye + "18");
  shade.addColorStop(1, palette.shadowDye + "00");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1, 1);
  ctx.restore();
  filmGrain(ctx, box);
}

function slitScan(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, bass, mid, treble, intensity, time, frequencyData, timeData } = frame;
  const low = intensity * bass, middle = intensity * mid, high = intensity * treble;
  const drift = intensity * Math.sin(time * 0.28);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  ctx.beginPath();
  ctx.rect(0, 0, 1, 1);
  ctx.clip();

  // Each slit exposes the same roll of dyed film at a different height.
  // The narrow light/dark transitions read as folds even in a small thumbnail.
  const film = ctx.createLinearGradient(0, 0, 0, 1);
  film.addColorStop(0, palette.lightDye);
  film.addColorStop(0.11 + middle * 0.03, palette.shadowDye);
  film.addColorStop(0.33, palette.background);
  film.addColorStop(0.48, palette.secondary);
  film.addColorStop(0.58 - low * 0.05, palette.accent);
  film.addColorStop(0.62, palette.ink);
  film.addColorStop(0.65 + high * 0.05, palette.shadowDye);
  film.addColorStop(0.84, palette.background);
  film.addColorStop(1, palette.lightDye);

  const slices = 70;
  const span = 0.84 + low * 0.09;
  for (let i = 0; i < slices; i++) {
    const u = (i + 0.5) / slices;
    const envelope = Math.pow(4 * u * (1 - u), 0.65);
    const signal = sample(frequencyData, u * u) * intensity;
    const wave = sample(timeData, u, true) * intensity;
    const fold = Math.sin(TAU * (0.9 * u - 0.09) + drift * 0.23);
    const center = 0.58 - 0.18 * u + envelope * (0.105 * fold + 0.045 * wave);
    const depth = envelope * (0.38 + 0.27 * fold * fold + 0.16 * signal);
    const left = (1 - span) / 2 + i * span / slices;
    // Some cuts retain a wider dark kerf, like splices in a contact sheet.
    const cut = i % 9 === 0 ? 0.32 : 0.085 + high * 0.12;
    ctx.save();
    ctx.translate(left, center - depth / 2);
    ctx.scale(span / slices, depth);
    ctx.fillStyle = film;
    ctx.fillRect(0, 0, 1 - cut, 1);
    ctx.fillStyle = palette.ink;
    ctx.globalAlpha = 0.2 + 0.26 * signal;
    ctx.fillRect(0, 0, 0.1, 0.95);
    ctx.restore();
  }
  ctx.restore();
  filmGrain(ctx, box, 0.42);
}

// In bipolar coordinates, a constant angle follows one field line between
// two poles. Sample small irregular strokes along those lines once; the
// sound moves the poles and bows the field without re-randomizing the print.
let filingGroups;
function makeFilings() {
  let seed = 1864;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  }
  const groups = [[], [], []];
  for (let row = 0; row < 56; row++) {
    const u = (row + random() * 0.35) / 56;
    const angle = 0.45 + (u + 0.03 * Math.sin(u * TAU * 5)) * (TAU - 0.9);
    const sine = Math.sin(angle), cosine = Math.cos(angle);
    for (let column = 0; column < 38; column++) {
      const t = ((column + random()) / 38 - 0.5) * 6.6;
      const ch = Math.cosh(t), sh = Math.sinh(t), denominator = ch - cosine;
      const px = sh / denominator + (random() - 0.5) * 0.033;
      const py = sine / denominator + (random() - 0.5) * 0.033;
      const length = 0.048 + random() * 0.075;
      const dx = (1 - ch * cosine) * length / (denominator * denominator);
      const dy = -sine * sh * length / (denominator * denominator);
      groups[Math.floor(random() * groups.length)].push({ px, py, dx, dy });
    }
  }
  return groups;
}

function ironFilings(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, bass, mid, treble, intensity, time, timeData } = frame;
  const low = bass * intensity, middle = mid * intensity, high = treble * intensity;
  const sway = Math.sin(time * 0.23) * intensity;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  ctx.beginPath();
  ctx.rect(0, 0, 1, 1);
  ctx.clip();
  const paper = ctx.createLinearGradient(0, 1, 1, 0);
  paper.addColorStop(0, palette.lightDye);
  paper.addColorStop(0.48, palette.ink);
  paper.addColorStop(1, palette.accent);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 1, 1);
  ctx.translate(0.5, 0.51);
  ctx.transform(0.205 + 0.071 * low, -0.10 + sway * 0.022, 0.045, 0.24 + middle * 0.06, 0, 0);

  for (const pole of [-1, 1]) {
    const powder = ctx.createRadialGradient(pole, 0, 0, pole, 0, 0.43);
    powder.addColorStop(0, palette.background + "df");
    powder.addColorStop(0.19, palette.background + "a8");
    powder.addColorStop(0.52, palette.shadowDye + "37");
    powder.addColorStop(1, palette.shadowDye + "00");
    ctx.fillStyle = powder;
    ctx.fillRect(pole - 0.43, -0.43, 0.86, 0.86);
  }

  filingGroups ??= makeFilings();
  const inks = [palette.background, palette.shadowDye, palette.secondary];
  for (const [i, filings] of filingGroups.entries()) {
    ctx.strokeStyle = inks[i];
    ctx.lineWidth = 0.032 - i * 0.007 + high * 0.005;
    ctx.globalAlpha = 0.92 - i * 0.14;
    ctx.beginPath();
    for (const { px, py, dx, dy } of filings) {
      const bow = Math.max(0, 1 - px * px);
      const bend = bow * (0.12 * sway + 0.30 * middle + 0.10 * intensity * sample(timeData, (px + 1) / 2, true));
      ctx.moveTo(px, py + bend);
      ctx.lineTo(px + dx, py + bend + dy);
    }
    ctx.stroke();
  }
  ctx.restore();
  filmGrain(ctx, box, 0.34);
}

function soapFilm(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, intensity, bass, mid, treble, time, timeData } = frame;
  const low = bass * intensity, middle = mid * intensity, high = treble * intensity;
  const drift = Math.sin(time * 0.22) * intensity;
  const size = Math.min(width, height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();

  const bath = ctx.createLinearGradient(x, y, x + width, y + height);
  bath.addColorStop(0, palette.shadowDye);
  bath.addColorStop(0.40, palette.background);
  bath.addColorStop(0.76, palette.background);
  bath.addColorStop(1, palette.secondary);
  ctx.fillStyle = bath;
  ctx.fillRect(x, y, width, height);

  // Each lobe is a thin membrane. Its coloured fringes follow contours of
  // equal thickness, narrowing as they drain toward the lower contact point.
  function membrane(cx, cy, radius, tilt) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(radius, radius);
    ctx.transform(1, tilt, -tilt, 1, 0, 0);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.clip();
    ctx.fillStyle = palette.background;
    ctx.fillRect(-1, -1, 2, 2);

    const cuts = [-1.6, -1.09, -0.77, -0.57, -0.49, -0.28, -0.22,
      -0.04, 0.10, 0.17, 0.40, 0.49, 0.59, 0.80, 1.08, 1.6];
    const dyes = [palette.background, palette.shadowDye, palette.secondary,
      palette.lightDye, palette.accent, palette.shadowDye, palette.secondary,
      palette.background, palette.lightDye, palette.accent, palette.shadowDye,
      palette.lightDye, palette.accent, palette.secondary, palette.background];

    function contour(u, layer) {
      const bend = 0.31 * Math.sin(u * 2.7 - layer * 1.7 + drift * 0.21);
      const pinch = Math.exp(-7 * (u + 0.22 - middle * 0.18) ** 2);
      const wave = sample(timeData, (u + 1) / 2, true) * intensity;
      return layer + 0.31 * u + bend + pinch * (0.27 + low * 0.36) +
        Math.sin(u * 6.2 + layer * 2.8) * (0.032 + high * 0.032) + wave * 0.016;
    }
    const strips = 48;
    let previous = new Float64Array(strips + 1), next = new Float64Array(strips + 1);
    for (let i = 0; i <= strips; i++) previous[i] = contour(2 * i / strips - 1, cuts[0]);
    for (let layer = 0; layer < dyes.length; layer++) {
      for (let i = 0; i <= strips; i++) next[i] = contour(2 * i / strips - 1, cuts[layer + 1]);
      const fringe = ctx.createLinearGradient(-1, -0.35, 0.92, 0.17);
      fringe.addColorStop(0, palette.background);
      fringe.addColorStop(0.24, dyes[(layer + 1) % dyes.length]);
      fringe.addColorStop(0.49 + middle * 0.065, dyes[layer]);
      fringe.addColorStop(0.82, dyes[(layer + 3) % dyes.length]);
      fringe.addColorStop(1, palette.shadowDye);
      ctx.fillStyle = fringe;
      ctx.beginPath();
      ctx.moveTo(-1, previous[0]);
      for (let i = 1; i <= strips; i++) ctx.lineTo(2 * i / strips - 1, previous[i]);
      for (let i = strips; i >= 0; i--) ctx.lineTo(2 * i / strips - 1, next[i] + 0.003);
      ctx.closePath();
      ctx.fill();
      [previous, next] = [next, previous];
    }

    const rim = ctx.createRadialGradient(-0.06, -0.04, 0.07, 0, 0, 1);
    rim.addColorStop(0, palette.background + "14");
    rim.addColorStop(0.68, palette.background + "00");
    rim.addColorStop(0.90, palette.background + "a8");
    rim.addColorStop(0.977, palette.background + "de");
    rim.addColorStop(0.992, palette.accent + "7d");
    rim.addColorStop(1, palette.ink + "c2");
    ctx.fillStyle = rim;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  membrane(x + width * 0.23, y + height * 0.73, size * (0.23 + middle * 0.035), -0.75);
  membrane(x + width * 0.63, y + height * 0.40, size * (0.48 + low * 0.087), 0.22);
  ctx.restore();
  filmGrain(ctx, box, 0.55);
}

// Fixed grains sample three square-plate standing waves. Changing the mode
// weights reveals the powders' nodal lines without regenerating random dust.
let plateGrains;
function makePlateGrains() {
  let seed = 1787;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const grains = [];
  for (let i = 0; i < 18000; i++) {
    const x = random(), y = random(), u = x * Math.PI, v = y * Math.PI;
    grains.push({
      x, y, size: 0.0016 + random() * 0.0043,
      first: Math.cos(u) * Math.cos(5 * v) - Math.cos(5 * u) * Math.cos(v),
      second: Math.cos(4 * u) * Math.cos(2 * v) + Math.cos(2 * u) * Math.cos(4 * v),
      third: Math.cos(2 * u) * Math.cos(v) - Math.cos(u) * Math.cos(2 * v),
    });
  }
  return grains;
}

function resonancePlate(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, bass, mid, treble, intensity, time, timeData } = frame;
  const low = bass * intensity, middle = mid * intensity, high = treble * intensity;
  const side = Math.min(width * 0.83, height * 0.95);
  const secondMode = 0.30 + low * 0.85;
  const thirdMode = 0.10 + middle * 0.76 + Math.sin(time * 0.24) * intensity * 0.11;
  const drive = sample(timeData, 0.37, true) * intensity;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  const backing = ctx.createLinearGradient(x, y, x + width, y + height);
  backing.addColorStop(0, palette.secondary);
  backing.addColorStop(0.64, palette.background);
  backing.addColorStop(1, palette.shadowDye);
  ctx.fillStyle = backing;
  ctx.fillRect(x, y, width, height);

  // The tilt and shallow lower edge keep the vibrating plate legible even
  // when the poster is fitted into a landscape thumbnail.
  ctx.translate(x + width * 0.50, y + height * 0.5);
  ctx.transform(side, -side * 0.13, side * 0.185, side * 0.88, 0, 0);
  ctx.translate(-0.5, -0.5);
  ctx.fillStyle = palette.background;
  ctx.fillRect(0.007, 0.017, 1, 1);
  const metal = ctx.createLinearGradient(0, 0, 0.92, 1);
  metal.addColorStop(0, palette.shadowDye);
  metal.addColorStop(0.38, palette.background);
  metal.addColorStop(0.72, palette.background);
  metal.addColorStop(1, palette.secondary);
  ctx.fillStyle = metal;
  ctx.fillRect(0, 0, 1, 1);
  ctx.fillStyle = palette.ink;
  ctx.globalAlpha = 0.58;
  ctx.fillRect(0, 0, 1, 0.002);
  ctx.fillRect(0, 0, 0.002, 1);
  ctx.globalAlpha = 1;

  const sand = ctx.createLinearGradient(0.10, 0, 0.86, 1);
  sand.addColorStop(0, palette.ink);
  sand.addColorStop(0.32, palette.lightDye);
  sand.addColorStop(0.70, palette.accent);
  sand.addColorStop(1, palette.ink);
  ctx.fillStyle = sand;
  const threshold = 0.16 + high * 0.08;
  plateGrains ??= makePlateGrains();
  ctx.beginPath();
  for (const grain of plateGrains) {
    const displacement = Math.abs(grain.first + secondMode * grain.second + thirdMode * grain.third + drive * 0.06);
    if (displacement >= threshold) continue;
    const amount = 1 - displacement / threshold;
    const diameter = grain.size * (0.42 + 1.7 * amount);
    ctx.rect(grain.x * 0.96 + 0.02, grain.y * 0.96 + 0.02, diameter, diameter);
  }
  ctx.fill();

  // The fixed center clamp belongs to the physical plate; the pattern moves
  // around it as the bass and midrange change their relative strength.
  ctx.beginPath();
  ctx.arc(0.5, 0.5, 0.012, 0, TAU);
  ctx.fillStyle = palette.muted;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.5, 0.5, 0.0065, 0, TAU);
  ctx.fillStyle = palette.background;
  ctx.fill();
  ctx.restore();
  filmGrain(ctx, box, 0.36);
}

const dyeFibres = 192;
const dyePlates = new WeakMap();
const phosphorScreens = new WeakMap();
function artworkSurface(cache, ctx, width, height) {
  if (!cache.has(ctx)) {
    const tile = typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(width, height) : ctx.canvas?.ownerDocument?.createElement("canvas");
    cache.set(ctx, tile?.getContext("2d", { alpha: false }) ?? null);
  }
  const surface = cache.get(ctx);
  if (surface) {
    if (surface.canvas.width !== width) surface.canvas.width = width;
    if (surface.canvas.height !== height) surface.canvas.height = height;
  }
  return surface;
}

// A chromatography strip. The same column of dye is lifted to a different
// height along each paper fibre, carrying its soft wash and its dry tide line.
function dyeFront(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, bass, mid, treble, intensity, time, timeData } = frame;
  const low = bass * intensity, middle = mid * intensity, high = treble * intensity;
  const drift = Math.sin(time * 0.19) * intensity;
  // The pigment changes once per fibre. Paint it at that resolution, then
  // enlarge the wash in one pass; the overlaid paper grain stays full size.
  const plate = artworkSurface(dyePlates, ctx, dyeFibres, 384);
  const paint = plate ?? ctx;
  paint.save();
  if (plate) {
    paint.scale(plate.canvas.width, plate.canvas.height);
  } else {
    paint.translate(x, y);
    paint.scale(width, height);
    paint.beginPath();
    paint.rect(0, 0, 1, 1);
    paint.clip();
  }

  const wash = paint.createLinearGradient(0, 0, 0, 1);
  wash.addColorStop(0, palette.ink);
  wash.addColorStop(0.16, palette.ink);
  wash.addColorStop(0.27, palette.lightDye);
  wash.addColorStop(0.34 + 0.024 * high, palette.secondary);
  wash.addColorStop(0.38 + 0.024 * high, palette.lightDye);
  wash.addColorStop(0.46, palette.accent);
  wash.addColorStop(0.62, palette.shadowDye);
  wash.addColorStop(0.73, palette.background);
  wash.addColorStop(0.87, palette.shadowDye);
  wash.addColorStop(1, palette.background);

  paint.fillStyle = wash;
  for (let i = 0; i < dyeFibres; i++) {
    const u = (i + 0.5) / dyeFibres;
    const wave = sample(timeData, u, true) * intensity;
    const shoulder = Math.exp(-((u - 0.28 - middle * 0.1) ** 2) * 33);
    const ridge = Math.sin(u * 8 + drift * 0.37) + 0.36 * Math.sin(u * 15 - drift * 0.20);
    const wick = Math.sin(i * 1.76) * Math.sin(i * 0.69);
    const front = -0.04 - intensity * frame.attack * (0.09 + low * 0.05) + (u - 0.5) * 0.32 - shoulder * (0.12 + low * 0.16) +
      ridge * (0.043 + middle * 0.042) + wave * 0.031 + wick * (0.009 + high * 0.019);
    paint.save();
    paint.translate(0, front);
    paint.fillRect(i / dyeFibres, -0.6, (plate ? 1 : 1.12) / dyeFibres, 2.2);
    paint.restore();
  }
  paint.restore();
  if (plate) ctx.drawImage(plate.canvas, x, y, width, height);
  filmGrain(ctx, box, 0.53);
}

// The long exposure of a folded phosphor trace. Bass opens the loop, mids
// separate the echoes, and the waveform bends the live edge of the beam.
function phosphorBeams(ctx, box, frame) {
  const { x, y, width, height } = box;
  const { palette, bass, mid, treble, intensity, time, timeData } = frame;
  const low = bass * intensity, middle = mid * intensity, high = treble * intensity;
  const drift = Math.sin(time * 0.24) * intensity;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  ctx.beginPath();
  ctx.rect(0, 0, 1, 1);
  ctx.clip();
  const ground = ctx.createRadialGradient(0.42, 0.54, 0.02, 0.48, 0.5, 0.68);
  ground.addColorStop(0, palette.shadowDye);
  ground.addColorStop(0.54, palette.background);
  ground.addColorStop(1, "#090c0b");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, 1, 1);

  const beam = ctx.createLinearGradient(0.1, 0.76, 0.86, 0.24);
  beam.addColorStop(0, palette.shadowDye);
  beam.addColorStop(0.25, palette.accent);
  beam.addColorStop(0.43, palette.secondary);
  beam.addColorStop(0.64, palette.lightDye);
  beam.addColorStop(0.82, palette.ink);
  beam.addColorStop(1, palette.accent);
  ctx.strokeStyle = beam;
  for (let layer = 0; layer < 25; layer++) {
    const depth = layer / 24;
    const phase = 0.3 + (1 - depth) * (1.22 + middle * 0.78) + drift * 0.32;
    ctx.beginPath();
    for (let i = 0; i <= 144; i++) {
      const a = TAU * i / 144;
      const wave = sample(timeData, 0.5 - 0.5 * Math.cos(a), true) * intensity;
      const bend = Math.sin(2 * a + phase);
      const px = 0.5 + (0.30 + low * 0.056) * Math.cos(a) + 0.10 * bend;
      const py = 0.50 - 0.13 * Math.cos(a) + (0.20 + middle * 0.05) * bend +
        (0.075 + high * 0.04) * Math.sin(3 * a - phase) + wave * 0.034;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    // A soft afterglow under the newest trace, then the fine luminous core.
    if (layer === 24) {
      ctx.globalAlpha = 0.1 + high * 0.08;
      ctx.lineWidth = 0.019;
      ctx.stroke();
    }
    ctx.globalAlpha = 0.14 + 0.65 * depth * depth;
    ctx.lineWidth = layer === 24 ? 0.004 : 0.0018;
    ctx.stroke();
  }
  ctx.restore();
}

function phosphorEcho(ctx, box, frame) {
  // Soften the beam at a tube-like resolution. Compositing the full trace in
  // one pass leaves headroom for the encoder at portrait and landscape sizes.
  const scale = Math.min(1, 720 / Math.max(box.width, box.height));
  const width = Math.max(1, Math.round(box.width * scale));
  const height = Math.max(1, Math.round(box.height * scale));
  const screen = scale < 1 ? artworkSurface(phosphorScreens, ctx, width, height) : null;
  if (screen) {
    phosphorBeams(screen, { x: 0, y: 0, width, height }, frame);
    ctx.drawImage(screen.canvas, box.x, box.y, box.width, box.height);
  } else {
    phosphorBeams(ctx, box, frame);
  }
  filmGrain(ctx, box, 0.42);
}

const renderers = {
  flyer:(ctx,b,f)=>{flyerPress(ctx,b,f);filmGrain(ctx,b,.52);},
  disc:(ctx,b,f)=>{prismDisc(ctx,b,f);filmGrain(ctx,b,.45);},
  tube:tubeType,
  orbit, ribbon, bars, bloom, phase: phasePrint, halation, slitscan: slitScan,
  filings: ironFilings, soapfilm: soapFilm, cymatics: resonancePlate,
  dyefront: dyeFront, phosphor: phosphorEcho,
};

/** Draw an original sound-study poster using actual Web Audio analysis data. */
export function drawVisualizer(
  ctx,
  {
    width,
    height,
    time = 0,
    frequencyData,
    timeData,
    settings = {},
    progress = 0,
    artOnly = false,
    elapsed,
    response,
  } = {},
) {
  if (
    !ctx ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    return;
  const config = { ...DEFAULT_VISUALIZER_SETTINGS, ...settings };
  const palette = PALETTES[config.palette] || PALETTES.sage;
  const unit = Math.min(width, height),
    landscape = width / height > 1.3;
  const margin = unit * 0.075,
    intensity = clamp(Number(config.intensity));
  const frame = {
    palette,
    intensity,
    unit,
    frequencyData,
    timeData,
    bass: response?.bass ?? band(frequencyData, 0, 0.06),
    mid: response?.mid ?? band(frequencyData, 0.06, 0.32),
    treble: response?.treble ?? band(frequencyData, 0.32, 1),
    attack: response?.attack ?? 0,
    time: config.response === "dynamic" ? (response?.phase ?? 0) : (Number.isFinite(time) ? time : 0),
  };
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);
  // Fixed fine grain. It never flickers, and repeated renders remain identical.
  ctx.fillStyle = palette.ink;
  ctx.globalAlpha = 0.045;
  for (let i = 0; i < 360; i++) {
    const px = (((i * 73 + 19) % 997) / 997) * width;
    const py = (((i * 149 + 53) % 991) / 991) * height;
    ctx.fillRect(
      px,
      py,
      Math.max(0.6, unit * 0.0013),
      Math.max(0.6, unit * 0.0013),
    );
  }
  ctx.globalAlpha = 1;
  const render = Object.hasOwn(renderers, config.style) ? renderers[config.style] : orbit;
  if (artOnly) {
    render(ctx, { x: margin * 0.4, y: margin * 0.4, width: width - margin * 0.8, height: height - margin * 0.8 }, frame);
    ctx.restore();
    return;
  }
  const fullFrame = config.edgeToEdge === true;
  if (!fullFrame) {
    print(
      ctx,
      "AFTERBOUNCE",
      margin,
      margin * 1.16,
      unit * 0.025,
      palette.ink,
      500,
    );
    print(
      ctx,
      visualizerStyles[config.style]?.imprint || visualizerStyles.orbit.imprint,
      width - margin,
      margin * 1.16,
      unit * 0.022,
      palette.muted,
      400,
      "right",
    );
    ctx.strokeStyle = palette.secondary;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = Math.max(0.6, unit * 0.001);
    line(ctx, margin, margin * 1.55, width - margin, margin * 1.55);
    ctx.globalAlpha = 1;
  }
  const showTitle =
    config.showTitle !== false && Boolean(config.title || config.subtitle);
  const artTop = height * 0.18;
  const artBottom = showTitle && !config.font
    ? height * (landscape ? 0.68 : 0.73)
    : height * 0.87;
  const box = fullFrame ? { x: 0, y: 0, width, height } : {
    x: margin,
    y: artTop,
    width: width - margin * 2,
    height: artBottom - artTop,
  };
  // Older recipes keep their poster composition until the producer chooses a typeface.
  if (config.font) drawMovingArt(ctx, box, frame, config.style, render);
  else render(ctx, box, frame);
  if (config.font && (showTitle || musicLine(config.musicInfo))) {
    drawIntegratedTitle(ctx, config, box, frame, width, height, elapsed);
  } else if (showTitle) {
    if (fullFrame) {
      const shade = ctx.createLinearGradient(0, height * 0.55, 0, height);
      shade.addColorStop(0, palette.background + "00");
      shade.addColorStop(0.65, palette.background + "c8");
      shade.addColorStop(1, palette.background + "f0");
      ctx.fillStyle = shade;
      ctx.fillRect(0, height * 0.55, width, height * 0.45);
    }
    const {title,credit}=posterType(ctx,config,width-margin*2,unit*(landscape ? .072 : .095),unit*.032);
    const creditGap=unit*.055;
    const subtitleGap=credit.lines.length?creditGap+(credit.lines.length-1)*credit.size*1.16:0;
    let baseline = Math.min(
      fullFrame ? height - margin : height * (landscape ? 0.79 : 0.82),
      height -
        margin * 1.35 -
        subtitleGap -
        (title.lines.length - 1) * title.size * 1.12,
    );
    for (const lineText of title.lines) {
      print(ctx, lineText, margin, baseline, title.size, palette.ink, 500);
      baseline += title.size * 1.12;
    }
    for (const [i,creditLine] of credit.lines.entries()) {
      print(ctx,creditLine,margin,baseline-title.size*1.12+creditGap+i*credit.size*1.16,credit.size,palette.muted);
    }
  }
  // Local artist-kit art stays on the device and is composited into both encoders.
  if (config.brandLogo?.naturalWidth) {
    const logo=config.brandLogo;
    const scale=Math.min(unit*.15/logo.naturalWidth,unit*.09/logo.naturalHeight);
    ctx.save();
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation="source-over";
    ctx.drawImage(logo,margin,margin,logo.naturalWidth*scale,logo.naturalHeight*scale);
    ctx.restore();
  }
  if (!fullFrame) {
    const bottom = height - margin * 0.65,
      length = width - margin * 2;
    ctx.fillStyle = palette.secondary;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(margin, bottom, length, Math.max(1, unit * 0.002));
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 1;
    ctx.fillRect(
      margin,
      bottom,
      length * clamp(progress),
      Math.max(1, unit * 0.002),
    );
  }
  ctx.restore();
}
