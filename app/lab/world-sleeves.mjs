import { TAU, disc, segment, glow, rect, noise } from "./look-tools.mjs";
import { oval, star, polygon, paint, title, credits, waveTitle } from "./world-tools.mjs";
import { plate, shade } from "./world-paintings.mjs";
const { sin, cos } = Math;

export function infrared(c, f) {
  const { w, h, t, bass, treble, mid, gesture, attack } = f;
  plate(c, f, 0.446);
  const x = w * 0.482,
    y = h * 0.445,
    size = Math.min(w, h);
  c.save();
  c.globalCompositeOperation = "screen";
  glow(c, x, y, size * (0.33 + bass * 0.4), size * (0.37 + bass * 0.4), "#ec126f", 0.22 + 0.54 * bass);
  for (let j = 0; j < 5; j++) {
    const radius = size * (0.211 + gesture * 0.161 + ((j + t * 0.62) % 5) * 0.061 + mid * 0.053);
    disc(
      c,
      x,
      y,
      radius,
      null,
      ["#ff3b9c", "#7d40ca", "#fa9d68", "#f55074", "#8121b4"][j],
      1.7 + j * 0.69,
    );
  }
  for (let i = 0; i < 100; i++) {
    const a = TAU * noise(i) + 0.033 * t,
      r = size * (0.31 + 0.32 * noise(i + 99));
    const len = r * (1.016 + attack * 0.28 + treble * 0.076);
    segment(
      c,
      x + r * cos(a),
      y + r * sin(a),
      x + len * cos(a),
      y + len * sin(a),
      "#ff7ca8",
      1 + 3 * noise(i),
    );
  }
  c.restore();
  const curve = (u) => -cos(Math.PI * 2 * u) * (9 + mid * 17);
  waveTitle(c, f, x, y + 6, w * 0.747, h * 0.222, "#ff6c8d", curve);
  waveTitle(c, f, x, y, w * 0.721, h * 0.222, "#180f20", curve);
  c.save();
  c.translate(x, h * 0.643);
  c.rotate(-0.06);
  rect(c, -w * 0.333, -22, w * 0.666, 44, "#150d13");
  credits(c, f, 0, 0, w * 0.614, "#feb7cc", 30);
  c.restore();
}

export function fever(c, f) {
  const { w, h, t, bass, treble, mid, attack, gesture } = f;
  const { X, Y, scale } = plate(c, f, 0.406);
  const eye = X(368),
    ey = Y(151);
  const pupil = scale * (7 + 19 * bass);
  disc(c, eye, ey, pupil, "#140f0e");
  disc(c, eye + pupil * 0.38, ey - pupil * 0.41, 3 + 7 * treble, "#fff9b0");
  const x = X(282),
    y = Y(459);
  glow(c, x, y, w * (0.24 + attack * 0.25), h * 0.212, "#ff2500", 0.07 + 0.65 * bass);
  const seed = Math.floor(t * 7);
  for (let i = 0; i < 95; i++) {
    const a = TAU * noise(i + 13) + sin(t) * 0.11;
    const r = (0.251 + noise(i + 461) * 0.41) * w;
    const span = w * (0.031 + gesture * noise(i + seed) * (0.04 + attack * 0.58 + mid * 0.23));
    const px = x + cos(a) * r,
      py = y + sin(a) * r;
    const color = ["#00b4be", "#ff7b11", "#fbefcd", "#101422"][i % 4];
    if (i % 3)
      polygon(
        c,
        [
          [px, py],
          [px + sin(a) * 9, py - cos(a) * 9],
          [px + cos(a) * span, py + sin(a) * span],
        ],
        color,
      );
    else disc(c, px, py, 1 + noise(seed + 64 * i) * (5 + treble * 14), color);
  }
  title(c, f, w * 0.451, h * 0.199, w * 0.744, h * 0.172, "#fff6d3", "#121514", 9, -0.19);
  c.save();
  c.translate(w * 0.472, h * 0.785);
  c.rotate(-0.113);
  rect(c, -w * 0.373, -30, w * 0.746, 60, "#02bec6");
  credits(c, f, 0, 0, w * 0.688, "#180f12", 39);
  c.restore();
}

export function prism(c, f) {
  const { w, h, t, mid, bass, attack, gesture } = f;
  const { X, Y } = plate(c, f, 0.45);
  const x = X(282),
    y = Y(313),
    sea = Y(515);
  const colors = ["#ff314d", "#ff803f", "#ffe266", "#89fba0", "#22d6ff", "#315fff", "#b06bf8"];
  c.save();
  c.globalCompositeOperation = "screen";
  const beam = y + sin(t * 0.82) * h * 0.036;
  segment(c, 0, beam + h * 0.084, x, beam, "#ffe6c4", 3 + bass * 10);
  for (let j = 0; j < 7; j++) {
    const fan = (j - 3) * (0.012 + 0.055 * gesture + 0.037 * mid);
    const end = beam + h * (fan - 0.07);
    const band = 5 + 13 * bass + 7 * attack;
    polygon(
      c,
      [
        [x, beam],
        [w, end - band],
        [w, end + band],
      ],
      colors[j] + "bb",
    );
    for (let i = 0; i < 22; i++) {
      const u = noise(i + 33 * j);
      const px = x + (w - x) * u + sin(i + t * 2) * 15;
      rect(
        c,
        px,
        sea + (h - sea) * noise(j * 55 + i),
        5 + (1 - u) * 27,
        1 + 4 * mid,
        colors[j],
        0.35 + 0.35 * sin(i + t),
      );
    }
  }
  glow(c, x, beam, 91 + 189 * bass, 115 + 142 * attack, "#fff0cf", 0.38 + 0.53 * bass);
  c.restore();
  shade(c, f, 0.48, 1, "#070a1af1");
  title(c, f, w * 0.474, h * 0.677, w * 0.784, h * 0.125, "#fff3d8");
  credits(c, f, w * 0.474, h * 0.782, w * 0.71, "#fff1dd", 26);
}

