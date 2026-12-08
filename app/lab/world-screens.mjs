import { TAU, disc, segment, gradient, glow, rect, noise, mix, label, typeset } from "./look-tools.mjs";
import { sky, star, oval, polygon, paint, title, credits, waveTitle } from "./world-tools.mjs";
import { plate, shade } from "./world-paintings.mjs";
const { sin, cos } = Math;

export function meadow(c, f) {
  const { w, h, t, bass, treble, mid, gesture, attack } = f;
  plate(c, f, 0.41);
  glow(c, w * 0.687, h * 0.127, w * (0.322 + bass * 0.446), h * 0.462, "#fffeca", 0.28 + 0.54 * bass);
  for (let i = 0; i < 85; i++) {
    const x = ((noise(i) + t * (0.009 + 0.025 * noise(i + 402))) % 1) * w;
    const y = (noise(i + 45) + 0.053 * sin(t * 1.75 + i)) * h;
    const size = 1.7 + noise(i + 758) * (4 + attack * 11);
    disc(c, x, y, size, "#fff9ca99");
  }
  for (let i = 0; i < 34; i++) {
    const x = noise(i + 80) * w,
      alt = noise(42 + i);
    const y = h * (1 - 0.14 * alt - gesture * 0.18 * noise(27 + i));
    const lean = w * (0.08 * sin(t * 1.6 + i * 0.23) + 0.044 * mid + 0.007 * treble);
    c.beginPath();
    c.moveTo(x, h);
    c.quadraticCurveTo(x, h * 0.91, x + lean, y);
    paint(c, null, "#4d611ea0", 2.8);
    if (i % 3 === 0) {
      const radius = 5 + alt * 9 + 4 * bass;
      for (let j = 0; j < 8; j++) {
        const a = (j * TAU) / 8 + lean * 0.01;
        oval(
          c,
          x + lean + cos(a) * radius,
          y + sin(a) * radius,
          radius * 0.862,
          radius * 0.353,
          a,
          i % 2 ? "#fff7d8" : "#ff6136",
        );
      }
      disc(c, x + lean, y, radius * 0.415, "#f4c438");
    }
  }
  shade(c, f, 0.4, 0, "#fff4dcdb");
  title(c, f, w * 0.435, h * 0.176, w * 0.726, h * 0.186, "#142e1a", "#fff6cd", 2, -0.065);
  rect(c, w * 0.077, h * 0.272, w * 0.693, h * 0.063, "#fffbe0e0");
  credits(c, f, w * 0.424, h * 0.303, w * 0.64, "#24432c", 39);
}

