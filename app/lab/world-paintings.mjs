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

// Reuse the dry brush layer. Only light, wind and reflections need to be painted each frame.
const underpaint = new Map();
function landscape(c, f, pond) {
  if (typeof document === "undefined") return;
  const { w, h, look } = f;
  const key = [look, w, h].join("-");
  let canvas = underpaint.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * 0.67);
    canvas.height = Math.ceil(h * 0.67);
    const brush = canvas.getContext("2d");
    brush.scale(canvas.width / w, canvas.height / h);
    brush.lineCap = "round";
    const palette = pond
      ? ["#899783", "#e6b971", "#3f8984", "#fbd4ab", "#9eb2b9", "#cf7892"]
      : ["#2986a7", "#70449f", "#2582a9", "#85d3c9", "#b5b0df", "#fad497"];
    for (let i = 0; i < 3100; i++) {
      const u = noise(i + 37),
        v = noise(i + 6480),
        x = u * w;
      const y = h * (pond ? 0.25 + v * 0.69 : 0.03 + 0.54 * v + 0.053 * sin(u * 7 + v * 4));
      const dx = w * (0.008 + 0.059 * noise(i + 804));
      const highlight = pond && Math.abs(u - 0.67) < v * 0.11 + 0.07;
      brush.globalAlpha = (highlight ? 0.42 : 0.15) * (0.24 + noise(4801 + i));
      segment(
        brush,
        x,
        y,
        x + dx,
        y + (pond ? sin(i) * 4 : dx * 0.48 * cos(7 * u + v * 4)),
        highlight ? "#ffe298" : palette[i % 6],
        1 + noise(i + 90) * 10,
      );
    }
    if (underpaint.size >= 6) underpaint.clear();
    underpaint.set(key, canvas);
  }
  c.drawImage(canvas, 0, 0, w, h);
}

// Brush marks are seeded by scene position so the colors stay put as the water moves.
export function lilies(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  sky(c, f, ["#183443", "#746d82", "#efb38f", "#508e92", "#233e4d"]);
  const horizon = h * 0.36;
  glow(c, w * 0.67, horizon, w * (0.26 + mid * 0.26), h * 0.24, "#ffd58a", 0.65 + 0.28 * bass);
  disc(c, w * 0.67, horizon, Math.min(w, h) * (0.056 + bass * 0.022), "#ffe6b6");
  for (let i = 0; i < 90; i++) {
    const x = (i * w) / 89;
    const v = Math.pow(Math.abs(i / 89 - 0.67), 1.4);
    const edge = horizon + h * 0.032;
    const size = (0.044 + 0.94 * v) * (0.32 + 0.68 * noise(i + 400)) * h * 0.53;
    oval(c, x, edge - size * 0.39, w * (0.009 + 0.035 * noise(i + 2)), size * 0.59, -0.1, "#244f52ac");
    segment(c, x, edge, x + sin(i) * 8, edge + size * 0.48, "#51625874", 9);
  }
  landscape(c, f, true);
  for (let i = 0; i < 46; i++) {
    const v = i / 46,
      x = w * (0.67 + sin(t * 2 + i * 2.4) * (0.022 + 0.042 * v)),
      span = w * (0.03 + noise(i + 59) * 0.12) * (0.58 + f.bandAt(v));
    rect(
      c,
      x - span * 0.5,
      horizon + h * (0.033 + v * 0.392),
      span,
      1 + treble * 6,
      "#ffdf98",
      0.84 - v * 0.61,
    );
  }
  const glints = ["#bad0b5", "#e6dc9a", "#73ac9c", "#b39cae"];
  for (let depth = 0; depth < 6; depth++) {
    const base = horizon + ((h - horizon) * (depth + 0.5)) / 6;
    for (let i = 0; i < 24; i++) {
      const seed = depth * 37 + i;
      const x = w * noise(seed) + sin(t * 1.6 + i * 0.72) * (8 + mid * 28);
      const y = base + noise(seed + 200) * h * 0.085;
      const length = w * (0.017 + noise(seed + 20) * (0.046 + gesture * 0.041));
      segment(
        c,
        x,
        y,
        x + length * (1 + bass * 0.55),
        y + sin(t + i) * 2,
        glints[seed % 4] + "9b",
        1.4 + depth * 0.52,
      );
    }
  }
  for (let i = 0; i < 28; i++) {
    const x = w * noise(i + 170),
      y = h * (0.52 + noise(i + 97) * 0.46) + sin(t * 1.6 + i) * 6;
    const radius = 9 + noise(i + 300) * 38;
    oval(c, x, y, radius, radius * 0.31, -0.13, "#285e52c9", "#bbd1a2a8", 2);
    if (i % 3 === 0)
      for (let k = -2; k <= 2; k++)
        oval(
          c,
          x + k * 4,
          y - 7,
          4 + treble * 4,
          radius * 0.25,
          -k * (0.28 + mid * 0.23),
          k % 2 ? "#f7a6ad" : "#fff4ce",
        );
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
    const u = ((i + t * 0.43) / 5) % 1;
    const radius = Math.min(w, h) * (0.035 + u * (0.2 + gesture * 0.5) + bass * 0.04);
    oval(
      c,
      w * 0.64,
      h * 0.58,
      radius,
      radius * 0.24,
      -0.05,
      null,
      "#ffedc0" + (i % 2 ? "69" : "ad"),
      1.7 + attack * 5 * (1 - u),
    );
  }
  glow(c, w * 0.46, h * 0.23, w * 0.71, h * 0.22, "#102b32", 0.92);
  title(c, f, w / 2, h * 0.199, w * 0.83, h * 0.13, "#ffedc4");
  credits(c, f, w / 2, h * 0.282, w * 0.7, "#ffeaca", 31, true);
}

