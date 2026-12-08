import {
  TAU,
  disc,
  segment,
  gradient,
  glow,
  rect,
  noise,
  mix,
  label,
  typeset,
  material,
} from "./look-tools.mjs";
import { sky, star, oval, polygon, paint, title, credits, waveTitle } from "./world-tools.mjs";
import { plate, shade } from "./world-paintings.mjs";
const { sin, cos } = Math;

export function meadow(c, f) {
  const { w, h, t, bass, treble, mid, gesture, attack } = f;
  const shift = 0.021 * sin(t * 0.38) + mid * 0.008;
  plate(c, f, 0.41, [-w * (0.035 + shift), -h * 0.031, 1.07 * w, 1.062 * h]);
  for (let layer = 0; layer < 6; layer++) {
    const x = w * (0.19 + layer * 0.126 + sin(t * 0.29 + layer) * 0.041);
    const shade = 0.07 + treble * 0.12 + sin(t * 0.25 + layer) * 0.034;
    oval(
      c,
      x,
      h * 0.37,
      w * 0.028,
      h * 0.59,
      0.47 + attack * 0.035,
      "#fff0ca" +
        Math.round(shade * 255)
          .toString(16)
          .padStart(2, "0"),
    );
  }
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
    const ripple = sin(t * 1.7 - (x / w) * 14);
    const lean = w * (0.061 * ripple + ripple * bass * 0.047 + 0.03 * mid + 0.007 * treble);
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
  // Foreground butterflies have independently folding wings against the drifting field.
  for (let i = 0; i < 5; i++) {
    const u = (i * 0.21 + t * (0.027 + 0.004 * i)) % 1;
    const x = w * (1.1 * u - 0.05),
      y = h * (0.444 + noise(i + 11) * 0.29 + sin(t * 1.63 + i * 7) * 0.049);
    const power = f.bandAt(i / 5);
    const wing = (12 + power * 13) * (0.46 + 0.42 * sin(t * 13 + i));
    c.save();
    c.translate(x, y);
    c.rotate(-0.45 + 0.31 * sin(t * 1.74 + i));
    for (const side of [-1, 1]) {
      oval(c, side * wing, -7, wing, 13, 0.55 * side, i % 2 ? "#ffcd75" : "#fff8cf", "#783b22", 1.6);
      oval(
        c,
        side * 0.77 * wing,
        6,
        wing * 0.74,
        8,
        -0.5 * side,
        i % 2 ? "#ff9056" : "#ffdc92",
        "#924829",
        1.3,
      );
      disc(c, side * wing * 1.36, -10, 1.8 + power * 2, "#80361e");
    }
    // Antennae and a sunlit vein open with each wing.
    for (const side of [-1, 1]) {
      segment(c, 0, -6, side * wing * 1.42, -13, "#fff5c4", 1.4 + treble);
      segment(c, 0, -9, side * 5, -17, "#583e24", 1.4);
      disc(c, side * 5, -17, 1.4, "#583e24");
    }
    segment(c, 0, -10, 0, 9, "#453a20", 2.4);
    c.restore();
  }
  shade(c, f, 0.4, 0, "#fff4dcdb");
  title(c, f, w * 0.435, h * 0.176, w * 0.726, h * 0.186, "#142e1a", "#fff6cd", 2, -0.065);
  rect(c, w * 0.077, h * 0.272, w * 0.693, h * 0.063, "#fffbe0e0");
  credits(c, f, w * 0.424, h * 0.303, w * 0.64, "#24432c", 39, true);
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
    const x = X(182 + noise(i) * 46) + Math.round(f.waveAt((i % 20) / 19) * 3) * 3;
    const y = Y(293 + ((i * 73 + t * (170 + (i % 3) * 34)) % 236));
    rect(c, x, y, 4, 7 + f.bandAt((i % 20) / 19) * 31, i % 3 ? "#c5ffffa0" : "#85f1ffca");
  }
  for (let j = 0; j < Math.ceil(w / 32); j++) {
    rect(c, j * 32, ground, 32, 68, "#293342");
    rect(c, j * 32, ground, 30, 47, "#635c5c");
    rect(c, j * 32, ground, 32, 12, "#9dec51");
    rect(c, j * 32, ground + 10, 24, 11, "#30853f");
    rect(c, j * 32 + 7, ground + 24, 16, 9, "#938a7b");
  }
  const px = Math.round((w * 0.335 + w * 0.112 * sin(t * 1.49)) / tile) * tile;
  const hit = f.landing;
  const jump = Math.round((6 + gesture * 14) * f.jumpHeight);
  const py = ground - traveler.length * tile - tile * jump;
  oval(c, px + tile * 5, ground + 2, tile * (5 - Math.min(2.5, jump * 0.18)), 5, 0, "#151f28bb");
  for (let i = 0; i < 14; i++) {
    const u = (noise(i + 9) + t * 1.15) % 1;
    const direction = i % 2 ? -1 : 1;
    const x = px + tile * 5 + direction * u * (48 + hit * 139);
    const y = ground - sin(u * Math.PI) * (14 + hit * 68);
    rect(
      c,
      Math.round(x / 5) * 5,
      Math.round(y / 5) * 5,
      5,
      5,
      "#e2fb97",
      (1 - u) * (0.27 + hit * 0.66),
    );
  }
  // A firefly companion follows the jump with its wings on the snare.
  const fairyX = px - tile * 4;
  const fairyY = py + tile * (2 + Math.round(sin(t * 4)));
  const flap = tile * (1 + Math.round(f.snare * 2));
  glow(c, fairyX, fairyY, 42 + treble * 28, 42 + treble * 28, "#85ffff", 0.64);
  for (const side of [-1, 1]) {
    rect(c, fairyX + side * tile * 1.5 - tile / 2, fairyY - flap, tile, flap, "#baffff");
  }
  rect(c, fairyX - tile, fairyY - tile, 2 * tile, 2 * tile, "#344873");
  rect(c, fairyX - tile / 2, fairyY - tile / 2, tile, tile, "#fffa90");
  for (const [row, str] of traveler.entries())
    for (let j = 0; j < str.length; j++) {
      if (str[j] === ".") continue;
      const x =
        px +
        j * tile +
        (row >= 10 && jump === 0 ? (j < 5 ? -1 : 1) * tile * Math.round(sin(t * 13)) : 0);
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
    const energy = f.bandAt(i / 4);
    const x = w * (0.598 + i * 0.081),
      y = ground - 106 + Math.round(sin(i + t * 4) * 2 - energy * 7) * 4;
    glow(c, x, y, 35 + attack * 30, 35 + attack * 30, "#ffe437", energy * 0.84);
    star(c, x, y, 11 + energy * 17, 4, 0.38, "#ffef55", 0, "#963715", 4);
  }
  rect(c, w * 0.078, h * 0.1, w * 0.795, h * 0.232, "#071f3ada");
  c.lineWidth = 5;
  c.strokeStyle = "#fffddd";
  c.strokeRect(w * 0.078, h * 0.1, w * 0.795, h * 0.232);
  title(c, f, w * 0.475, h * 0.188, w * 0.737, h * 0.135, "#ffffda", "#183a77", 5);
  credits(c, f, w * 0.475, h * 0.283, w * 0.72, "#b5ff64", 25, true);
}