const traveler = [
  "...1111....",
  "..122221...",
  "..12222211.",
  "..1332331..",
  ".133333311.",
  "..1333331..",
  "...14441...",
  "..1414411..",
  ".11444414..",
  "..144441...",
  "..115511...",
  "..11..11...",
];
export function savePoint(c, f) {
  const { w, h, t, bass, gesture, treble, attack } = f;
  const { X, Y } = plate(c, f, 0.507);
  const tile = 8,
    ground = h * 0.768;
  glow(c, X(204), Y(450), w * 0.32, h * 0.345, "#55eeff", 0.08 + bass * 0.57);
  for (let i = 0; i < 30; i++) {
    const phase = (noise(i + 213) + t * 0.91) % 1;
    const x = X(205) + (noise(i + 90) - 0.5) * (55 + phase * 260) * (1 + bass);
    const y = Y(529) - Math.sin(phase * Math.PI) * (26 + attack * 118) * noise(i + 311);
    rect(c, Math.round(x / 6) * 6, Math.round(y / 6) * 6, 6, 6, "#d3fcff", 0.24 + 0.72 * treble);
  }
  for (let i = 0; i < 60; i++) {
    const x = X(182 + noise(i) * 46),
      y = Y(293 + ((i * 73 + t * 290) % 236));
    rect(c, x, y, 4, 7 + treble * 22, "#c5ffffa0");
  }
  for (let j = 0; j < Math.ceil(w / 32); j++) {
    rect(c, j * 32, ground, 32, 68, "#293342");
    rect(c, j * 32, ground, 30, 47, "#635c5c");
    rect(c, j * 32, ground, 32, 12, "#9dec51");
    rect(c, j * 32, ground + 10, 24, 11, "#30853f");
    rect(c, j * 32 + 7, ground + 24, 16, 9, "#938a7b");
  }
  const px = Math.round((w * 0.33 + w * 0.102 * sin(t * 1.83)) / tile) * tile;
  const py = Math.max(
    0.35 * h,
    ground - traveler.length * tile - 3 - tile * Math.round((3 + gesture * 21) * (bass + 0.46 * attack)),
  );
  for (const [row, str] of traveler.entries())
    for (let j = 0; j < str.length; j++) {
      if (str[j] === ".") continue;
      const x = px + j * tile + (row === 11 ? (j < 5 ? -1 : 1) * tile * Math.round(sin(t * 14)) : 0);
      rect(
        c,
        x,
        py + row * tile,
        tile,
        tile,
        ["", "#19244c", "#ff5744", "#ffda94", "#d63529", "#617eec"][str[j]],
      );
    }
  for (let i = 0; i < 4; i++) {
    const x = w * (0.637 + i * 0.081),
      y = ground - 114 + Math.round(sin(i + t * 4) * 3) * 4;
    star(c, x, y, 14 + treble * 14, 4, 0.38, "#ffef55", 0, "#963715", 4);
  }
  rect(c, w * 0.078, h * 0.1, w * 0.795, h * 0.232, "#071f3ada");
  c.lineWidth = 5;
  c.strokeStyle = "#fffddd";
  c.strokeRect(w * 0.078, h * 0.1, w * 0.795, h * 0.232);
  title(c, f, w * 0.475, h * 0.188, w * 0.737, h * 0.135, "#ffffda", "#183a77", 5);
  credits(c, f, w * 0.475, h * 0.283, w * 0.72, "#b5ff64", 25);
}

export function channel(c, f) {
  const { w, h, t, attack, bass, mid, gesture } = f;
  const inks = ["#e9e6d4", "#ffe72b", "#1ec3dc", "#44bb68", "#c7339d", "#dd3736", "#334caf"];
  rect(c, 0, 0, w, h, "#090a11");
  c.save();
  c.beginPath();
  c.roundRect(w * 0.032, h * 0.04, w * 0.936, h * 0.92, 67);
  c.clip();
  const roll = (t * 0.32 + 0.1) % 1;
  for (let i = 0; i < 87; i++) {
    const v = i / 86,
      dist = Math.abs(v - roll);
    const dx =
      (v - 0.5) ** 2 * 56 +
      sin(v * 41 + t * 4) * 4 +
      noise(i + Math.floor(t * 9)) * attack * 44 +
      Math.exp(-dist * 49) * gesture * 144;
    const y = (i * h) / 86;
    for (let j = -1; j < 8; j++) rect(c, (w * j) / 7 + dx, y, w / 7 + 1, h / 86 + 1, inks[(j + 7) % 7]);
  }
  for (let j = 0; j < 9; j++)
    rect(c, (w * j) / 9, h * 0.691, w / 9 + 1, h * 0.285, mix("#04070e", "#ecebd6", j / 8));
  rect(c, 0, h * 0.326, w, h * 0.327, "#090913");
  c.save();
  c.translate(0, Math.sin(t * 5) * bass * 16);
  for (const [offset, color] of [
    [-4 - attack * 24, "#4bfffa"],
    [5 + attack * 32, "#f01768"],
    [0, "#f6ffe3"],
  ]) {
    waveTitle(
      c,
      f,
      w * 0.478 + offset,
      h * 0.449,
      w * 0.764,
      h * 0.224,
      color,
      (u) => 13 * cos(u * TAU) + gesture * sin(t * 4 + u * 11) * mid * 19,
    );
  }
  credits(c, f, w * 0.474, h * 0.594, w * 0.722, "#dbfef4", 40);
  c.restore();
  for (let j = 0; j < 80; j++) {
    const phase = noise(j + Math.floor(t * 21));
    rect(
      c,
      w * noise(j),
      roll * h + (phase - 0.5) * 88,
      24 + phase * w * 0.33,
      1 + phase * 5,
      "#fcfff7",
      0.16 + 0.43 * attack,
    );
  }
  for (let y = 0; y < h; y += 6) rect(c, 0, y, w, 2, "#030919", 0.44);
  glow(c, w * 0.25, h * 0.086, w * 0.387, h * 0.105, "#ffffff", 0.28);
  c.restore();
}

