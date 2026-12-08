import { artIndexFor } from "./worlds.mjs";
import { TAU, segment, gradient, glow, rect, noise } from "./look-tools.mjs";
import { oval, polygon, paint, title, credits } from "./world-tools.mjs";
const { sin, cos } = Math;

// Project details from the original 512 × 768 panel onto each crop. The inset excludes the sheet seam.
export function plate(c, f, focus = 0.5, box = [0, 0, f.w, f.h]) {
  const [x, y, w, h] = box;
  const crop = artIndexFor(f.look) % 4;
  const scale = Math.max(w / 504, h / 760);
  const left = x + (w - 504 * scale) * 0.5,
    top = y + (h - 760 * scale) * focus;
  if (f.artwork)
    c.drawImage(
      f.artwork,
      512 * (crop % 2) + 4 + (x - left) / scale,
      768 * Math.floor(crop / 2) + 4 + (y - top) / scale,
      w / scale,
      h / scale,
      x,
      y,
      w,
      h,
    );
  return { X: (point) => left + (point - 4) * scale, Y: (point) => top + (point - 4) * scale, scale };
}
export function shade(c, f, start, end, color) {
  const y = start * f.h,
    h = (end - start) * f.h;
  rect(
    c,
    0,
    y,
    f.w,
    h,
    gradient(c, 0, y, 0, y + h, [
      [0, color.slice(0, 7) + "00"],
      [1, color],
    ]),
  );
}

function chalk(c, x, y, dx, dy, seed, width, color) {
  c.beginPath();
  c.moveTo(x, y);
  for (let i = 1; i <= 22; i++) {
    const px = x + (dx * i) / 22,
      py = y + (dy * i) / 22;
    c.lineTo(px + (noise(i + seed) - 0.5) * width, py + (noise(i + seed * 7) - 0.5) * width);
  }
  paint(c, null, color, width * 0.57);
}
export function radio(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  const { X, Y, scale } = plate(c, f, 0.404);
  const n = Math.floor(t * 5);
  for (const [x, y] of [
    [118, 385],
    [377, 336],
  ]) {
    const radius = (14 + gesture * 12 + bass * (17 + gesture * 16)) * scale;
    glow(c, X(x), Y(y), radius * 2.5, radius * 2.5, "#fe4014", bass);
    for (let j = 0; j < 4; j++) {
      c.beginPath();
      for (let k = 0; k <= 48; k++) {
        const a = (k * TAU) / 48,
          r = radius * (0.53 + j * 0.24 + 0.16 * noise(k + j * 100 + n));
        c.lineTo(X(x) + cos(a) * r, Y(y) + sin(a) * r);
      }
      paint(c, null, ["#0f1211", "#ffcc48", "#fffadd", "#e52a18"][j], 2 + treble * 6);
    }
  }
  c.save();
  c.translate(X(88), Y(262));
  c.rotate(-0.12);
  for (let i = 0; i < 16; i++) {
    const bar = (12 + (bass * 0.5 + treble + mid * 0.6) * noise(71 + i + n) * 84) * scale;
    chalk(c, i * 17 * scale, 18, 3, -bar, i + n, 7, i % 3 ? "#f8de87" : "#e43119");
  }
  c.restore();
  for (let j = 0; j < 8 + gesture * 12; j++) {
    const x = noise(j + 110) * w,
      y = noise(j + 47) * h;
    if (x > w * 0.18 && x < w * 0.81) continue;
    chalk(c, x, y, 48 + attack * 115, -56 - mid * 49, j + n, 10, j % 2 ? "#fed939" : "#f73118");
  }
  c.save();
  c.translate(w * 0.478, h * 0.671);
  c.rotate(-0.074);
  for (let i = 0; i < 16; i++)
    chalk(
      c,
      -w * 0.419 + noise(i) * 27,
      (i - 8) * h * 0.012,
      w * 0.802 + noise(i + 17) * 22,
      8,
      i,
      26,
      "#17130f",
    );
  title(c, f, 0, 0, w * 0.78, h * 0.161, "#fff5d0");
  chalk(c, -w * 0.333, h * 0.095, w * 0.693, 7, n, 10, "#fc3427");
  rect(c, -w * 0.344, h * 0.11, w * 0.688, 49, "#ffcd37");
  credits(c, f, 0, h * 0.11 + 24, w * 0.657, "#110f10", 29);
  c.restore();
}

export function lilies(c, f) {
  const { w, h, t, bass, mid, gesture, treble, attack } = f;
  const { X, Y } = plate(c, f, 0.58);
  c.save();
  c.globalCompositeOperation = "screen";
  glow(c, X(290), Y(322), w * (0.31 + bass * 0.31), h * 0.44, "#f8d492", 0.055 + bass * 0.43);
  for (let i = 0; i < 160; i++) {
    const u = noise(i + 66),
      x = noise(i + 404) * w + 14 * sin(t + i),
      y = (0.26 + 0.74 * u) * h + 4 * sin(t * 1.5 + i * 0.29);
    const glint = (0.5 + 0.5 * sin(4 * t + 33 * u + i)) * (0.23 + treble * 0.9);
    rect(c, x, y, 4 + (8 + mid * 53) * u, 1.5 + noise(i) * 4, "#ffe4a0", glint);
  }
  for (const [x, y] of [
    [275, 404],
    [134, 562],
    [346, 662],
    [98, 338],
  ]) {
    const size = 48 + gesture * 88 + bass * 94;
    glow(c, X(x), Y(y), size, size * 0.6, "#feb6b8", 0.13 + 0.4 * mid);
    for (let j = 0; j < 5; j++) {
      const phase = (t * 0.36 + j * 0.2 + noise(x)) % 1;
      c.globalAlpha = (1 - phase) * (0.32 + attack * 0.67);
      oval(c, X(x), Y(y), size * phase, size * phase * 0.254, -0.04, null, "#fffae0", 3 + bass * 4);
    }
    c.globalAlpha = 1;
  }
  c.restore();
  for (const [x, y] of [
    [405, 534],
    [270, 643],
    [192, 322],
  ]) {
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12,
        span = 10 + bass * 14;
      oval(c, X(x) + cos(a) * span, Y(y) + sin(a) * span * 0.4, span * 0.83, 5, a * 0.64, "#ffd8dfb8");
    }
  }
  shade(c, f, 0.404, 1, "#052e49ee");
  title(c, f, w * 0.47, h * 0.656, w * 0.76, h * 0.159, "#fffbe9", "#264449", 2);
  credits(c, f, w * 0.47, h * 0.774, w * 0.695, "#f5edcc", 33);
}