export function channel(c, f) {
  const { w, h, t, attack, bass, mid, treble, gesture } = f;
  const inks = ["#e9e6d4", "#ffe72b", "#1ec3dc", "#44bb68", "#c7339d", "#dd3736", "#334caf"];
  rect(c, 0, 0, w, h, "#090a11");
  c.save();
  c.beginPath();
  c.roundRect(w * 0.032, h * 0.04, w * 0.936, h * 0.92, 67);
  c.clip();
  const roll = (t * 0.081 + 0.1) % 1;
  const interference = f.snare ** 1.45;
  const tick = Math.floor(t * 11);
  const tearCount = 4;
  const tears = Array.from({ length: tearCount }, (_, i) => ({
    row: noise(tick * 37 + i) * 0.86 + 0.07,
    push: (noise(tick + i * 341) - 0.5) * w * 0.25 * interference,
  }));
  for (let i = 0; i < 87; i++) {
    const v = i / 86,
      dist = Math.abs(v - roll);
    const dx =
      (v - 0.5) ** 2 * 56 +
      sin(v * 28 + t * 0.61) * (1.4 + mid * 1.6) +
      tears.reduce((shift, tear) => shift + (Math.abs(v - tear.row) < 0.024 ? tear.push : 0), 0) +
      Math.exp(-dist * 46) * gesture * (12 + 103 * interference);
    const y = (i * h) / 86;
    for (let j = -1; j < 8; j++) rect(c, (w * j) / 7 + dx, y, w / 7 + 1, h / 86 + 1, inks[(j + 7) % 7]);
  }
  for (let j = 0; j < 9; j++) {
    const energy = f.bandAt(j / 8);
    rect(
      c,
      (w * j) / 9,
      h * (0.717 - 0.062 * energy),
      w / 9 + 1,
      h * 0.32,
      mix("#04070e", "#ecebd6", j / 8),
    );
    rect(
      c,
      (w * j) / 9,
      h * (0.748 + 0.124 * energy),
      w / 9 + 1,
      3 + attack * 8,
      inks[(j + 2) % 7],
      0.32 + energy * 0.57,
    );
  }
  rect(c, 0, h * 0.326, w, h * 0.327, "#090913");
  c.save();
  c.translate((noise(tick) - 0.5) * 25 * interference, sin(t * 1.11) * bass * 4);
  for (const [offset, color] of [
    [-3 - interference * 30, "#4bfffa"],
    [4 + interference * 37, "#f01768"],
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
      (u) =>
        8 * cos(u * TAU) +
        gesture * sin(t * 0.78 + u * 10) * mid * 6 +
        (u > 0.4 && u < 0.61 ? interference * 16 : 0),
    );
  }
  credits(c, f, w * 0.474, h * 0.594, w * 0.722, "#dbfef4", 40, true);
  c.restore();
  for (let j = 0; j < 38; j++) {
    const phase = noise(j + tick);
    rect(
      c,
      w * noise(j),
      roll * h + (phase - 0.5) * 88,
      24 + phase * w * 0.33,
      1 + phase * 5,
      "#fcfff7",
      0.08 + 0.32 * treble + 0.42 * interference,
    );
  }
  for (let y = 0; y < h; y += 6) rect(c, 0, y, w, 2, "#030919", 0.44);
  glow(c, w * 0.25, h * 0.086, w * 0.387, h * 0.105, "#ffffff", 0.17 + treble * 0.13);
  for (const tear of tears) {
    rect(
      c,
      Math.min(0, tear.push),
      tear.row * h,
      w + Math.abs(tear.push),
      2 + 12 * interference,
      "#fff4d5",
      interference * 0.7,
    );
  }
  c.restore();
}

