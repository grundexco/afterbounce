import { TAU, disc, segment, gradient, glow, rect, noise, mix } from "./look-tools.mjs";
import { sky, star, oval, polygon, paint, speckles, title, credits, waveTitle } from "./world-tools.mjs";

const { sin, cos } = Math;

export function velvet(c, f) {
  const { w, h, t, bass, mid, treble, attack, gesture } = f;
  const x = w * 0.48,
    y = h * 0.514,
    s = Math.min(w, h * 0.72);
  const inks = ["#361246", "#ee446c", "#ff8032", "#ffdd77", "#e92e52", "#331345", "#ae2568"];
  // Nested scallops share a moving center but curl at different rates.
  for (let j = 32; j >= 1; j--) {
    const r = s * (0.056 * j + 0.12 + bass * 0.052);
    c.beginPath();
    for (let i = 0; i <= 216; i++) {
      const a = (i / 216) * TAU;
      const twist = gesture * 4 * sin(j * 0.23 + t * 0.8) + 0.19 * j + t * 0.48;
      const shift =
        sin(a * 9 + twist + mid * 1.8) * (0.078 + treble * 0.044) +
        0.024 * cos(18 * a - 0.16 * j - t * 1.8);
      c.lineTo(x + cos(a) * r * (1 + shift), y + sin(a) * r * (1 + shift) * 1.17);
    }
    c.closePath();
    paint(c, inks[j % inks.length], "#35103d", 3);
  }
  const lid = s * (0.083 + bass * 0.095 + attack * 0.048);
  for (let i = 0; i < 19; i++) {
    const a = (i / 18 - 0.5) * 2.7;
    for (const side of [-1, 1]) {
      const r = 1.14 + 0.15 * cos(i * 2) + treble * 0.35;
      segment(
        c,
        x + sin(a) * s * 0.29,
        y + side * cos(a) * lid,
        x + sin(a) * s * 0.34 * r,
        y + side * cos(a) * (lid + 50) * r,
        "#2d1036",
        7,
      );
    }
  }
  c.save();
  c.beginPath();
  c.moveTo(x - s * 0.32, y);
  c.bezierCurveTo(x - s * 0.1, y - 1.38 * lid, x + s * 0.1, y - 1.38 * lid, x + s * 0.32, y);
  c.bezierCurveTo(x + s * 0.1, y + 1.38 * lid, x - s * 0.1, y + 1.38 * lid, x - s * 0.32, y);
  paint(c, "#ffe9ac", "#32123b", 13);
  c.clip();
  const iris = x + sin(t * 1.3) * s * 0.066;
  disc(c, iris, y, s * 0.134, "#5bd5b7", "#32123b", 8);
  for (let i = 0; i < 36; i++) {
    const a = (TAU * i) / 36 + t * 0.3;
    segment(
      c,
      iris + cos(a) * s * 0.066,
      y + sin(a) * s * 0.066,
      iris + cos(a) * s * 0.122,
      y + sin(a) * s * 0.122,
      "#1a625c",
      4,
    );
  }
  disc(c, iris, y, s * (0.061 + mid * 0.038), "#2e0d39");
  star(c, iris - s * 0.03, y - s * 0.038, 18 + attack * 22, 4, 0.27, "#fff6cc");
  c.restore();
  const wave = (u) => sin(TAU * u + t * 0.95) * (12 + mid * 18);
  const tw = Math.min(w * 0.9, h * 1.04),
    th = h * 0.218;
  for (const [offset, color] of [
    [16, "#32123b"],
    [8, "#32123b"],
    [0, "#ffebaa"],
  ])
    waveTitle(c, f, x, h * 0.216 + offset, tw, th, color, wave);
  oval(c, x, h * 0.743, w * 0.398, h * 0.049, -0.045, "#33113f", "#ffdf79", 5);
  c.save();
  c.translate(x, h * 0.743);
  c.rotate(-0.045);
  credits(c, f, 0, 0, w * 0.656, "#ffe792", 35);
  c.restore();
}

