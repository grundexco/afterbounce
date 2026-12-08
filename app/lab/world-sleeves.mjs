import { TAU, disc, segment, glow, rect, noise, gradient } from "./look-tools.mjs";
import { oval, star, polygon, paint, title, credits, waveTitle, sky } from "./world-tools.mjs";
import { plate, shade } from "./world-paintings.mjs";
const { sin, cos } = Math;

export function infrared(c, f) {
  const { w, h, t, bass, treble, mid, gesture, attack } = f;
  const zoom = 1 + attack * 0.026;
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(zoom, zoom);
  c.translate(-w / 2, -h / 2);
  plate(c, f, 0.446);
  c.restore();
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
  // The city rim is a spectrogram. Keep the center clear for the lettering.
  for (let i = 0; i < 120; i++) {
    const angle = (TAU * i) / 120 + t * 0.095;
    const energy = f.bandAt(Math.abs(1 - i / 60));
    const r = size * (0.355 + gesture * 0.059 + f.waveAt(i / 120) * 0.025);
    const outer = r + size * (0.008 + energy * 0.145 + attack * 0.049);
    segment(
      c,
      x + cos(angle) * r,
      y + sin(angle) * r,
      x + cos(angle) * outer,
      y + sin(angle) * outer,
      i % 3 ? "#f692bbad" : "#ffd9bd",
      i % 3 ? 2.4 : 4,
    );
    if (i % 8 === 0)
      glow(
        c,
        x + cos(angle) * outer,
        y + sin(angle) * outer,
        19 + energy * 37,
        18 + energy * 33,
        "#ff5437",
        energy * 0.74,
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
  credits(c, f, 0, 0, w * 0.614, "#feb7cc", 30, true);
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
  const { w, h, t, bass, mid, treble, attack, gesture } = f;
  const size = Math.min(w, h * 0.77);
  const x = w * 0.5;
  const y = h * 0.483;
  sky(c, f, ["#131932", "#24274c", "#351d45", "#131329"]);
  const colors = ["#fb6988", "#f5ba78", "#bfecaa", "#7fe5ef", "#a9a8f7"];
  c.save();
  c.globalCompositeOperation = "screen";
  // A pair of prismatic fans. Each facet refracts its own frequency range.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 48; i++) {
      const u = i / 47,
        energy = f.bandAt(u);
      const a = (u - 0.5) * (1.12 + gesture * 0.78) + sin(t * 0.67 + side) * 0.14;
      const span = size * (0.23 + energy * 0.23 + attack * 0.14 + 0.06 * sin(i * 0.56 + t * 1.67));
      const dx = side * span * cos(a),
        dy = span * sin(a);
      const tint = colors[Math.floor(5 * u) % 5];
      const px = x + dx,
        py = y + dy;
      polygon(
        c,
        [
          [x, y],
          [px, py],
          [px - dy * 0.065 * side, py + dx * 0.065 * side],
        ],
        tint + "29",
      );
      const end = 1.02 + energy * 0.29;
      segment(c, px, py, x + dx * end, y + dy * end, tint, 1.2 + treble * 2.9);
      if (i % 8 === 0) glow(c, px, py, 42 + 63 * energy, 36 + 75 * energy, tint, 0.18 + energy * 0.38);
    }
  }
  for (let band = 0; band < 5; band++) {
    const skew = (band - 2) * size * (0.018 + gesture * 0.034);
    const orbit = size * (0.07 + band * 0.047 + bass * 0.047);
    for (const side of [-1, 1]) {
      const angle = side * (0.14 + (band + 1) * 0.052) + sin(t * 0.7 + band) * 0.09;
      oval(
        c,
        x + side * size * 0.095,
        y + skew,
        orbit * 1.18,
        orbit * 0.57,
        angle,
        null,
        colors[band] + "9d",
        2 + mid * 4,
      );
      const ray = size * (0.28 + band * 0.024);
      segment(
        c,
        x + side * orbit,
        y + skew,
        x + side * ray * 1.51,
        y + 1.9 * skew + f.waveAt((band + 1) / 6) * 24,
        colors[band] + "67",
        1.4 + attack * 6,
      );
    }
  }
  glow(
    c,
    x,
    y,
    size * (0.2 + attack * 0.18),
    size * (0.15 + treble * 0.24),
    "#e2b8fd",
    0.34 + attack * 0.34,
  );
  c.restore();
  c.save();
  c.translate(x, y);
  c.rotate(0.42 + sin(t * 0.45) * 0.24);
  const r = size * (0.094 + bass * 0.036);
  polygon(
    c,
    [
      [-r, -r],
      [r * 0.52, -r],
      [r, -r * 0.52],
      [r, r],
      [-r * 0.52, r],
      [-r, r * 0.52],
    ],
    "#7e96bba3",
    "#fbdeff",
    3,
  );
  segment(c, -r, -r * 0.21, r, -r * 0.21, "#ffe2fd", 3 + treble * 6);
  polygon(
    c,
    [
      [-r, -r],
      [0, 0],
      [-r, r * 0.52],
    ],
    "#59deffac",
  );
  polygon(
    c,
    [
      [r, r],
      [0, 0],
      [r, -r * 0.52],
    ],
    "#ffa092a6",
  );
  polygon(
    c,
    [
      [-r, -r],
      [r * 0.52, -r],
      [0, 0],
    ],
    "#fff4edd9",
  );
  star(c, 0, 0, r * (0.45 + attack * 0.92), 4, 0.11, "#fffddd", t * 0.4);
  c.restore();
  title(c, f, x, h * 0.169, w * 0.84, h * 0.125, "#ffd7ea");
  credits(c, f, x, h * 0.763, w * 0.69, "#b5caf6", 29, true);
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
  const { w, h, t, bass, treble, mid, gesture, attack } = f;
  const size = Math.min(w, h);
  const x = w * 0.5;
  const y = h * 0.47;
  sky(c, f, ["#24164d", "#56368f", "#ed7da3", "#ffd6a0", "#5844a5"]);
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 12; i++) {
      const u = ((i + t * (0.24 + layer * 0.68)) % 12) / 12;
      const radius = size * (0.053 + noise(i + layer * 22) * 0.071);
      const py = h * (0.25 + layer * 0.274) + sin(u * TAU * 2 + t * 2) * (11 + bass * 22);
      const px = w * (-0.13 + 1.26 * u);
      const fill = ["#945ca9bd", "#ffadc7da", "#f9e0abd4"][layer];
      for (let j = -2; j <= 2; j++) {
        const lift = radius * (0.46 - 0.07 * j * j + f.bandAt((i + layer) / 14) * 0.4);
        oval(c, px + radius * j * 0.54, py - radius * 0.11 * j, radius * 0.54, lift, -0.13, fill);
      }
    }
  }
  for (let i = 0; i < 32; i++) {
    const u = (noise(i) + t * (0.071 + noise(i + 72) * 0.13)) % 1;
    const px = w * u;
    const py = h * (0.071 + 0.81 * noise(i + 88));
    const radius = 3 + noise(i + 6) * (9 + treble * 15);
    if (i % 4 === 0)
      segment(
        c,
        px,
        py,
        px - (29 + attack * 104) * (gesture * 1.8 + 0.1),
        py + 0.7 * (16 + attack * 82) * (gesture * 1.8 + 0.1),
        "#fcf1c7aa",
        2,
      );
    star(c, px, py, radius, 4, 0.25, "#fff0b2", t * 0.26 + i);
  }
  const radius = Math.min(size * 0.369, h * 0.304);
  for (let band = 0; band < 3; band++) {
    const span = radius * (1.17 + band * 0.04 + mid * 0.09);
    oval(
      c,
      x,
      y,
      span,
      span * (0.39 + gesture * 0.17),
      -0.23 - band * 0.17 + sin(t + band) * 0.064,
      null,
      "#d9b8ffb1",
      1.8 + attack * 2,
    );
  }
  disc(
    c,
    x,
    y,
    radius,
    gradient(c, x - radius, y - radius, x + radius, y + radius, [
      [0, "#6a40ae"],
      [0.6, "#492182"],
      [1, "#26124f"],
    ]),
    "#ffddf7",
    4,
  );
  for (let i = 0; i < 64; i++) {
    const a = (TAU * i) / 64 + t * 0.15,
      energy = f.bandAt(Math.abs(i / 32 - 1));
    const span = radius * (1.054 + energy * 0.23);
    disc(c, x + cos(a) * span, y + sin(a) * span, 2 + energy * 5, i % 2 ? "#fff3b3" : "#f9adff");
  }
  for (let i = 0; i < 3; i++) {
    const a = t * 0.97 + (i * TAU) / 3;
    const sx = x + cos(a) * radius * 1.12,
      sy = y + sin(a) * radius * 1.12;
    star(c, sx, sy, 17 + treble * 27, 5, 0.47, "#ffec9d", a, "#f48580", 4);
  }
  title(c, f, x, y - radius * 0.12, radius * 1.58, radius * 0.79, "#fff2cf", "#d969aa", 4);
  credits(c, f, x, y + radius * 0.407, radius * 1.41, "#ffddf5", 29, true);
}