const alphabet = "0123456789ABCDEF:./*+=_-";
export function terminal(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  rect(c, 0, 0, w, h, "#010e0a");
  glow(c, w * 0.463, h * 0.59, w * 0.771, h * 0.57, "#096936", 0.21 + 0.42 * bass);
  const green = "#79ffa4";
  // Rows of machine output move at different speeds. Keep musical metadata in its own line.
  c.font = typeset(c, alphabet, w, 20, f.font, 1).font;
  c.textAlign = "left";
  for (let i = 0; i < 38; i++) {
    if (!f.lettering) break;
    const y = (i * 29 + t * (21 + (i % 3) * 5)) % h;
    let text = "";
    for (let j = 0; j < 62; j++)
      text += alphabet[Math.floor(noise(i * 102 + j + Math.floor(t * 5)) * alphabet.length)];
    const activity = f.bandAt(i / 37);
    c.fillStyle = mix("#08381e", green, activity * (i % 5 ? 0.32 : 0.68));
    c.fillText(text, w * 0.04, y, w * 0.916);
  }
  rect(c, 0, h * 0.096, w, h * 0.246, "#001209", 0.93);
  label(c, f.lettering, w * 0.081, h * 0.187, w * 0.761, h * 0.15, green, f.font, "left", 2);
  credits(c, f, w * 0.465, h * 0.286, w * 0.768, "#b7ffda", 39, true);
  // The bright trace is the current waveform. The mesh below gives it depth.
  c.beginPath();
  for (let i = 0; i <= 128; i++) {
    const u = i / 128;
    c.lineTo(w * (0.085 + u * 0.815), h * (0.361 - 0.019 * Math.tanh(f.waveAt(u) * 2.9)));
  }
  paint(c, null, "#2af47640", 7 + 5 * attack);
  paint(c, null, "#aaffbb", 1.5 + treble * 2);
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
      const ceiling = 0.123 + u * 0.24;
      c.lineTo(x, h * (0.566 + 0.323 * u - ceiling * Math.tanh(high / ceiling)));
    }
    paint(c, null, mix("#095b31", green, u), 1.4 + attack * 3);
  }
  for (const [channel, level] of [bass, mid, treble, attack].entries()) {
    const x = w * (0.085 + channel * 0.214);
    const energy = Math.round(level * 12);
    for (let bar = 0; bar < 12; bar++) {
      rect(c, x + w * bar * 0.014, h * 0.39, w * 0.009, 6, bar < energy ? green : "#1b472f");
    }
    rect(
      c,
      x + ((t * (0.1 + channel * 0.03)) % 1) * w * 0.175,
      h * 0.411,
      7,
      5,
      "#d7ffad",
      0.45 + attack * 0.55,
    );
  }
  for (let col = 0; col < 24; col++) {
    const level = f.bandAt(col / 23);
    for (let i = 0; i < 8; i++)
      rect(
        c,
        w * (0.065 + col * 0.036),
        h * 0.965 - i * 8,
        w * 0.026,
        5,
        i < level * 8 ? (i > 5 ? "#f4ff9b" : green) : "#123829",
      );
  }
  const cursor = Math.floor(t * 2) % 2;
  if (cursor) rect(c, w * 0.885, h * 0.276, 9, 15, green, 0.45 + treble * 0.55);
  for (let j = 0; j < h; j += 5) rect(c, 0, j, w, 1, "#001609", 0.48);
}