export function starfield(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  sky(c, f, ["#10152a", "#262a54", "#794951", "#aa7250"]);
  landscape(c, f, false);
  for (let j = 0; j < 6; j++) {
    const x = w * (0.14 + j * 0.149),
      y = h * (0.117 + 0.047 * sin(j * 2.41));
    const r = 6 + noise(j + 14) * 10 + 17 * f.bandAt(j / 5);
    glow(c, x, y, 5 * r, 5 * r, "#ffa442", 0.42 + treble * 0.32);
    disc(c, x, y, r * 0.38, "#ffedc3");
    for (let k = 0; k < 3; k++) {
      const a = t * 0.43 + k * 1.88 + j;
      c.beginPath();
      c.arc(x, y, r * (0.81 + k * 0.41), a, a + 4.72);
      paint(c, null, k === 2 ? "#95dbdc86" : "#ffc960b0", k === 2 ? 2 : 4);
    }
  }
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
  for (let j = 0; j < 84; j++) {
    const u = j / 83,
      x = w * u,
      y = h * (0.71 + noise(j + 172) * 0.32);
    const wind = sin(t * 1.74 - u * 7) * (0.028 + 0.053 * gesture + 0.064 * mid);
    const tip = x + wind * w;
    c.beginPath();
    c.moveTo(x, h);
    c.quadraticCurveTo(x, h * 0.86, tip, y);
    paint(c, null, j % 2 ? "#db984e" : "#593246", 3);
    const size = 10 + noise(j + 32) * 14 + f.bandAt(u) * 15;
    for (let k = -1; k <= 1; k++)
      oval(
        c,
        tip + k * 4,
        y + k * 6,
        size * 0.18,
        size,
        wind * 3 + k * 0.25,
        j % 3 ? "#ffc868" : "#f49b3a",
      );
  }
  title(c, f, w / 2, h * 0.32, w * 0.84, h * 0.16, "#ffe8bb", "#20182d", 4);
  credits(c, f, w / 2, h * 0.436, w * 0.7, "#fff0c8", 33, true);
}

export function stillLife(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  rect(c, 0, 0, w, h, "#e8ddc4");
  const cx = w * 0.51;
  const cy = h * 0.371;
  const size = Math.min(w, h * 0.845);
  const inks = ["#203e56", "#b04f3b", "#e7ae57", "#5a6857", "#6c3954"];
  for (let i = 0; i < 9; i++) {
    const spread = 0.14 + gesture * 0.14 + f.bandAt(i / 8) * 0.09;
    const theta = (i * TAU) / 9 + 0.12 * sin(t + i);
    const x = cx + size * spread * cos(theta);
    const y = cy + size * spread * sin(theta);
    const extent = size * (0.075 + noise(i + 7) * 0.12) * (1 + mid * 0.31);
    c.save();
    c.translate(x, y);
    c.rotate(theta * 0.6 + sin(t * 1.8 + i) * (0.09 + attack * 0.17));
    polygon(
      c,
      [
        [-extent, -extent * 0.47],
        [extent * 0.52, -extent],
        [extent, extent * 0.38],
        [-extent * 0.53, extent * 0.85],
      ],
      "#b6a18558",
    );
    c.translate(-5, -8);
    polygon(
      c,
      [
        [-extent, -extent * 0.47],
        [extent * 0.52, -extent],
        [extent, extent * 0.38],
        [-extent * 0.53, extent * 0.85],
      ],
      inks[i % 5],
      "#fcf0cb",
      2.6,
    );
    for (let seam = -3; seam <= 3; seam++) {
      const x = seam * extent * 0.16;
      segment(
        c,
        x,
        -extent * 0.35,
        x + mid * extent * 0.17,
        extent * (0.28 + treble * 0.23),
        "#fef4d35c",
        1.8,
      );
    }
    c.restore();
  }
  c.save();
  c.translate(cx, cy);
  c.rotate(0.39 + sin(t) * 0.043);
  const radius = size * (0.19 + 0.038 * bass);
  disc(c, 0, 0, radius, "#132634", "#e8c678", 6);
  for (let j = 1; j < 8; j++) disc(c, 0, 0, radius * (0.25 + j * 0.09), null, "#d7ccad68", 2);
  disc(c, 0, 0, radius * 0.32, "#ea874c");
  disc(c, 0, 0, radius * 0.08, "#f8d896");
  polygon(
    c,
    [
      [-radius * 1.2, -radius * 0.53],
      [radius * 0.31, -radius * 1.65],
      [radius * 0.11, -radius * 0.61],
      [-radius, 0.2 * radius],
    ],
    "#f3ad1dce",
    "#161e21",
    4,
  );
  for (let j = 0; j < 5; j++) {
    const x = radius * (-0.68 + 0.3 * j);
    c.beginPath();
    c.moveTo(x, -radius * 1.37);
    c.quadraticCurveTo(x + f.waveAt(j / 5) * 64, 0, x - radius * 0.47, radius * 1.45);
    paint(c, null, "#fff8df", 2.6 + treble * 2);
  }
  c.restore();
  rect(c, w * 0.105, h * 0.648, w * 0.79, h * 0.19, "#eadfc5");
  title(c, f, w / 2, h * 0.704, w * 0.76, h * 0.113, "#29263b");
  credits(c, f, w / 2, h * 0.793, w * 0.69, "#41384e", 28, true);
}
