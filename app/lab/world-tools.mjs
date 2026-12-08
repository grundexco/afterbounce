import { TAU, label, typeset, gradient, noise, rect } from "./look-tools.mjs";

export function paint(c, fill, edge, weight = 1) {
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = weight;
    c.stroke();
  }
}
export function polygon(c, points, fill, edge, weight) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  paint(c, fill, edge, weight);
}
export function oval(c, x, y, rx, ry, angle, fill, edge, weight) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), angle, 0, TAU);
  paint(c, fill, edge, weight);
}
export function star(c, x, y, r, points, ratio, fill, angle = 0, edge, weight) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = angle + (i * Math.PI) / points,
      distance = i % 2 ? r * ratio : r;
    c.lineTo(x + distance * Math.cos(a), y + distance * Math.sin(a));
  }
  c.closePath();
  paint(c, fill, edge, weight);
}
export function sky(c, f, colors) {
  rect(
    c,
    0,
    0,
    f.w,
    f.h,
    gradient(
      c,
      0,
      0,
      0,
      f.h,
      colors.map((color, i) => [i / (colors.length - 1), color]),
    ),
  );
}
export function speckles(c, f, color, count, spread = 2) {
  for (let i = 0; i < count; i++) {
    const size = 0.6 + noise(7000 + i) * spread;
    rect(c, noise(i) * f.w, noise(1900 + i) * f.h, size, size, color, 0.2 + 0.8 * noise(800 + i));
  }
}

// Keep a complete, measured title even when the artist switches lettering or frame shape.
export function title(c, f, x, y, width, height, ink, shadow, depth = 0, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  if (shadow) label(c, f.lettering, depth, depth, width, height, shadow, f.font, "center", 2);
  label(c, f.lettering, 0, 0, width, height, ink, f.font, "center", 2);
  c.restore();
}
export function credits(c, f, x, y, width, ink, size = 32, compact = false) {
  const split = f.artist && f.metadata;
  if (compact && split) {
    const face = typeset(c, f.artist, width * 0.62, size, f.font, 1);
    const meta = typeset(c, f.metadata, width * 0.35, size, f.font, 1);
    c.font = face.font;
    const artistWidth = Math.min(width * 0.62, c.measureText(f.artist).width);
    c.font = meta.font;
    const metaWidth = Math.min(width * 0.35, c.measureText(f.metadata).width);
    const gap = Math.min(width * 0.07, size * 1.55);
    const left = x - (artistWidth + gap + metaWidth) / 2;
    label(c, f.artist, left + artistWidth / 2, y, width * 0.62, size, ink, f.font);
    label(c, f.metadata, left + artistWidth + gap + metaWidth / 2, y, width * 0.35, size, ink, f.font);
    return;
  }
  label(
    c,
    f.artist,
    split ? x - width / 2 : x,
    y,
    split ? width * 0.56 : width,
    size,
    ink,
    f.font,
    split ? "left" : "center",
  );
  label(
    c,
    f.metadata,
    split ? x + width / 2 : x,
    y,
    split ? width * 0.41 : width,
    size,
    ink,
    f.font,
    split ? "right" : "center",
  );
}

// Displace narrow strips of a measured title. Only the lettering is rasterized, once per layout.
const typeCache = new Map();
export function waveTitle(c, f, x, y, w, h, ink, warp) {
  if (!f.lettering) return;
  if (typeof document === "undefined") {
    title(c, f, x, y, w, h, ink);
    return;
  }
  const block = typeset(c, f.lettering, w * 0.94, h * 0.82, f.font, 2);
  const key = [block.font, block.lines.join("\n"), w, h, ink, document.fonts.check(block.font)].join(
    "|",
  );
  let layer = typeCache.get(key);
  if (!layer) {
    layer = document.createElement("canvas");
    layer.width = Math.ceil(w);
    layer.height = Math.ceil(h * 1.15);
    label(
      layer.getContext("2d"),
      f.lettering,
      w / 2,
      layer.height / 2,
      w * 0.94,
      h * 0.82,
      ink,
      f.font,
      "center",
      2,
    );
    if (typeCache.size >= 12) typeCache.clear();
    typeCache.set(key, layer);
  }
  for (let i = 0; i < layer.width; i += 4) {
    const u = i / layer.width,
      dy = warp(u),
      len = Math.min(4, layer.width - i);
    c.drawImage(
      layer,
      i,
      0,
      len,
      layer.height,
      x - w / 2 + i,
      y - layer.height / 2 + dy,
      len + 0.6,
      layer.height,
    );
  }
}