export function plaza(c, f) {
  const { w, h, t, bass, mid, gesture, attack } = f;
  const end = h * 0.54,
    x = w / 2;
  const depth = 0.5 + gesture;
  // Three planes. Far ridges move slowly, reflected light moves across the
  // lagoon, and the terrace advances towards the viewer in perspective.
  sky(c, f, ["#181448", "#743eac", "#ffa4b4", "#ffb688", "#301562"]);
  glow(c, x, end, w * 0.65, h * 0.43, "#ffd1ac", 0.87);
  for (let i = 0; i < 104; i++) {
    const px = w * ((noise(i + 200) + t * 0.0028 * depth) % 1);
    const py = h * (0.035 + noise(i + 388) * 0.45);
    const shine = Math.max(0, cos(t * 2.5 + i * 4.1)) ** 6;
    const span = 1.8 + shine * (10 + f.bandAt(i / 104) * 18 + f.snare * 12);
    star(c, px, py, span, 4, 0.15, i % 3 ? "#fffdd6" : "#9cf8ff", 0.11);
  }
  for (let j = 0; j < 3; j++) {
    c.beginPath();
    c.moveTo(0, end + 2);
    for (let i = 0; i <= 100; i++) {
      const u = i / 100;
      const q = u * 9.6 + j * 8.3 + t * depth * (0.035 + j * 0.032);
      const ridge = 0.13 - 0.037 * j + 0.041 * sin(q) + 0.024 * sin(3 * q) + 0.009 * cos(q * 9);
      c.lineTo(w * u, end - h * (0.008 + ridge * (0.2 + 1.62 * Math.abs(u - 0.5))));
    }
    c.lineTo(w, end + 2);
    paint(c, ["#a067b1", "#674899", "#352472"][j], "#ffbedd", 1.8);
  }
  const shore = h * (0.666 + gesture * 0.051);
  rect(
    c,
    0,
    end,
    w,
    shore - end,
    gradient(c, 0, end, 0, shore, [
      [0, "#ffb0ae"],
      [0.43, "#b454be"],
      [1, "#432988"],
    ]),
  );
  for (let i = 0; i < 88; i++) {
    const v = noise(307 + i);
    const y = end + v * (shore - end);
    const light = f.bandAt(v);
    const dx = w * (0.36 + v * 0.56) * sin(i * 4.19 + t * depth * (0.36 + v));
    const length = w * (0.007 + 0.05 * noise(i) + 0.057 * light);
    segment(
      c,
      x + dx - length,
      y,
      x + dx + length,
      y,
      Math.abs(dx) < w * 0.14 ? "#ffe7c8ad" : "#bceeff72",
      1.2 + 2.8 * light,
    );
    if (i % 7 === 0) star(c, x + dx, y, 3 + 13 * light + 9 * attack, 4, 0.14, "#fffbe5");
  }
  rect(
    c,
    0,
    shore,
    w,
    h - shore,
    gradient(c, 0, shore, 0, h, [
      [0, "#291350"],
      [0.38, "#442577"],
      [1, "#170c3e"],
    ]),
  );
  segment(c, 0, shore, w, shore, "#fed7ff", 3);
  for (let i = -12; i <= 12; i++) {
    const d = w * i * 0.165;
    segment(c, x + d * 0.19, shore, x + d, h, "#ec9affb8", 2);
  }
  for (let i = 0; i < 11; i++) {
    const p = ((i + t * 1.78 * depth) % 11) / 11;
    const row = shore + (h - shore) * p ** 2;
    segment(c, 0, row, w, row, "#e695f1a1", 1.45 + p * 1.8);
    const px = x + w * ((i % 7) - 3) * 0.165 * (0.19 + 0.81 * p ** 2);
    star(c, px, row, (6 + mid * 20) * p, 4, 0.13, "#fffacf");
  }
  const r = Math.min(w, h * 0.82) * (0.154 + bass * 0.043),
    y = h * 0.426;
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
  // Perspective-mapped mirrored tiles rotate around the ball in the plaza.
  c.save();
  c.translate(x, y);
  c.rotate(-0.26);
  c.clip();
  for (let row = 0; row < 15; row++) {
    const v = ((row + 0.5) / 15) * 2 - 1,
      radius = r * Math.sqrt(1 - v * v);
    for (let col = 0; col < 30; col++) {
      const a = (TAU * col) / 30 + t * 0.62;
      if (cos(a) <= 0) continue;
      const energy = f.bandAt(((row + col) % 24) / 23);
      const light = Math.max(0, cos(a * 4 + v * 3 + t * 0.64)) ** 5;
      const width = Math.max(1, (radius * cos(a) * TAU) / 30 - 1.6);
      const color = mix(
        row < 7 ? "#8858c5" : "#301b7a",
        row % 4 === 1 ? "#ffacf0" : "#62f4ff",
        0.22 + 0.52 * energy,
      );
      rect(
        c,
        sin(a) * radius - width * 0.5,
        v * r - r / 15,
        width,
        (2 * r) / 15 - 1.4,
        mix(color, "#fffdff", light * 0.86),
        0.83,
      );
    }
  }
  c.restore();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.5 + t * 0.25;
    star(
      c,
      x + r * cos(a) * 0.93,
      y + r * sin(a) * 0.93,
      6 + f.bandAt(i / 6) * 33,
      4,
      0.14,
      "#fff9dd",
      0.18,
    );
  }
  // Tiny mirror flashes stay attached to the rotating sphere.
  for (let i = 0; i < 14; i++) {
    const a = t * 0.62 + i * 2.21;
    if (cos(a) < 0) continue;
    const v = noise(i + 103) * 1.7 - 0.85;
    const px = x + r * sin(a) * Math.sqrt(1 - v * v);
    const py = y + r * v;
    const size = (0.5 + 0.5 * sin(t * 4 + i)) ** 4 * (12 + f.snare * 46 + f.bandAt(i / 14) * 21);
    star(c, px, py, size, 4, 0.14, "#fffde5", 0.18);
  }
  title(c, f, x, h * 0.177, w * 0.759, h * 0.149, "#fffafc", "#7024bb", 6);
  glow(c, x, h * 0.764, w * 0.52, h * 0.089, "#200c45", 0.98);
  credits(c, f, x, h * 0.764, w * 0.69, "#bafff9", 30, true);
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

