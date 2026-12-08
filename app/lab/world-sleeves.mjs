import { TAU, disc, segment, glow, rect, noise, gradient } from "./look-tools.mjs";
import { oval, star, polygon, paint, title, credits, waveTitle, sky } from "./world-tools.mjs";
import { plate, shade } from "./world-paintings.mjs";
const { sin, cos } = Math;

export function infrared(c, f) {
  const { w, h, t, bass, treble, mid, gesture, attack } = f;
  const zoom = 1 + f.kick * 0.026;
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
  // A pair of lens ghosts track the outside of the fisheye.
  const azimuth = t * 0.69 - 0.8;
  for (const side of [-1, 1]) {
    const d = side * size * (0.415 + gesture * 0.055);
    const px = x + cos(azimuth) * d,
      py = y + sin(azimuth) * d;
    glow(c, px, py, 63 + treble * 88, 28 + f.snare * 59, "#ff571a", 0.63);
    star(c, px, py, 13 + f.snare * 52, 4, 0.1, "#ffe1cb", azimuth);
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
  // Colored slivers emerge from the cut edge on the high frequencies.
  for (const [i, tint] of colors.entries()) {
    const reach = r * (1.17 + f.bandAt(0.55 + i * 0.1) * 1.7);
    const edge = -r * 0.21;
    const tip = edge + (i - 2) * reach * (0.065 + gesture * 0.072);
    segment(c, r, edge, reach, tip, tint, 2.6);
    disc(c, reach, tip, 1.8 + treble * 3, tint);
  }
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

// Candy-glass cherries, chrome stems and a necklace of orbiting sugar pearls.
export function candy(c, f) {
  const { w, h, t, bass, treble, mid, gesture, attack } = f;
  sky(c, f, ["#5c56c6", "#89c6fd", "#fbd6df", "#ffb2d2", "#8459c8"]);
  const r = Math.min(w * 0.176, h * 0.122);
  const x = w / 2,
    y = h * 0.536;
  for (let i = 0; i < 51; i++) {
    const v = noise(i + 174);
    const sparkle = Math.max(0, sin(t * 2.1 + i)) ** 5;
    star(
      c,
      ((noise(i) + t * 0.014) % 1) * w,
      h * v,
      2 + sparkle * (9 + treble * 21),
      4,
      0.17,
      "#fff9de",
    );
  }
  // The front and back cloud banks drift at different speeds.
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 16; i++) {
      const u = ((i + t * (0.18 + layer * 0.12)) % 16) / 16;
      const span = Math.min(w * 0.13, h * 0.12) * (0.68 + noise(i + 42) * 0.57);
      const py =
        h *
        (0.65 +
          layer * 0.096 +
          0.083 * sin(u * Math.PI) -
          0.052 * noise(i + 27 * layer) -
          f.bandAt(u) * 0.035);
      const px = w * (u * 1.42 - 0.21);
      const cloud = gradient(c, px, py - span, px, py + span, [
        [0, "#fffeea"],
        [0.36, "#ffdbf6"],
        [0.77, "#ed99dd"],
        [1, "#9471d9"],
      ]);
      oval(c, px, py + span * 0.41, span, span * 0.85, 0.12, cloud);
      oval(c, px, py, span, span * 0.74, -0.18, cloud);
    }
  }
  c.save();
  rect(
    c,
    0,
    h * 0.84,
    w,
    h * 0.16,
    gradient(c, 0, h * 0.84, 0, h, [
      [0, "#e3b2ed00"],
      [1, "#8762bf"],
    ]),
  );
  c.translate(x, y + r * 0.093 * sin(t * 1.6));
  c.rotate(-0.135 + 0.047 * sin(t * 1.2));
  const orbit = (front) => {
    for (let j = 0; j < 56; j++) {
      const a = (TAU * j) / 56 + t * 0.69;
      const foreground = sin(a) > 0;
      if (foreground !== front) continue;
      const d = r * (2.18 + 0.39 * gesture + 0.21 * f.bandAt(j / 56));
      const px = cos(a) * d,
        py = sin(a) * d * 0.296 - 0.21 * px;
      const bead = (j % 7 === 0 ? 0.076 : 0.027) * r * (1 + treble * 0.71);
      disc(c, px, py, bead, "#fffcd2", "#aa68aa", 1.2);
      if (j % 7 === 0) star(c, px, py, bead * (1.91 + attack), 4, 0.19, "#ffffff");
    }
  };
  orbit(false);
  for (const side of [-1, 1]) {
    const px = side * r * (0.91 + 0.105 * mid);
    const py = side * r * 0.064;
    const rad = r * (1 + (side === 1 ? f.snare : bass) * 0.115);
    c.beginPath();
    c.moveTo(px, py - 0.68 * r);
    c.bezierCurveTo(px + r * 0.1, -r * 1.63, r * 0.43, -r * 1.18, r * 0.4, -r * 2.18);
    for (const [ink, weight] of [
      ["#563267", 0.112],
      ["#b8f6ff", 0.076],
      ["#fffbe1", 0.031],
    ])
      paint(c, null, ink, r * weight);
    const candy = c.createRadialGradient(px - rad * 0.32, py - rad * 0.45, 0, px, py, rad);
    for (const [stop, color] of [
      [0, "#ffbaa2"],
      [0.27, "#ff4267"],
      [0.62, "#ed0344"],
      [0.89, "#8e063f"],
      [1, "#ff71a9"],
    ])
      candy.addColorStop(stop, color);
    disc(c, px, py, rad, candy, "#fff7e9", 2.7);
    oval(c, px - rad * 0.39, py - rad * 0.53, rad * 0.28, rad * 0.107, -0.57, "#fffaf4e6");
    star(c, px - rad * 0.6, py - rad * 0.36, rad * (0.13 + 0.29 * treble), 4, 0.16, "#fffced", 0.16);
    c.beginPath();
    c.arc(px, py, rad * 0.82, 0.26, 1.42);
    paint(c, null, "#ffaecc", rad * 0.039);
  }
  oval(
    c,
    r * 0.89,
    -r * 2.07,
    r * 0.56,
    r * 0.198,
    -0.27,
    gradient(c, 0, -r * 2.36, 0, -r * 1.83, [
      [0, "#fdffeb"],
      [0.47, "#9ff7d6"],
      [0.5, "#347486"],
      [1, "#95ebad"],
    ]),
    "#faffde",
    2.4,
  );
  orbit(true);
  c.restore();
  title(c, f, x, h * 0.173, w * 0.8, h * 0.151, "#fff8d8", "#a32765", 6, -0.052);
  credits(c, f, x, h * 0.79, w * 0.72, "#522055", 32, true);
}