const alphabet = "0123456789ABCDEF:./*+=_-";
export function terminal(c, f) {
  const { w, h, t, bass, treble, gesture, attack } = f;
  rect(c, 0, 0, w, h, "#010e0a");
  glow(c, w * 0.463, h * 0.59, w * 0.771, h * 0.57, "#096936", 0.21 + 0.42 * bass);
  const green = "#79ffa4";
  // Rows of machine output move at different speeds. Keep musical metadata in its own line.
  c.font = typeset(c, alphabet, w, 20, f.font, 1).font;
  c.textAlign = "left";
  for (let i = 0; i < 38; i++) {
    if (!f.lettering) break;
    const y = (i * 29 + t * 48) % h;
    let text = "";
    for (let j = 0; j < 62; j++)
      text += alphabet[Math.floor(noise(i * 102 + j + Math.floor(t * 5)) * alphabet.length)];
    c.fillStyle = i % 5 ? "#0d4929" : "#116634";
    c.fillText(text, w * 0.04, y, w * 0.916);
  }
  rect(c, 0, h * 0.096, w, h * 0.246, "#001209", 0.93);
  label(c, f.lettering, w * 0.081, h * 0.187, w * 0.761, h * 0.15, green, f.font, "left", 2);
  credits(c, f, w * 0.465, h * 0.286, w * 0.768, "#b7ffda", 39);
  const rows = 23;
  for (let j = 0; j < rows; j++) {
    const u = (j + ((t * 4) % 1)) / rows;
    c.beginPath();
    for (let i = 0; i <= 70; i++) {
      const v = i / 70,
        x = w * (0.5 + (v - 0.5) * (0.38 + u * 0.78));
      const a = Math.exp(-28 * (v - 0.5) ** 2);
      const amp = 0.086 + 0.12 * gesture + bass * 0.136;
      const high =
        amp * a * (0.6 + 0.26 * sin(v * 31 + u * 7 + t) + 0.67 * f.waveAt(v) + treble * 0.18 * noise(i));
      c.lineTo(x, h * (0.501 + 0.416 * u - high));
    }
    paint(c, null, mix("#095b31", green, u), 1.4 + attack * 3);
  }
  for (let i = 0; i < 24; i++)
    rect(c, w * 0.892, h * (0.104 + i * 0.009), w * 0.042, 4, i / 24 < bass ? green : "#234735");
  for (let j = 0; j < h; j += 5) rect(c, 0, j, w, 1, "#001609", 0.48);
}