function palm(c, x, y, s, breeze) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.beginPath();
  c.moveTo(-75, 640);
  c.quadraticCurveTo(18, 202, 0, 0);
  c.quadraticCurveTo(53, 230, -16, 640);
  paint(c, "#160f30");
  for (let j = 0; j < 11; j++) {
    c.save();
    c.rotate((j * TAU) / 11 + breeze * 0.15 + noise(j) * 0.35);
    const span = 128 + noise(j + 57) * 94;
    for (let i = 0; i < 23; i++) {
      const u = i / 23,
        x = span * u,
        y = span * (0.46 * u * u - 0.28 * u);
      polygon(
        c,
        [
          [x, y],
          [x + 13, y - 7],
          [x + 31 - 16 * u, y + 54 * (1 - u) + 8],
        ],
        "#160f30",
      );
    }
    c.restore();
  }
  c.restore();
}
export function lastTrain(c, f) {
  const { w, h, t, gesture, bass, treble, attack } = f;
  sky(c, f, ["#251355", mix("#853987", "#f76781", bass), "#ff9475", "#fddca0", "#173565", "#111530"]);
  const horizon = h * 0.65;
  const sun = Math.min(w, h) * (0.146 + bass * 0.061);
  glow(c, w * 0.63, h * 0.418, sun * 2.5, sun * 2.5, "#ff8247", 0.37 + 0.62 * bass);
  disc(c, w * 0.63, h * 0.418, sun, "#fff2b8");
  for (let i = 0; i < 30; i++) {
    const x = ((noise(i) * w * 1.6 + t * 14) % (w * 1.6)) - 0.6 * w;
    rect(
      c,
      x,
      (0.27 + 0.29 * noise(i + 34)) * h,
      noise(76 + i) * w * 0.46,
      2 + noise(i) * 6,
      "#ffdcbb",
      0.43,
    );
  }
  for (let row = 0; row < 3; row++) {
    const bw = 50 + row * 30;
    for (let i = -1; i < Math.ceil(w / bw) + 2; i++) {
      const travel = t * 6 * (row + 1);
      const k = i + row * 63 + Math.floor(travel / bw),
        x = i * bw - (travel % bw);
      const top =
        horizon -
        h * (0.038 + noise(k) * (0.06 + 0.18 * gesture) + 0.02 * row + 0.036 * bass * (1 + sin(k * 2)));
      const color = ["#af537d", "#552f68", "#221c4a"][row];
      rect(c, x, top, bw + 2, h - top, color);
      if (noise(44 + k) > 0.6) segment(c, x + bw * 0.6, top, x + bw * 0.6, top - 38, color, 3);
      for (let j = 0; j < (horizon - top) / 16; j++)
        for (let l = 0; l < 3; l++) {
          if (noise(k * 127 + j * 7 + l) < 0.27 + treble * 0.58)
            rect(
              c,
              x + 7 + l * bw * 0.27,
              top + 8 + j * 16,
              bw * 0.15,
              5,
              j % 3 ? "#ffc290" : "#ff6386",
              0.8,
            );
        }
    }
  }
  const line = h * 0.612;
  for (let i = -1; i <= Math.ceil(w / 414) + 1; i++) {
    const x = i * 414 - ((t * 266) % 414);
    rect(c, x, line, 409, 87, "#ff9673");
    rect(c, x, line + 6, 409, 52, "#281d45");
    rect(c, x, line + 63, 409, 11, "#bc3560");
    for (let j = 0; j < 9; j++) {
      const a = x + 9 + j * 44;
      rect(c, a, line + 12, 35, 36, "#ffcd8c");
      rect(c, a + 3, line + 15, 29, 29, "#fff0ba", 0.55 + attack * 0.45);
      if (j % 3 === 1) rect(c, a + 13, line + 12, 4, 36, "#633254");
    }
  }
  rect(c, 0, line + 82, w, h, "#12122c");
  for (let i = 0; i < 6; i++) rect(c, 0, line + 91 + i * 15, w, 3, "#735780", 0.48);
  for (let i = 0; i < 13; i++) {
    const q = noise(i + 102),
      px = ((noise(i + 41) * w + t * (144 + q * 166)) % (w * 1.7)) - w * 0.5;
    rect(
      c,
      px,
      h * (0.83 + 0.17 * q),
      w * (0.096 + 0.33 * bass + 0.15 * q),
      2 + q * 6,
      i % 2 ? "#fa6483" : "#ffae85",
      0.18 + 0.54 * treble,
    );
  }
  palm(c, w * 0.03, h * 0.338, 0.79 + 0.19 * bass, sin(t * 1.7));
  palm(c, w * 0.995, h * 0.39, 0.67, sin(t * 1.4));
  title(c, f, w * 0.477, h * 0.194, w * 0.83, h * 0.19, "#ffe9bd", "#d73e74", 6, -0.082);
  credits(c, f, w * 0.475, Math.max(h * 0.768, line + 113), w * 0.75, "#ffd9b8", 41);
}