export function carnival(c, f) {
  const { w, h, t, bass, treble, gesture, mid, attack } = f;
  c.save();
  const bump = 1 + f.kick * 0.024;
  c.translate(w / 2, h * 0.49);
  c.scale(bump, bump);
  c.rotate(sin(t * 1.65) * f.kick * 0.016);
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
    // Travelling bulb chases along the spokes, accelerating outward on the kick.
    for (let bulb = 0; bulb < 3; bulb++) {
      const u = 0.14 + 0.82 * ((t * 0.58 + (bulb + (i % 3)) / 3 + f.kick * 0.093) % 1);
      disc(
        c,
        cx + (px - cx) * u,
        cy + (py - cy) * u,
        1.6 + lamp * 3.8,
        bulb === 1 ? "#fff5a6" : "#ff754d",
      );
    }
  }
  c.globalAlpha = 1;
  glow(c, cx, cy, 52 + attack * 182, 61 + bass * 106, "#ffe78c", 0.61);
  glow(c, X(331), Y(82), 157 + 98 * bass, 180, "#55fa50", 0.17 + 0.28 * mid);
  if (f.snare > 0.33) {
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
  // A brass keeper on each side of the stitched banner.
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
  for (const side of [-1, 1]) {
    const x = w * 0.416 * side,
      y = h * 0.005;
    disc(c, x, y, 13, "#9b4d25", "#ffd58d", 2.5);
    disc(c, x, y, 8, "#582925", "#efa652", 1.6);
    star(c, x, y, 8 + f.snare * 14, 4, 0.28, "#ffe5a4", t * 0.36);
  }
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