export function plaza(c, f) {
  const { w, h, t, bass, mid, gesture, attack } = f;
  sky(c, f, ["#4723a2", "#fc7adb", "#ffac9b", "#b766cd", "#220c65"]);
  const end = h * 0.56,
    x = w * 0.5;
  glow(c, x, end, w * 0.56, h * 0.42, "#ffe5e6", 0.55);
  rect(c, 0, end, w, h - end, "#572097");
  for (let i = -12; i <= 12; i++) segment(c, x, end, x + w * i * 0.24, h, "#f3a1ee", 2);
  for (let i = 0; i < 21; i++) {
    const phase = ((i + t * 3) % 21) / 21;
    segment(c, 0, end + (h - end) * phase ** 2, w, end + (h - end) * phase ** 2, "#e786ff", 2);
  }
  for (let j = 10; j >= 1; j--) {
    const distance = ((11 - j + t * 0.66) % 10) / 10;
    const q = 0.07 + distance ** 2;
    for (const side of [-1, 1]) {
      const px = x + side * w * (0.097 + q * (0.49 + gesture * 0.302)),
        bw = q * w * 0.181;
      const base = end + q * h * 0.456,
        top = base - q * h * 1.021;
      const marble = gradient(c, px - bw * 0.5, 0, px + bw * 0.5, 0, [
        [0, "#851f99"],
        [0.33, "#faf1ff"],
        [0.65, "#f9c1ef"],
        [1, "#6a3ccc"],
      ]);
      rect(c, px - bw * 0.5, top, bw, base - top, marble);
      for (let k = 0; k < 7; k++)
        rect(c, px + bw * (k / 7 - 0.5), top, bw * 0.046, base - top, "#762894", 0.44);
      for (const py of [top, base])
        for (let k = 0; k < 4; k++) {
          const len = bw * (0.51 + k * 0.062);
          rect(c, px - len, py + (py === top ? 1 : -1) * k * bw * 0.079, 2 * len, bw * 0.077, marble);
        }
    }
  }
  const r = Math.min(w, h) * (0.136 + bass * 0.081),
    y = h * 0.488;
  glow(c, x, y, r * 2.4, r * 2.4, "#52fdff", 0.52);
  disc(
    c,
    x,
    y,
    r,
    gradient(c, 0, y - r, 0, y + r, [
      [0, "#fffcfe"],
      [0.43, "#77defe"],
      [0.53, "#6634c2"],
      [0.87, "#fd76dc"],
      [1, "#ffc7db"],
    ]),
  );
  for (let side of [-1, 1])
    segment(
      c,
      x,
      y + h * 0.19 * mid,
      x + side * w * 0.57,
      y + h * 0.165 * sin(t * 3),
      "#65fff9",
      3 + attack * 14,
    );
  title(c, f, w * 0.475, h * 0.177, w * 0.759, h * 0.149, "#fffafc", "#7024bb", 6);
  rect(c, w * 0.102, h * 0.698, w * 0.756, h * 0.073, "#321265", 0.87);
  credits(c, f, w * 0.48, h * 0.734, w * 0.69, "#8bfff4", 30);
}

function icon(c, k, x, y, s, color) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.lineWidth = 3;
  c.strokeStyle = color;
  c.fillStyle = color;
  if (k === 2) {
    for (const dx of [-16, 14]) {
      oval(c, dx, dx < 0 ? 14 : 9, 10, 7, -0.421, color);
      segment(c, dx + 7, dx < 0 ? 14 : 9, dx + 7, dx < 0 ? -15 : -20, color, 4);
    }
    segment(c, -9, -14, 21, -19, color, 7);
  } else if (k === 1) {
    c.strokeRect(-20, -15, 40, 30);
    disc(c, 8, -6, 4, color);
    polygon(
      c,
      [
        [-17, 11],
        [-5, -5],
        [1, 4],
        [6, 0],
        [16, 11],
      ],
      color,
    );
  } else if (k === 3) {
    c.strokeRect(-21, -14, 42, 28);
    polygon(
      c,
      [
        [-5, 8],
        [-5, -8],
        [9, 0],
      ],
      color,
    );
  } else if (k === 0) {
    disc(c, 0, 0, 13, null, color, 4);
    for (let i = 0; i < 8; i++) {
      c.rotate(TAU / 8);
      rect(c, -3, 13, 6, 6, color);
    }
  } else {
    disc(c, 0, 0, 18, null, color, 3);
    oval(c, 0, 0, 8, 18, 0, null, color, 2);
    segment(c, -18, 0, 18, 0, color, 2);
  }
  c.restore();
}