export function carnival(c, f) {
  const { w, h, t, bass, treble, gesture, mid, attack } = f;
  c.save();
  const bump = 1 + attack * 0.024;
  c.translate(w / 2, h * 0.49);
  c.scale(bump, bump);
  c.rotate(sin(t * 1.65) * attack * 0.016);
  c.translate(-w / 2, -h * 0.49);
  const { X, Y, scale } = plate(c, f, 0.387);
  const cx = X(289),
    cy = Y(291);
  c.save();
  c.globalCompositeOperation = "screen";
  for (let i = 0; i < 20; i++) {
    const a = (i * TAU) / 20 + t * (0.36 + gesture * 0.18);
    const px = cx + scale * (166 * cos(a) - 43 + 24 * sin(a)),
      py = cy + scale * (209 * sin(a) + 28 * cos(a));
    const on = 0.5 + 0.5 * cos(4 * a - t * 6.4);
    c.globalAlpha = 0.18 + 0.79 * on;
    segment(c, cx, cy, px, py, "#fc2353", 1.4 + mid * 5);
    const lamp = f.bandAt(i / 19);
    const size = (0.42 + gesture * 0.88) * (24 + 43 * bass + 51 * lamp);
    if (i % 2 === 0) glow(c, px, py, size, size, i % 4 ? "#ffa331" : "#ff1445", 0.4 + lamp * 0.58);
    disc(c, px, py, 3 + 7 * treble, "#fff7d6");
  }
  c.globalAlpha = 1;
  glow(c, cx, cy, 52 + attack * 182, 61 + bass * 106, "#ffe78c", 0.61);
  glow(c, X(331), Y(82), 157 + 98 * bass, 180, "#55fa50", 0.17 + 0.28 * mid);
  if (!f.reducedMotion && attack > 0.33) {
    const seed = Math.floor(t * 3);
    for (const side of [-1, 1]) {
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        const x = cx + side * w * (0.16 + i * 0.043 + noise(seed + i + side * 12) * 0.069);
        c.lineTo(x, cy + h * (-0.34 + i * 0.051));
      }
      paint(c, null, "#eb95fc48", 13 + attack * 12);
      paint(c, null, "#ffe9fd", 1.3 + attack * 3);
    }
  }
  c.restore();
  c.restore();
  shade(c, f, 0.504, 1, "#0f0311f7");
  title(c, f, w * 0.48, h * 0.676, w * 0.797, h * 0.169, "#ffe7b5", "#60172a", 5, -0.036);
  credits(c, f, w * 0.478, h * 0.786, w * 0.71, "#ffe6b8", 30, true);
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
  const { w, h, bass, treble, t, gesture, mid, attack } = f;
  plate(c, f, 0.474);
  for (let i = 0; i < 32; i++) {
    const u = (noise(i + 154) + t * (0.035 + noise(i) * 0.055)) % 1;
    const x = u * w;
    const y = h * (0.09 + noise(i + 41) * 0.8) + sin(t * 2 + i) * 10;
    rect(c, x, y, 2 + treble * 4, 1 + attack * 3, "#fff4c9", 0.21 + treble * 0.43);
  }
  c.save();
  c.lineCap = "round";
  for (let j = 0; j < 2; j++) {
    c.setLineDash([7, 5]);
    c.lineDashOffset = -t * 45;
    c.beginPath();
    for (let i = 0; i <= 170; i++) {
      const a = (i * TAU) / 170;
      const r = 1 + (0.032 + treble * 0.035) * sin(a * 9 + t * 2) + 0.069 * bass + 0.086 * gesture;
      const slip = sin(t * 2.2 + a * 3) * mid * 16 + f.bandAt(Math.abs(i / 85 - 1)) * 26;
      c.lineTo(w * (0.49 + cos(a) * (0.373 + 0.011 * j) * r), h * (0.461 + sin(a) * 0.304 * r) + slip);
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
      7 + f.bandAt(i / 11) * 26 + attack * 12,
      4,
      0.23,
      "#ffedac",
    );
  }
  const band = h * 0.656;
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
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = w * (0.478 + side * (0.302 + 0.013 * i));
      const height = 6 + 22 * f.bandAt(i / 6);
      segment(c, x, band + h * 0.078 - height * 0.5, x, band + h * 0.078 + height * 0.5, "#ffc875", 3);
    }
  }
  credits(c, f, w * 0.478, band + h * 0.082, w * 0.56, "#ffd197", 30, true);
}