export function musicPlayer(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  sky(c, f, ["#5059d0", "#abbff5", "#dfeafa", "#98c7f9", "#6975c8"]);
  const size = Math.min(w, h);
  const deviceH = Math.min(h * 0.52, size * 0.91);
  const deviceW = deviceH * 0.638;
  const x = (w - deviceW) / 2;
  const y = h * 0.367 - deviceH / 2 + sin(t * 1.4) * 3;
  // A loose pair of wired earbuds frames the device like a portable-player ad.
  const rim = 8 + 28 * attack + gesture * 98;
  for (const side of [-1, 1]) {
    const ex = w * (0.5 + side * (0.384 + 0.026 * sin(t * 1.6 + side)));
    const ey = h * (side === 1 ? 0.35 : 0.228) + (11 + mid * 24) * sin(t * 1.71 + side);
    const offset = side * w * 0.55;
    c.beginPath();
    c.moveTo(x + deviceW * 0.76, y + 17);
    c.bezierCurveTo(
      w * 0.76,
      -h * 0.048,
      w * 0.5 + offset,
      h * 0.031,
      w * 0.5 + offset * 0.81,
      h * 0.51,
    );
    c.bezierCurveTo(w * 0.5 + offset * 0.73, h * 0.811, w * 0.5 + offset * 0.37, h * 0.47, ex, ey);
    paint(c, null, "#3a459e91", 12);
    paint(c, null, "#eefbff", 8);
    paint(c, null, "#fcf4ff", 3.6);
    c.save();
    c.translate(ex, ey);
    c.rotate(side * 0.43 + sin(t * 1.32) * 0.11);
    const s = Math.min(size * 0.05, deviceW * 0.14);
    const shell = gradient(c, -s, 0, s, 0, [
      [0, "#686f9e"],
      [0.31, "#dce8fc"],
      [0.54, "#ffffff"],
      [1, "#a2b4df"],
    ]);
    rect(c, -s * 0.25, -s * 0.27, s * 0.5, s * 1.77, shell);
    oval(c, 0, -s * 0.48, s * 0.86, s, 0, shell, "#6b82b7", 2);
    oval(c, side * s * 0.27, -s * 0.58, s * 0.49, s * 0.72, 0, "#243167", "#fff", 3);
    for (let j = -2; j <= 2; j++)
      segment(
        c,
        side * s * 0.27 - s * 0.28,
        -s * 0.58 + j * s * 0.18,
        side * s * 0.27 + s * 0.28,
        -s * 0.58 + j * s * 0.18,
        "#aebcee",
        1.4,
      );
    c.restore();
  }
  glow(
    c,
    x + deviceW * 0.5,
    y + deviceH * 0.55,
    deviceW * 0.89 + rim,
    deviceH * 0.61,
    "#8ce3fd",
    0.31 + bass * 0.33,
  );
  for (let i = 0; i < 30; i++) {
    const a = (TAU * i) / 30 + t * 0.18,
      level = f.bandAt(i / 29);
    const cx = w * (0.5 + 0.42 * cos(a)),
      cy = h * (0.395 + 0.263 * sin(a));
    const len = 3 + level * 17;
    star(c, cx, cy, len, 4, 0.125, i % 2 ? "#c9f4ff" : "#ffbffa", 0.23);
    if (i % 5 === 0) glow(c, cx, cy, len * 4, len * 4, "#bea5ff", 0.68 * level);
  }
  for (let bar = 0; bar < 42; bar++) {
    const u = bar / 41;
    const height = h * (0.014 + 0.191 * f.bandAt(Math.abs(2 * u - 1)) ** 2);
    rect(
      c,
      w * (0.052 + 0.89 * u),
      h * 0.492 - height / 2,
      w * 0.012,
      height,
      bar % 4 ? "#7e91efaa" : "#ffb2dcac",
      0.54 + treble * 0.46,
    );
  }
  const flash = gesture * (0.18 + treble * 0.23 + attack * 0.55);
  glow(c, x + deviceW * 0.896, y + deviceH * 0.107, w * 0.4, h * 0.218, "#a4f2ff", flash);
  c.save();
  c.translate(x, y);
  c.scale(deviceW / 171, deviceH / 285);
  // Outline, and LCD corner positions, measured against the resized photograph.
  c.beginPath();
  c.moveTo(14, 0);
  c.quadraticCurveTo(26, -2, 38, 2);
  c.lineTo(158, 14);
  c.quadraticCurveTo(170, 17, 170, 32);
  c.lineTo(160, 266);
  c.quadraticCurveTo(158, 284, 147, 284);
  c.lineTo(16, 283);
  c.quadraticCurveTo(-2, 283, 0, 265);
  c.lineTo(10, 20);
  c.quadraticCurveTo(11, 6, 14, 0);
  c.clip();
  if (f.artwork) c.drawImage(f.artwork, 42, 98, 171, 285, 0, 0, 171, 285);
  else {
    rect(c, 0, 0, 171, 285, "#151819");
    disc(c, 86, 201, 49, "#b0b9c5");
    disc(c, 86, 201, 17, "#22252a");
  }
  c.save();
  polygon(
    c,
    [
      [26, 13],
      [155, 30],
      [151, 132],
      [21, 117],
    ],
    "#141e29",
  );
  c.clip();
  c.transform(1, 0.121, -0.037, 1, 26, 13);
  if (!material(c, f.materialImage, 0, 0, 131, 105)) {
    rect(
      c,
      0,
      0,
      131,
      105,
      gradient(c, 0, 0, 131, 105, [
        [0, "#0f2538"],
        [0.5, "#3f6684"],
        [1, "#90678d"],
      ]),
    );
    // A tiny color LCD with a low-resolution spectrum and peak markers.
    for (let i = 0; i < 16; i++) {
      const level = f.bandAt(i / 15);
      const bars = Math.round(2 + level * 12);
      for (let j = 0; j < bars; j++)
        rect(
          c,
          6 + i * 7.54,
          82 - j * 4.6,
          5.65,
          3.7,
          j > 9 ? "#ff9ed1" : j > 6 ? "#fff2ac" : "#9ffff1",
        );
      rect(c, 6 + i * 7.54, 78 - bars * 4.6, 5.65, 1.9, "#ffffff");
    }
    polygon(
      c,
      [
        [7, 6],
        [7, 15],
        [15, 10.5],
      ],
      "#e6fdff",
    );
    rect(c, 108, 7, 15, 7, "#d9fbff");
    rect(c, 109, 8, 13, 5, "#204271");
    rect(c, 110, 9, 10, 3, "#a1ffbd");
  }
  for (let px = 0; px < 131; px += 3) rect(c, px, 0, 0.35, 105, "#141b28", 0.23);
  for (let py = 1; py < 105; py += 2) rect(c, 0, py, 131, 0.32, "#0b121d", 0.22);
  rect(c, 6, 94, 118, 3, "#d6eef970");
  rect(c, 6, 94, 118 * f.progress, 3, "#e6fdff");
  c.restore();
  c.restore();
  title(c, f, w * 0.48, h * 0.703, w * 0.785, h * 0.117, "#192772", "#eeffff", 3);
  credits(c, f, w * 0.48, h * 0.791, w * 0.7, "#192456", 29, true);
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