export function consoleMenu(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  sky(c, f, ["#0b1a35", "#164679", "#317fb2", "#133f74", "#050c20"]);
  glow(
    c,
    w * (0.44 + 0.26 * sin(t * 0.58)),
    h * 0.483,
    w * 0.712,
    h * 0.57,
    "#7ad0fc",
    0.42 + 0.4 * bass,
  );
  for (let j = 0; j < 52; j++) {
    const k = j / 52;
    c.beginPath();
    for (let i = 0; i <= 68; i++) {
      const u = i / 68;
      const y =
        0.49 +
        (0.051 + gesture * 0.079 + bass * 0.049) * sin(5 * u + t * 0.98 + k * 1.7) +
        k * 0.089 +
        0.033 * sin(u * 9 - t + mid);
      c.lineTo(w * u, h * y);
    }
    paint(c, null, j % 5 ? "#c9f3ff26" : "#d1fbff62", j % 5 ? 1 : 2.1);
  }
  for (let j = 0; j < 86; j++) {
    const u = (noise(j) + 0.037 * t) % 1;
    disc(
      c,
      u * w,
      h * (noise(j + 88) + 0.021 * sin(j + t)),
      0.94 + noise(j + 19) * (1.8 + treble * 6),
      "#d4f4ff77",
    );
  }
  c.save();
  c.shadowColor = "#05213f";
  c.shadowBlur = 6;
  for (let i = 0; i < 5; i++) {
    const active = i === 2;
    const x = w * (0.086 + i * 0.176),
      y = h * (w >= h ? 0.277 : 0.322);
    if (active) glow(c, x, y, 108 + 47 * attack, 94 + 68 * bass, "#dffaff", 0.66);
    icon(c, i, x, y, active ? 1.55 + 0.29 * bass : 0.91, active ? "#ffffff" : "#d4e6f3a6");
  }
  label(c, f.lettering, w * 0.439, h * 0.426, w * 0.727, h * 0.108, "#ffffff", f.font, "center", 2);
  credits(c, f, w * 0.463, h * 0.518, w * 0.73, "#ffffff", 27);
  c.restore();
  rect(c, w * 0.102, h * 0.703, w * 0.714, 3, "#e8ffff77");
  disc(c, w * (0.102 + 0.714 * f.progress), h * 0.703, 7 + attack * 6, "#ffffff");
}