export function archive(c, f) {
  const { w, h, t, gesture, bass, attack, mid } = f;
  rect(c, 0, 0, w, h, "#101111");
  const gap = 9,
    photo = w * (0.637 + gesture * 0.181);
  plate(c, f, 0.48, [0, h * 0.133, photo, h * 0.648]);
  rect(c, 0, h * 0.133, photo, h * 0.648, "#dfb985", 0.06 + bass * 0.21);
  const thumbH = h * 0.231;
  c.save();
  c.beginPath();
  c.rect(photo + gap, h * 0.133, w - photo - gap, h * 0.648);
  c.clip();
  for (let j = 0; j < 5; j++) {
    const start = h * 0.133 + (j - 1 - ((t * 0.58) % 1)) * thumbH;
    const width = w - photo - gap * 2;
    plate(c, f, 0.19, [photo + gap, start, width, thumbH - gap]);
    rect(
      c,
      photo + gap,
      start,
      width,
      thumbH - gap,
      j % 2 ? "#ce2d17" : "#110b0a",
      0.21 + 0.19 * cos(t * 3 + j + mid),
    );
    for (let i = 0; i < 6; i++) rect(c, w - 21, start + 6 + (i * thumbH) / 6, 8, 13, "#ddd5c3");
  }
  c.restore();
  for (let i = 0; i < 7; i++) {
    const pos = noise(i) * w;
    segment(c, pos, h * 0.14, pos + 6, h * 0.774, "#ffefea25", 1 + attack * 4);
  }
  const orange = "#ff4b22";
  c.save();
  c.translate(w * 0.43, h * 0.708);
  c.rotate(-0.035);
  rect(c, -w * 0.378, -h * 0.088, w * 0.756, h * 0.176, "#eee7d5");
  title(c, f, 0, 0, w * 0.71, h * 0.152, "#151315");
  c.restore();
  credits(c, f, w * 0.474, h * 0.092, w * 0.8, "#f3ecdc", 33);
  const px = 0.132 * w,
    py = h * 0.419;
  c.lineWidth = 5 + attack * 13;
  c.strokeStyle = orange;
  c.beginPath();
  c.arc(px, py, 37 + 43 * bass, 0.2, TAU * 1.22);
  c.stroke();
  segment(c, px + 43, py - 45, px + 98, py - 106, orange, 6);
  for (let i = 0; i < 18; i++)
    rect(c, w * 0.067 + i * 9, h * 0.837, 3, 6 + noise(i) * 31 * (0.5 + mid), orange);
}

export function candy(c, f) {
  const { w, h, bass, t, treble, gesture, attack } = f;
  const { X, Y } = plate(c, f, 0.42);
  const x = X(177),
    y = Y(302);
  glow(c, x, y, w * (0.29 + bass * 0.33), h * 0.326, "#ff7045", 0.18 + 0.45 * bass);
  for (let i = 0; i < 48; i++) {
    const u = (noise(i) + t * (0.09 + 0.17 * noise(i + 41))) % 1;
    const px = w * (1.24 - u * 1.48),
      py = h * (noise(i + 701) * 0.814 - 0.18 + u * 0.582);
    const len = (18 + gesture * 197) * noise(i + 13) * (0.49 + attack + treble);
    const color = ["#fff583", "#ffeced", "#94ffff"][i % 3];
    if (i % 3 === 0) segment(c, px, py, px + len, py - len * 0.66, color, 3 + gesture * 3);
    star(c, px, py, (5 + 18 * noise(96 + i)) * (0.64 + treble + attack), 4, 0.169, color, i % 2 ? 0 : t);
  }
  const y0 = h * 0.611;
  const bend = (u) => sin(u * Math.PI) * (-25 - 24 * bass);
  for (const [shift, ink] of [
    [18, "#450f74"],
    [10, "#ff1968"],
    [5, "#4d1b69"],
    [0, "#fff18b"],
  ])
    waveTitle(c, f, w * 0.472, y0 + shift, w * 0.838, h * 0.229, ink, bend);
  oval(c, w * 0.48, h * 0.751, w * 0.38, h * 0.041, 0, "#561067", "#ffc2fa", 5);
  credits(c, f, w * 0.48, h * 0.751, w * 0.641, "#fffbcc", 30);
}