export function starfield(c, f) {
  const { w, h, t, bass, treble, mid, attack, gesture } = f;
  const { X, Y, scale } = plate(c, f, 0.323);
  c.save();
  c.lineCap = "round";
  for (const [x, y, r] of [
    [450, 93, 62],
    [288, 74, 34],
    [136, 67, 34],
    [50, 166, 39],
    [384, 184, 29],
    [191, 325, 28],
  ]) {
    const size = r * scale * (0.72 + 0.49 * bass);
    glow(c, X(x), Y(y), size * 2.32, size * 2.22, "#ffd538", 0.21 + 0.5 * treble);
    for (let i = 0; i < 34; i++) {
      const a = TAU * noise(i + x) + t * (1.29 + noise(i)) + 0.38 * mid;
      const radius = size * (0.398 + noise(i + 58) * 0.76);
      c.beginPath();
      c.arc(X(x), Y(y), radius, a, a + 0.12 + noise(i + 98) * 0.49);
      paint(c, null, i % 3 ? "#ffdc68b9" : "#fff3b1e6", 2 + attack * 6);
    }
  }
  for (let j = 0; j < 390; j++) {
    const a = noise(j + 414) * TAU + t * 0.39,
      r = 32 + noise(j) * 259;
    const dx = cos(a) * r,
      dy = sin(a) * r * 0.68;
    const x = X(248) + dx * scale,
      y = Y(202) + dy * scale + sin(dx / 58) * 31;
    const swirl = a + 0.36 * sin(a + t);
    const length = 8 + (mid + 0.34) * gesture * 52;
    segment(
      c,
      x,
      y,
      x - sin(swirl) * length,
      y + cos(swirl) * length * 0.68,
      ["#a8cff083", "#325aabbf", "#ffda6669", "#f4eedebe"][j % 4],
      1.6 + noise(j) * 5,
    );
  }
  c.restore();
  for (let i = 0; i < 72; i++) {
    const x = noise(i + 33) * w,
      y = h * (0.83 + 0.23 * noise(i + 46)),
      lean = sin(t * 2.3 + x * 0.006) * 26 + 42 * mid;
    segment(c, x, y, x + lean, y - 24 - 36 * bass, i % 2 ? "#7039269c" : "#ffe059ca", 4);
  }
  glow(c, w * 0.474, h * 0.661, w * 0.679, h * 0.236, "#062155", 0.96);
  title(c, f, w * 0.477, h * 0.621, w * 0.786, h * 0.178, "#fff7bb", "#06223f", 5, -0.061);
  credits(c, f, w * 0.475, h * 0.747, w * 0.714, "#fff8cf", 43);
}

export function stillLife(c, f) {
  const { w, h, bass, mid, t, gesture, attack } = f;
  const { X, Y } = plate(c, f, 0.478);
  c.save();
  c.globalCompositeOperation = "multiply";
  for (let j = 0; j < 8; j++) {
    const x = w * noise(j + 66),
      y = h * noise(j + 794);
    const r = (0.095 + 0.115 * gesture + 0.14 * bass) * w;
    const a = t * 0.46 + j;
    polygon(
      c,
      [
        [x, y],
        [x + r * cos(a), y + r * sin(a)],
        [x + 0.4 * r * cos(a + 1.74), y + 0.6 * r * sin(a + 1.74)],
      ],
      j % 2 ? "#da571e99" : "#203956b5",
    );
  }
  c.restore();
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    for (let j = 0; j <= 50; j++) {
      const u = j / 50;
      const pluck =
        sin(Math.PI * u) * sin(u * TAU * (1 + i * 0.5) + t * 7) * (5 + mid * 28 + attack * 14);
      c.lineTo(X(139 + i * 8) - u * 6 + pluck, Y(108 + 369 * u));
    }
    paint(c, null, i % 2 ? "#291910" : "#fbdeb3", 2 + 2 * bass);
  }
  c.save();
  c.translate(w * 0.51, h * 0.716);
  c.rotate(0.081);
  polygon(
    c,
    [
      [-w * 0.44, -h * 0.093],
      [w * 0.332, -h * 0.122],
      [w * 0.405, h * 0.084],
      [-w * 0.369, h * 0.1],
    ],
    "#162b3b",
  );
  title(c, f, 0, -0.012 * h, w * 0.684, h * 0.144, "#ffe3ae");
  rect(c, -w * 0.362, h * 0.084, w * 0.703, 47, "#f5d296");
  credits(c, f, -w * 0.01, h * 0.084 + 23, w * 0.623, "#271b13", 29);
  c.restore();
}
