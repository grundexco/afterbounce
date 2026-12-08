import { fitArtworkText } from "../../lib/fit-artwork-text.mjs";
import { worldFaces } from "./worlds.mjs";

export const TAU = Math.PI * 2;
export const unit = (value) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
export const lerp = (a, b, amount) => a + (b - a) * amount;
export function sample(values, proportion, fallback = 0) {
  if (!values?.length) return fallback;
  const pos = unit(proportion) * (values.length - 1);
  const index = Math.floor(pos);
  return lerp(values[index], values[Math.min(index + 1, values.length - 1)], pos - index);
}

// The same marks stay in the same positions during playback, seeking and export.
export function noise(i) {
  let hash = Math.imul((i + 1) ^ 0x9e3779b9, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export function rgb(color) {
  const hex = color.slice(1);
  const n = parseInt(hex.length === 3 ? hex.replace(/./g, (char) => char + char) : hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(a, b, amount) {
  const end = rgb(b);
  const bytes = rgb(a).map((v, i) => Math.round(lerp(v, end[i], unit(amount))));
  return "#" + bytes.map((v) => v.toString(16).padStart(2, "0")).join("");
}

export function contrast(color) {
  const [r, g, b] = rgb(color);
  return 0.299 * r + 0.587 * g + 0.114 * b > 145 ? "#12130f" : "#fcf6e9";
}

export function rect(ctx, x, y, width, height, fill, opacity = 1) {
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * unit(opacity);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, width, height);
  ctx.globalAlpha = before;
}

export function segment(ctx, x1, y1, x2, y2, color, weight = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function disc(ctx, x, y, radius, fill, border, weight = 1) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.01, radius), 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (border) {
    ctx.lineWidth = weight;
    ctx.strokeStyle = border;
    ctx.stroke();
  }
}

export function gradient(ctx, x1, y1, x2, y2, stops) {
  const result = ctx.createLinearGradient(x1, y1, x2, y2);
  for (const [offset, color] of stops) result.addColorStop(offset, color);
  return result;
}

export function glow(ctx, x, y, rx, ry, color, opacity = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.max(0.01, rx), Math.max(0.01, ry));
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, color);
  light.addColorStop(1, color + "00");
  rect(ctx, -1, -1, 2, 2, light, opacity);
  ctx.restore();
}

export function material(ctx, image, x, y, width, height) {
  const w = image?.naturalWidth || image?.videoWidth || image?.width;
  const h = image?.naturalHeight || image?.videoHeight || image?.height;
  if (!w || !h) return false;
  const scale = Math.max(width / w, height / h);
  const sw = width / scale,
    sh = height / scale;
  ctx.drawImage(image, (w - sw) / 2, (h - sh) / 2, sw, sh, x, y, width, height);
  return true;
}

const faces = {
  ...Object.fromEntries(
    worldFaces.map(([id, , weight]) => [id, (size) => `${weight} ${size}px "AB ${id}", sans-serif`]),
  ),
  bricolage: (size) => "800 " + size + 'px "AB Bricolage", Arial, sans-serif',
  manrope: (size) => "610 " + size + 'px "AB Manrope", Arial, sans-serif',
  barlow: (size) => "700 " + size + 'px "AB Barlow", Arial, sans-serif',
  bodoni: (size) => "italic 600 " + size + 'px "AB Bodoni", Georgia, serif',
};

const layouts = new Map();
export function typeset(ctx, text, maxWidth, height, face, count) {
  const font = faces[face] || faces.bricolage;
  // Re-measure after an unloaded face resolves, including in a paused preview.
  const loaded = typeof document !== "undefined" && document.fonts?.check(font(20));
  const key = [text, maxWidth, height, face, count, loaded].join("|");
  if (layouts.has(key)) return layouts.get(key);
  const fit = fitArtworkText(ctx, text, maxWidth * 0.97, height, font, count);
  const size = Math.min(fit.size, height / Math.max(1, fit.lines.length));
  const result = { lines: fit.lines, font: font(size), size };
  if (layouts.size > 300) layouts.clear();
  layouts.set(key, result);
  return result;
}

// Coordinates are centers of actual text blocks, with bounded height and width.
// Give the credit and musical metadata their own measures even in landscape crops.
export function label(ctx, text, x, y, width, height, color, face, align = "center", count = 1) {
  if (!text) return;
  const spec = typeset(ctx, text, width, height, face, count);
  ctx.font = spec.font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  spec.lines.forEach((line, i) => {
    const offset = (i - (spec.lines.length - 1) / 2) * spec.size;
    ctx.fillText(line, x, y + offset, width);
  });
}

export function headline(ctx, f, x, y, width, height, color, align = "left", face = "bricolage") {
  const font = f.font || face;
  const text = font === "bodoni" ? f.title : f.title.toUpperCase();
  label(ctx, text, x, y, width, height, color, font, align, 2);
}

export function byline(ctx, f, x, y, width, color, align = "left") {
  const side = f.metadata ? width * 0.56 : width;
  label(ctx, f.artist, align === "left" ? x : x + width, y, side, 30, color, f.font || "manrope", align);
  if (f.metadata) {
    const right = align === "left";
    label(
      ctx,
      f.metadata,
      right ? x + width : x,
      y,
      width * 0.4,
      26,
      color,
      f.font || "barlow",
      right ? "right" : "left",
    );
  }
}

// Grain is generated once at a small fixed size. Do not read back or process
// the live poster's pixels, even when a motion photo is present.
let texture;
const grainPatterns = new WeakMap();
export function grain(ctx, w, h, opacity, frame = 0) {
  if (!ctx.createPattern || typeof document === "undefined") return;
  if (!texture) {
    texture = document.createElement("canvas");
    texture.width = texture.height = 160;
    const context = texture.getContext("2d");
    const pixels = context.createImageData(160, 160);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = Math.round(noise(i) * 255);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
      pixels.data[i + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
  }
  if (!grainPatterns.has(ctx)) grainPatterns.set(ctx, ctx.createPattern(texture, "repeat"));
  const pattern = grainPatterns.get(ctx);
  if (!pattern) return;
  const x = (frame * 37) % 160;
  const y = (frame * 59) % 160;
  ctx.save();
  ctx.translate(x, y);
  rect(ctx, -x, -y, w, h, pattern, opacity);
  ctx.restore();
}
