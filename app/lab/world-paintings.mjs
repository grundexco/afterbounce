import { artIndexFor } from "./worlds.mjs";
import { TAU, segment, gradient, glow, rect, noise, disc } from "./look-tools.mjs";
import { oval, polygon, paint, title, credits, sky } from "./world-tools.mjs";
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

// Brush marks are seeded by scene position so the colors stay put as the water moves.
export function lilies(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  sky(c, f, ["#203e38", "#447e74", "#8ba9a0", "#182e29"]);
  const horizon = h * 0.36;
  const glints = ["#bad0b5", "#e6dc9a", "#73ac9c", "#b39cae"];
  for (let depth = 0; depth < 6; depth++) {
    const base = horizon + (h - horizon) * (depth + 0.5) / 6;
    for (let i = 0; i < 24; i++) {
      const seed = depth * 37 + i;
      const x = w * noise(seed) + sin(t * 1.6 + i * 0.72) * (8 + mid * 28);
      const y = base + noise(seed + 200) * h * 0.085;
      const length = w * (0.017 + noise(seed + 20) * (0.046 + gesture * 0.041));
      segment(c, x, y, x + length * (1 + bass * 0.55), y + sin(t + i) * 2, glints[seed % 4] + "9b", 1.4 + depth * 0.52);
    }
  }
  for (let i = 0; i < 15; i++) {
    const x = w * (i / 14);
    const end = h * (0.57 + noise(i + 890) * 0.31);
    const bend = (12 + w * mid * 0.043) * sin(t * 1.5 + i);
    c.beginPath();
    c.moveTo(x, h);
    c.quadraticCurveTo(x - bend * 0.15, h * 0.88, x + bend, end);
    paint(c, null, "#183932", 3.8 + noise(i) * 5);
    oval(c, x + bend, end, 4 + treble * 4, 13 + noise(i + 42) * 14, bend / 140, "#edc984");
  }
  for (let i = 0; i < 5; i++) {
    const u = (i + t * 0.43) / 5 % 1;
    const radius = Math.min(w, h) * (0.06 + u * 0.45);
    oval(c, w * 0.64, h * 0.58, radius, radius * 0.24, -0.05, null, "#ffedc0" + (i % 2 ? "40" : "70"), 1 + attack * 4 * (1 - u));
  }
  glow(c, w * 0.25, h * 0.27, w * 0.53, h * 0.29, "#152e2c", 0.86);
  title(c, f, w / 2, h * 0.199, w * 0.83, h * 0.13, "#ffedc4");
  credits(c, f, w / 2, h * 0.296, w * 0.7, "#e3dfac", 31);
}

export function starfield(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  sky(c, f, ["#10152a", "#262a54", "#794951", "#aa7250"]);
  for (let i = 0; i < 59; i++) {
    const x = w * noise(i + 240);
    const y = h * (0.052 + 0.46 * noise(i + 420));
    const compass = noise(i + 81);
    const shimmer = 0.32 + 0.32 * sin(t * 3 + i) + treble * 0.32;
    rect(c, x, y, 1 + compass * 3, 1 + compass * 3, "#ffe4ad", shimmer);
  }
  for (let i = 0; i < 12; i++) {
    const u = (noise(i + 152) + t * (0.05 + i * 0.006)) % 1;
    const x = w * (1.14 - 1.45 * u);
    const y = h * (0.048 + noise(i + 80) * 0.37 + u * 0.18);
    const length = (9 + treble * 55 + attack * 38) * (0.4 + sin(u * Math.PI));
    segment(c, x, y, x + length * 1.77, y - length, "#ffd7879c", 1.5 + mid * 2);
  }
  for (let layer = 0; layer < 6; layer++) {
    const anchor = h * (0.54 + layer * 0.065);
    c.beginPath();
    c.moveTo(0, h);
    for (let i = 0; i <= 35; i++) {
      const u = i / 35;
      const dune = sin(u * (5 + gesture) + layer + t * (0.14 + layer * 0.035));
      const rise = (dune * 0.028 + sin(u * 17 + layer * 1.8) * 0.012) * (1 + bass * 0.62);
      c.lineTo(u * w, anchor + h * rise);
    }
    c.lineTo(w, h);
    c.closePath();
    paint(c, ["#4f394c", "#70505b", "#825851", "#9e6650", "#7d4f46", "#56353e"][layer], "#e4a36a53", 2);
  }
  title(c, f, w / 2, h * 0.32, w * 0.84, h * 0.16, "#ffe8bb", "#20182d", 4);
  credits(c, f, w / 2, h * 0.436, w * 0.7, "#fff0c8", 33);
}

export function stillLife(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  rect(c, 0, 0, w, h, "#e8ddc4");
  const cx = w * 0.51;
  const cy = h * 0.47;
  const size = Math.min(w, h);
  const inks = ["#203e56", "#b04f3b", "#e7ae57", "#5a6857", "#6c3954"];
  for (let i = 0; i < 9; i++) {
    const spread = 0.2 + gesture * 0.19 + bass * 0.07;
    const theta = (i * TAU) / 9 + 0.12 * sin(t + i);
    const x = cx + size * spread * cos(theta);
    const y = cy + size * spread * sin(theta);
    const extent = size * (0.075 + noise(i + 7) * 0.12) * (1 + mid * 0.31);
    c.save();
    c.translate(x, y);
    c.rotate(theta * 0.6 + sin(t * 1.8 + i) * (0.09 + attack * 0.17));
    polygon(c, [[-extent, -extent * 0.47], [extent * 0.52, -extent], [extent, extent * 0.38], [-extent * 0.53, extent * 0.85]], "#b6a18558");
    c.translate(-5, -8);
    polygon(c, [[-extent, -extent * 0.47], [extent * 0.52, -extent], [extent, extent * 0.38], [-extent * 0.53, extent * 0.85]], inks[i % 5], "#fcf0cb", 2.6);
    for (let seam = -3; seam <= 3; seam++) {
      const x = seam * extent * 0.16;
      segment(c, x, -extent * 0.35, x + mid * extent * 0.17, extent * (0.28 + treble * 0.23), "#fef4d35c", 1.8);
    }
    c.restore();
  }
  rect(c, w * 0.105, h * 0.648, w * 0.79, h * 0.19, "#eadfc5");
  title(c, f, w / 2, h * 0.704, w * 0.76, h * 0.113, "#29263b");
  credits(c, f, w / 2, h * 0.801, w * 0.69, "#41384e", 28);
}