export function roseWindow(c, f) {
  const { w, h, t, bass, mid, treble, attack, gesture } = f;
  const x = w * 0.49,
    y = h * 0.389,
    r = Math.min(w * 0.488, h * 0.312);
  sky(c, f, ["#0a0819", "#302355", "#090717"]);
  const gold = "#dcad5a",
    lead = "#0d101d";
  for (let i = -2; i < 10; i++) {
    const bx = i * w * 0.155;
    for (let j = 0; j < 11; j++) {
      const by = j * h * 0.126;
      polygon(
        c,
        [
          [bx, by],
          [bx + w * 0.078, by + h * 0.063],
          [bx, by + h * 0.126],
          [bx - w * 0.078, by + h * 0.063],
        ],
        j % 2 ? "#231747" : "#122b4d",
        "#080e1a",
        6,
      );
    }
  }
  disc(c, x, y, r, lead, gold, 5);
  const count = 12 + Math.round(gesture * 6) * 2;
  for (let j = 0; j < 3; j++) {
    const outer = r * (0.97 - j * 0.26),
      inner = r * (0.49 - j * 0.17);
    for (let i = 0; i < count; i++) {
      const a = (TAU * (i + j * 0.5)) / count;
      const light = 0.16 + 0.35 * (1 + cos(a * 4 - j * 2 + t * 2.8)) + [treble, mid, bass][j] * 0.64;
      const color = mix(
        ["#111357", "#5c1251", "#632227"][j],
        ["#41ceff", "#fe477a", "#ffbe3e"][j],
        light,
      );
      c.save();
      c.translate(x, y);
      c.rotate(a);
      const bulge = ((outer * Math.PI) / count) * (0.81 + 0.16 * bass);
      c.beginPath();
      c.moveTo(inner, 0);
      c.bezierCurveTo(outer * 0.7, -bulge, outer * 0.88, -bulge * 1.66, outer, 0);
      c.bezierCurveTo(outer * 0.88, bulge * 1.66, outer * 0.7, bulge, inner, 0);
      paint(c, color, lead, 5);
      const gem = outer * 0.841;
      polygon(
        c,
        [
          [outer * 0.63, 0],
          [gem, -bulge * 0.56],
          [outer * 0.96, 0],
          [gem, bulge * 0.56],
        ],
        mix(color, "#fff5cf", 0.23 + 0.39 * attack),
        gold,
        1.6,
      );
      disc(c, outer * 0.773, 0, outer * 0.012, "#fff0af");
      c.restore();
    }
  }
  disc(c, x, y, r * 0.183, "#882542", gold, 5);
  star(c, x, y, r * (0.161 + 0.026 * attack), 10, 0.46, "#ffcc63", t * 0.2);
  glow(c, x, y, r * (0.4 + 0.63 * bass), r * (0.4 + 0.63 * bass), "#fff4ad", 0.34 + 0.46 * bass);
  const band = h * 0.696;
  rect(c, 0, band - h * 0.098, w, h * 0.25, lead);
  for (const k of [-1, 1])
    segment(c, w * 0.065, band + k * h * 0.092, w * 0.925, band + k * h * 0.092, gold, 3);
  title(c, f, w * 0.48, band, w * 0.819, h * 0.157, "#ffebc6");
  credits(c, f, w * 0.48, band + 0.123 * h, w * 0.726, "#f6c46d", 36);
}

export function mercury(c, f) {
  const { w, h, t, bass, mid, treble, attack, gesture } = f;
  sky(c, f, ["#86b8ef", "#e5edff", "#aac1fe", "#dbc7ff", "#fff7ff"]);
  const size = Math.min(w * 0.254, h * 0.138);
  const x = w * 0.495,
    y = h * 0.497;
  const points = [];
  // Sample a torus knot in three dimensions and shade the tube back to front.
  const turn = t * 0.54;
  for (let i = 0; i < 300; i++) {
    const a = (i * TAU) / 300;
    const radius = 1.1 + (0.25 + gesture * 0.44 + 0.24 * mid) * cos(3 * a + sin(t));
    const px = radius * cos(2 * a + turn),
      py = radius * sin(2 * a + turn);
    const z = sin(3 * a + sin(t)) * 0.83;
    const tilt = 0.55 * sin(t * 0.92) + 0.47 + bass * 0.39;
    points.push({
      x: x + px * size,
      y: y + (py * cos(tilt) - z * sin(tilt)) * size * 1.08,
      z: py * sin(tilt) + z * cos(tilt),
      a,
    });
  }
  points.sort((a, b) => a.z - b.z);
  for (const p of points) {
    const thick = size * (0.248 + 0.06 * sin(6 * p.a + t) + bass * 0.105 + 0.021 * p.z);
    const shine = c.createRadialGradient(p.x - thick * 0.29, p.y - thick * 0.45, 0, p.x, p.y, thick);
    for (const [v, color] of [
      [0, "#ffffff"],
      [0.26, "#e7faff"],
      [0.47, "#709ac2"],
      [0.53, "#101346"],
      [0.63, "#262042"],
      [0.73, "#cea8ea"],
      [0.88, "#fffffb"],
      [1, "#50608e"],
    ])
      shine.addColorStop(v, color);
    disc(c, p.x, p.y, thick, shine);
  }
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + 0.18 * t,
      r = size * (1.1 + noise(i) * 1.03);
    const px = x + cos(a) * r,
      py = y + sin(a) * r * 0.86;
    star(c, px, py, (10 + 23 * noise(i + 9)) * (0.75 + treble + attack * 1.3), 4, 0.103, "#fff");
  }
  const yt = h * 0.172;
  const chrome = gradient(c, 0, -h * 0.08, 0, h * 0.08, [
    [0, "#153182"],
    [0.32, "#7986bb"],
    [0.48, "#fafcff"],
    [0.51, "#131333"],
    [0.79, "#373779"],
    [1, "#6b7196"],
  ]);
  title(c, f, w * 0.48, yt, w * 0.84, h * 0.155, chrome, "#ffffff", 3, -0.063);
  rect(c, w * 0.078, h * 0.755, w * 0.804, h * 0.054, "#e3e4ff", 0.95);
  credits(c, f, w * 0.48, h * 0.782, w * 0.752, "#18225a", 29);
}