export function carnival(c, f) {
  const { w, h, t, bass, treble, gesture, mid, attack } = f;
  const { X, Y, scale } = plate(c, f, 0.387);
  const cx = X(289),
    cy = Y(291);
  c.save();
  c.globalCompositeOperation = "screen";
  for (let i = 0; i < 20; i++) {
    const a = (i * TAU) / 20;
    const px = cx + scale * (166 * cos(a) - 43 + 24 * sin(a)),
      py = cy + scale * (209 * sin(a) + 28 * cos(a));
    const on = 0.5 + 0.5 * cos(4 * a - t * 6.4);
    c.globalAlpha = 0.18 + 0.79 * on;
    segment(c, cx, cy, px, py, "#fc2353", 1.4 + mid * 5);
    const size = (0.42 + gesture * 0.88) * (24 + 56 * bass);
    glow(c, px, py, size, size, "#ff1445", 0.86);
    disc(c, px, py, 3 + 7 * treble, "#fff7d6");
  }
  c.globalAlpha = 1;
  glow(c, cx, cy, 52 + attack * 182, 61 + bass * 106, "#ffe78c", 0.61);
  glow(c, X(331), Y(82), 157 + 98 * bass, 180, "#55fa50", 0.17 + 0.28 * mid);
  c.restore();
  shade(c, f, 0.504, 1, "#0f0311f7");
  title(c, f, w * 0.48, h * 0.676, w * 0.797, h * 0.169, "#ffe7b5", "#60172a", 5, -0.036);
  credits(c, f, w * 0.478, h * 0.799, w * 0.71, "#ffe6b8", 30);
}

export function windshield(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  const { X, Y } = plate(c, f, 0.56);
  c.save();
  c.globalCompositeOperation = "screen";
  for (const x of [65, 188, 280, 374]) {
    const size = (0.16 + bass * 0.24) * w;
    glow(c, X(x), Y(496), size, size * 0.53, "#ff1904", 0.21 + 0.54 * bass);
    rect(c, X(x) - size * 0.6, Y(496), size * 1.2, 3 + attack * 13, "#ff6235", 0.4);
  }
  c.restore();
  for (let i = 0; i < 186; i++) {
    const speed = 0.08 + 0.31 * noise(i + 33);
    const phase = (t * speed + noise(i + 71)) % 1;
    const x = w * (noise(i) + 0.04 * sin(phase * 1.9)),
      y = h * phase;
    const span = 5 + gesture * speed * 169 + treble * 18;
    segment(c, x, y, x + span * 0.103, y - span, "#ffe3db42", 0.9 + noise(i) * 2);
    if (i % 4 === 0) oval(c, x, y, 1 + noise(i) * 3, 4 + mid * 6, -0.085, "#ffa6857c");
  }
  glow(c, w * 0.48, h * 0.319, w * 0.58, h * 0.21, "#12030e", 0.84);
  title(c, f, w * 0.47, h * 0.311, w * 0.79, h * 0.172, "#fff4df", "#5b0805", 3, -0.042);
  credits(c, f, w * 0.477, h * 0.447, w * 0.702, "#ffdbba", 33);
}

export function rodeo(c, f) {
  const { w, h, bass, t, gesture, mid, attack } = f;
  plate(c, f, 0.474);
  c.save();
  c.lineCap = "round";
  for (let j = 0; j < 2; j++) {
    c.setLineDash([7, 5]);
    c.lineDashOffset = -t * 45;
    c.beginPath();
    for (let i = 0; i <= 170; i++) {
      const a = (i * TAU) / 170;
      const r = 1 + 0.042 * sin(a * 9 + t * 2) + 0.069 * bass + 0.086 * gesture;
      c.lineTo(w * (0.49 + cos(a) * (0.373 + 0.011 * j) * r), h * (0.461 + sin(a) * 0.304 * r));
    }
    paint(c, null, j ? "#ffedb7" : "#c6503a", j ? 4 : 7);
  }
  c.restore();
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    star(
      c,
      w * (0.49 + 0.416 * cos(a)),
      h * (0.46 + 0.328 * sin(a)),
      8 + mid * 10 + attack * 22,
      4,
      0.23,
      "#ffedac",
    );
  }
  const band = h * 0.692;
  c.save();
  c.translate(w * 0.478, band);
  polygon(
    c,
    [
      [-0.452 * w, -0.063 * h],
      [0, -0.109 * h],
      [w * 0.452, -0.063 * h],
      [w * 0.44, h * 0.087],
      [0, 0.139 * h],
      [-w * 0.44, h * 0.087],
    ],
    "#371b1a",
    "#eec483",
    5,
  );
  c.setLineDash([6, 4]);
  segment(c, -w * 0.371, h * 0.051, w * 0.371, h * 0.051, "#dda96b", 3);
  c.restore();
  waveTitle(
    c,
    f,
    w * 0.477,
    band,
    w * 0.775,
    h * 0.143,
    "#ffe3b4",
    (u) => -sin(Math.PI * u) * (0.018 * h + mid * 8),
  );
  credits(c, f, w * 0.478, h * 0.773, w * 0.65, "#ffd197", 28);
}