export function digicam(c, f) {
  const { w, h, t, mid, bass, gesture, attack } = f;
  const silver = gradient(c, 0, 0, w, 0, [
    [0, "#686e76"],
    [0.072, "#fafbfa"],
    [0.26, "#b1b9c9"],
    [0.764, "#e7ebf5"],
    [1, "#7d7d90"],
  ]);
  rect(c, 0, 0, w, h, silver);
  const x = w * 0.048,
    y = h * 0.105,
    width = w * 0.904,
    height = h * 0.712;
  c.beginPath();
  c.roundRect(x - 12, y - 12, width + 24, height + 24, 19);
  paint(c, "#121316", "#565c66", 7);
  const { X, Y } = plate(c, f, 0.49, [x, y, width, height]);
  c.save();
  c.beginPath();
  c.rect(x, y, width, height);
  c.clip();
  for (const [px, py] of [
    [73, 114],
    [452, 670],
    [75, 532],
    [232, 289],
  ]) {
    const r = 26 + gesture * 35 + attack * 120;
    glow(c, X(px), Y(py), r * 1.9, r * 1.9, "#fff3d9", 0.14 + 0.78 * bass);
    star(c, X(px), Y(py), r, 4, 0.083, "#fffeea", t * 0.41);
  }
  rect(c, x, y, width, height, "#ffeeff", attack * 0.29);
  const size = 48 + mid * 68,
    cx = w * 0.48,
    cy = h * 0.413;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const sx = cx + size * a,
        sy = cy + size * b;
      segment(c, sx, sy, sx - 21 * a, sy, "#fff", 4);
      segment(c, sx, sy, sx, sy - 21 * b, "#fff", 4);
    }
  c.strokeStyle = "#fff";
  c.lineWidth = 3;
  c.strokeRect(x + 23, y + 26, 58, 23);
  for (let i = 0; i < 4; i++) rect(c, x + 27 + 13 * i, y + 30, 10, 15, "#c4ff62");
  for (let i = 0; i < height; i += 4) rect(c, x, y + i, width, 1, "#150925", 0.19);
  rect(c, x, y + 0.707 * height, width, 0.293 * height, "#16071db0");
  title(c, f, w * 0.481, y + height * 0.811, width * 0.881, height * 0.15, "#fffaff", "#241329", 3);
  credits(c, f, w * 0.478, y + height * 0.938, width * 0.851, "#ffcd5a", 23);
  c.restore();
  for (let i = 0; i < 5; i++) disc(c, w * 0.093 + 15 * i, h * 0.91, 4, "#3d4252");
  disc(c, w * 0.802, h * 0.906, 41, "#7c818a", "#f7f8fd", 3);
  disc(c, w * 0.802, h * 0.906, 32, silver, "#2a2d33", 2);
  polygon(
    c,
    [
      [w * 0.802 - 9, h * 0.906 - 14],
      [w * 0.802 + 13, h * 0.906],
      [w * 0.802 - 9, h * 0.906 + 14],
    ],
    "#343440",
  );
}

export function negative(c, f) {
  const { w, h, t, gesture, bass, treble, attack } = f;
  const ink = "#211815",
    paper = "#ffdaa0";
  rect(c, 0, 0, w, h, ink);
  const left = w * 0.086,
    fw = w * 0.822;
  const { X, Y } = plate(c, f, 0.452, [left, h * 0.087, fw, h * 0.745]);
  c.save();
  c.beginPath();
  c.rect(left, h * 0.087, fw, h * 0.745);
  c.clip();
  glow(c, X(334), Y(210), 178 + 120 * bass, 180, "#ffe396", 0.4 + 0.35 * bass);
  const spread = w * (0.16 + gesture * 0.33 + 0.25 * bass);
  glow(c, left + sin(t) * w * 0.067, h * 0.536, spread, h * 0.53, "#ff3a00", 0.48 + 0.47 * attack);
  glow(
    c,
    w * 0.906,
    h * (0.36 + 0.25 * cos(t * 0.65)),
    spread * 0.66,
    h * 0.55,
    "#ffcb63",
    0.33 + treble * 0.54,
  );
  for (let j = 0; j < 54; j++) {
    const u = noise(j + 83);
    rect(
      c,
      X(512 * u) + 9 * sin(t * 3 + j),
      Y(521 + noise(j) * 192),
      7 + treble * 34,
      1.8,
      "#ffe4a3",
      0.58,
    );
  }
  shade(c, f, 0.508, 0.832, "#13100ff8");
  c.restore();
  for (const side of [w * 0.02, w * 0.926]) {
    for (let j = -1; j < 18; j++) {
      const y = ((j + ((t * 0.862) % 1)) * h) / 16;
      c.beginPath();
      c.roundRect(side, y, w * 0.049, h * 0.032, 5);
      paint(c, "#f3d19b");
    }
  }
  title(c, f, w * 0.467, h * 0.675, w * 0.662, h * 0.126, "#fff3dc", "#351a15", 2);
  credits(c, f, w * 0.469, h * 0.779, w * 0.677, paper, 32);
  for (let i = 0; i < 25; i++)
    rect(c, left + i * 9, h * 0.88, i % 3 ? 2 : 5, noise(i) * 21 + 13, "#ce814a");
}