export function woodcut(c, f) {
  const { w, h, t, bass, mid, attack, gesture } = f;
  sky(c, f, ["#eab582", "#f6e8c6", "#fbdfad", "#568294", "#14385e"]);
  const blue = "#142f47",
    foam = "#fff2d2";
  const x = w * 0.71,
    y = h * 0.36;
  disc(c, x, y, Math.min(w * 0.162, h * 0.142) * (1 + 0.13 * bass), "#e04424");
  for (let i = 0; i < 27; i++) {
    const k = noise(i * 71),
      width = 40 + noise(i) * w * 0.36;
    rect(
      c,
      ((noise(381 + i) * 1.5 * w + t * 7) % (1.5 * w)) - w * 0.42,
      h * (0.255 + k * 0.225),
      width,
      2 + noise(911 + i) * 5,
      "#ffebbe",
      0.87,
    );
  }
  polygon(
    c,
    [
      [-100, h * 0.605],
      [w * 0.39, h * 0.341],
      [w * 0.445, h * 0.343],
      [w * 1.1, h * 0.609],
    ],
    "#43617a",
  );
  polygon(
    c,
    [
      [w * 0.206, h * 0.437],
      [w * 0.39, h * 0.341],
      [w * 0.445, h * 0.343],
      [w * 0.62, h * 0.414],
      [w * 0.433, h * 0.382],
      [w * 0.474, h * 0.45],
      [w * 0.378, h * 0.389],
      [w * 0.31, h * 0.451],
      [w * 0.364, h * 0.39],
    ],
    foam,
  );
  for (let j = 0; j < 8; j++) {
    const k = j * 0.7,
      offset = h * (0.523 + j * 0.074);
    const amp = h * (0.028 + gesture * 0.042 + bass * 0.047) * (1 - j * 0.047);
    const wave = (u) => {
      const a = u * 8.1 + k + t * (0.75 + j * 0.12);
      return offset + amp * (0.76 * sin(a) + 0.34 * sin(2 * a + mid * 1.7) + 0.14 * sin(3 * a));
    };
    c.beginPath();
    c.moveTo(0, h * 1.28);
    for (let i = 0; i <= 120; i++) c.lineTo((w * i) / 120, wave(i / 120));
    c.lineTo(w, h * 1.28);
    c.closePath();
    paint(c, ["#12567a", "#297b92", blue, "#18436a"][j % 4], blue, 4);
    for (let line = 0; line < 6; line++) {
      c.beginPath();
      for (let i = 0; i <= 120; i++) {
        const u = i / 120;
        c.lineTo(u * w, wave(u) + line * (6 + 3 * sin(u * 13 + t + j)));
      }
      paint(c, null, line < 2 ? foam : "#6aa5b2", line === 0 ? 7 : 1.6);
    }
    for (let i = 0; i < 72; i++) {
      const u = noise(i + 81 * j),
        gap = wave(u) - offset;
      if (gap < -amp * 0.48)
        disc(c, u * w, wave(u) - noise(i + 912) * (11 + attack * 76), 2 + noise(i) * 6, foam);
    }
  }
  speckles(c, f, "#fff9d8", 185, 1.8);
  rect(c, w * 0.07, h * 0.076, w * 0.539, h * 0.238, "#f8e8c8");
  c.strokeStyle = blue;
  c.lineWidth = 2;
  c.strokeRect(w * 0.08, h * 0.083, w * 0.519, h * 0.224);
  title(c, f, w * 0.34, h * 0.17, w * 0.478, h * 0.126, blue);
  credits(c, f, w * 0.34, h * 0.267, w * 0.45, blue, 27);
  rect(c, w * 0.635, h * 0.086, w * 0.069, h * 0.105, "#bd381f");
  for (let i = 0; i < 4; i++)
    rect(c, w * 0.645, h * (0.095 + i * 0.022), w * (i % 2 ? 0.028 : 0.046), h * 0.008, "#f6d3a9");
}
