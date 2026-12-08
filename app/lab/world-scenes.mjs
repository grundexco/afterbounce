import { TAU, disc, segment, gradient, glow, rect, noise, mix, label, typeset } from "./look-tools.mjs";
import { sky, star, oval, polygon, paint, speckles, title, credits } from "./world-tools.mjs";
const { sin, cos } = Math;

export function outerOrbit(c, f) {
  const { w, h, t, bass, gesture, mid, attack } = f;
  const x = w * 0.463,
    y = h * 0.504,
    r = Math.min(w * 0.322, h * 0.208) * (1 + 0.23 * bass);
  sky(c, f, ["#120f23", "#332144", "#693343", "#f07639", "#e8b765"]);
  speckles(c, f, "#fff9e4", 640, 2.4);
  for (let i = 0; i < 16; i++) {
    const k = (noise(i + 39) + t * (0.025 + noise(i) * 0.03)) % 1;
    const sx = w * k,
      sy = h * (0.32 + noise(i + 555) * 0.435);
    star(c, sx, sy, 3 + noise(i + 500) * 6 + attack * 12, 4, 0.124, "#fff8d8");
  }
  const angle = -0.35 + 0.11 * sin(t * 0.91) + 0.13 * mid;
  const ry = r * (0.19 + 0.54 * gesture);
  function rings(front) {
    for (let i = 0; i < 65; i++) {
      if ((i > 14 && i < 20) || (i > 47 && i < 52)) continue;
      const q = 1.17 + i * 0.014;
      c.beginPath();
      c.ellipse(x, y, r * q, ry * q, angle, front ? 0 : Math.PI, front ? Math.PI : TAU);
      paint(
        c,
        null,
        ["#ffc86b", "#ca683b", "#ffedbc", "#723643", "#df724c"][i % 5],
        1.4 + noise(i) * 3.1,
      );
    }
  }
  rings(false);
  glow(c, x, y, r * 1.44, r * 1.44, "#ffb356", 0.72);
  disc(c, x, y, r, "#f59356", "#ffecaf", 4);
  c.save();
  c.clip();
  c.translate(x, y);
  c.rotate(angle);
  for (let i = -74; i < 75; i++) {
    const k = i / 74;
    const bend = 0.11 * r * cos(k * 1.4);
    const yy = k * r + 4 * sin(k * 18 + t + mid);
    c.beginPath();
    c.moveTo(-r, yy);
    c.quadraticCurveTo(sin(t + i * 0.061) * r * 0.4, yy + bend * 2, r, yy);
    paint(
      c,
      null,
      ["#aa433a", "#ffca7f", "#fb9053", "#c45642"][Math.floor(noise(i + 170) * 4)],
      noise(i) * 8 + 1,
    );
  }
  const shade = c.createRadialGradient(-r * 0.47, -r * 0.6, r * 0.12, 0, 0, r * 1.29);
  shade.addColorStop(0, "#ffeb9900");
  shade.addColorStop(0.43, "#cf493a16");
  shade.addColorStop(0.72, "#1b1134ee");
  shade.addColorStop(1, "#1a0a24");
  rect(c, -r, -r, r * 2, 2 * r, shade);
  c.restore();
  rings(true);
  const a = t * 0.67 + 1.06;
  disc(c, x + r * 1.36 * cos(a), y + r * 0.97 * sin(a), r * 0.138, "#42233a", "#ffd688", 3);
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.moveTo(0, h * (0.766 + 0.042 * i));
    for (let j = 0; j <= 110; j++) {
      const u = j / 110;
      c.lineTo(
        w * u,
        h * (0.75 + i * 0.044 + 0.039 * sin(7 * u + i + t * 0.15) + 0.028 * noise(j + 134 * i)),
      );
    }
    c.lineTo(w, h);
    c.lineTo(0, h);
    paint(c, mix("#a24b40", "#110f26", i / 5));
  }
  title(c, f, w * 0.475, h * 0.176, w * 0.813, h * 0.162, "#ffe5b0", "#942d3b", 4);
  rect(c, w * 0.087, h * 0.259, w * 0.783, h * 0.056, "#1c1026", 0.93);
  credits(c, f, w * 0.478, h * 0.287, w * 0.736, "#ffe7b5", 28);
}

function torn(c, f, y, ink, amplitude) {
  c.beginPath();
  c.moveTo(0, f.h);
  for (let i = 0; i <= 92; i++) {
    const d = noise(i * 73) - 0.5;
    c.lineTo((f.w * i) / 92, y + amplitude * d + 23 * sin(i * 0.11 + f.t));
  }
  c.lineTo(f.w, f.h);
  paint(c, ink);
}
export function xerox(c, f) {
  const { w, h, bass, mid, gesture, t, attack } = f;
  const ink = "#141412",
    paper = "#e9e6d7",
    green = "#c6ff19";
  rect(c, 0, 0, w, h, paper);
  c.save();
  c.translate(w * 0.54, h * 0.505);
  c.rotate(-0.19);
  const r = Math.min(w * 0.432, h * 0.315);
  rect(c, -1.05 * r, -r * 1.24, r * 2.17, r * 2.66, ink);
  for (let j = 0; j < 57; j++) rect(c, -r, (-1.11 + j * 0.04) * r, r * 2, 1, paper, 0.4);
  for (let j = 0; j < 4; j++)
    disc(c, (j % 2 ? 1 : -1) * r * 0.91, (j > 1 ? 1 : -1) * r * 0.99, 7, paper);
  disc(c, 0, 0, r, ink, paper, 9);
  for (let i = 0; i < 26; i++) {
    const d = r * (0.97 - i * 0.023);
    disc(c, 0, 0, d, null, i % 3 ? "#484740" : paper, i % 5 ? 1.9 : 4);
  }
  const cone = r * (0.25 + 0.146 * bass + 0.052 * attack);
  disc(c, 0, 0, cone, green, paper, 5);
  for (let i = 0; i < 5; i++) disc(c, 0, 0, cone * (0.23 + i * 0.095), null, ink, 3);
  for (let j = 0; j < 18; j++) {
    const q = (j / 18 + t * 0.035) * TAU;
    const a = r * (0.81 + 0.32 * noise(j) + attack * 0.42);
    segment(c, r * 0.76 * cos(q), r * 0.76 * sin(q), a * cos(q), a * sin(q), green, 4);
  }
  c.restore();
  const rip = gesture * h * 0.109;
  torn(c, f, h * 0.739 - rip * 0.59, paper, 86);
  torn(c, f, h * 0.772 - rip * 0.59, green, 56);
  torn(c, f, h * 0.821 - rip * 0.59, ink, 83);
  speckles(c, f, "#201b19", 1250, 3.1);
  // Offset paper slugs stay legible while the beat separates the words.
  const block = typeset(c, f.lettering, w * 0.743, h * 0.209, f.font, 2);
  for (const [i, line] of block.lines.entries()) {
    c.save();
    c.font = block.font;
    c.translate(
      w * (0.425 + 0.082 * i),
      h * 0.19 + (i - (block.lines.length - 1) / 2) * block.size * 1.055,
    );
    c.rotate(i === 0 ? -0.076 - 0.075 * attack : 0.04 + 0.075 * mid);
    const sw = Math.min(w * 0.757, c.measureText(line).width + 32);
    rect(c, -sw / 2, -block.size * 0.566, sw, block.size * 1.123, i ? ink : green);
    label(c, line, 0, 0, sw - 12, block.size * 0.86, i ? paper : ink, f.font);
    c.restore();
  }
  c.save();
  c.translate(w * 0.451, h * 0.745);
  c.rotate(-0.046);
  rect(c, -w * 0.385, -25, w * 0.77, 50, paper);
  credits(c, f, 0, 0, w * 0.72, ink, 34);
  c.restore();
}

function mothWing(c, side, f, r) {
  const { bass, mid, t, gesture, attack } = f;
  const ink = "#112f2a",
    gold = "#e9c178";
  c.save();
  c.scale(side * (0.77 + 0.26 * gesture + 0.19 * bass + 0.083 * sin(t * 4)), 1);
  for (const lower of [true, false]) {
    c.save();
    c.rotate(lower ? 0.46 - mid * 0.15 : -0.28 - bass * 0.23);
    const span = lower ? r * 0.83 : r * 1.16;
    c.beginPath();
    c.moveTo(0, 0);
    if (lower) {
      c.bezierCurveTo(0.54 * r, -0.39 * r, span, -0.32 * r, span, r * 0.21);
      c.bezierCurveTo(0.76 * r, 0.59 * r, 0.37 * r, 0.58 * r, r * 0.68, r * 0.96);
      c.bezierCurveTo(0.2 * r, 0.85 * r, r * 0.17, r * 0.39, 0, 0);
    } else {
      c.bezierCurveTo(r * 0.36, -r * 0.62, r * 0.8, -r * 0.67, span, -r * 0.42);
      c.bezierCurveTo(0.97 * r, -0.07 * r, 1.02 * r, 0.44 * r, 0.66 * r, 0.43 * r);
      c.quadraticCurveTo(0.24 * r, 0.41 * r, 0, 0);
    }
    c.closePath();
    paint(c, lower ? "#db7647" : "#f3ba66", ink, 10);
    c.clip();
    for (let i = -7; i < 10; i++) {
      const k = i * 0.123;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(span * 0.43, span * k * 0.34, span * 1.1, span * k * 1.37);
      paint(c, null, ink, 3);
    }
    const cx = span * 0.665,
      cy = lower ? r * 0.263 : -r * 0.112;
    for (const [idx, color] of [ink, "#51a58d", gold, ink, "#ffdda0"].entries()) {
      const size = (0.24 - 0.051 * idx) * r * (1 + attack * 0.32);
      oval(c, cx, cy, size, size * 0.71, -0.28, color);
    }
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24;
      disc(c, cx + r * 0.31 * cos(a), cy + r * 0.258 * sin(a), 4 + mid * 4, ink);
    }
    c.restore();
  }
  c.beginPath();
  c.moveTo(0, -r * 0.21);
  c.bezierCurveTo(r * 0.04, -r * 0.69, r * 0.46, -r * 0.61, r * 0.37, -r * 0.82);
  paint(c, null, gold, 3);
  disc(c, r * 0.37, -r * 0.82, 5, gold);
  c.restore();
}
export function nouveau(c, f) {
  const { w, h, t, bass, mid } = f;
  const x = w * 0.49,
    y = h * 0.464,
    r = Math.min(w * 0.366, h * 0.241),
    gold = "#ebc17d";
  sky(c, f, ["#051c22", "#12483c", "#081e22"]);
  for (let i = 0; i < 8; i++)
    oval(c, x, y, r * (0.804 + i * 0.058), r * (1.1 + i * 0.094), 0, null, i % 3 ? "#43745c" : gold, 2);
  for (const side of [-1, 1]) {
    c.save();
    c.translate(x, y);
    c.scale(side, 1);
    for (let i = 0; i < 38; i++) {
      const a = (i / 38) * Math.PI;
      const px = r * 1.23 * sin(a),
        py = -r * 1.73 * cos(a);
      oval(c, px, py, 6 + 5 * mid, 27 + 13 * sin(a * 4 + t), a - 0.7, "#508665", gold, 1.3);
    }
    c.restore();
  }
  glow(c, x, y, r * 1.05, r * 1.21, "#83df9f", 0.28 + 0.22 * bass);
  c.save();
  c.translate(x, y + sin(t * 2) * 12);
  for (const side of [-1, 1]) mothWing(c, side, f, r);
  oval(c, 0, 0, r * 0.084, r * 0.464, 0, "#173c34", gold, 4);
  for (let i = 0; i < 9; i++) oval(c, 0, (i - 3) * r * 0.062, r * 0.067, r * 0.018, 0, gold);
  c.restore();
  glow(c, x, h * 0.146, w * 0.53, h * 0.166, "#031820", 0.91);
  title(c, f, w * 0.486, h * 0.152, w * 0.779, h * 0.143, "#ffe7aa", "#0a221b", 4);
  oval(c, x, h * 0.754, w * 0.403, h * 0.073, 0, "#102e28", gold, 3);
  credits(c, f, x, h * 0.754, w * 0.68, gold, 30);
}

export function outrun(c, f) {
  const { w, h, t, bass, treble, gesture, mid, attack } = f;
  sky(c, f, ["#100533", "#480864", "#f34a8a", "#331469", "#100428"]);
  const horizon = h * 0.534,
    vanishing = w * (0.5 + 0.082 * sin(t * 0.785) * gesture);
  const r = Math.min(w * 0.28, h * 0.193) * (1 + 0.12 * bass);
  const y = horizon - r * 0.68;
  glow(c, vanishing, y, r * 1.88, r * 1.61, "#ff4677", 0.73);
  c.save();
  disc(c, vanishing, y, r, "#ff5276");
  c.clip();
  const sunset = gradient(c, 0, y - r, 0, y + r, [
    [0, "#fffa80"],
    [0.47, "#ffa433"],
    [1, "#ff147a"],
  ]);
  rect(c, 0, y - r, w, r * 2, sunset);
  for (let i = 0; i < 13; i++) rect(c, 0, y + r * (i * 0.094 - 0.24), w, 2 + i * 0.98, "#781057");
  c.restore();
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      c.beginPath();
      c.moveTo(vanishing, horizon);
      for (let i = 0; i <= 28; i++) {
        const u = i / 28;
        const height =
          (0.62 + 0.35 * sin(i * 0.6 + j + t * 0.76) + noise(i + 116 * j) * 0.47) *
          u *
          h *
          (0.321 - j * 0.055 + bass * 0.088);
        c.lineTo(vanishing + side * u * w * 0.63, horizon - height);
      }
      c.lineTo(vanishing + side * w * 0.63, horizon);
      paint(c, ["#823e94", "#4a227c", "#2b1663", "#160d41"][j], "#ff6eae", 1.8);
    }
  }
  rect(c, 0, horizon, w, h - horizon, "#110b39");
  const lane = (u, v) =>
    vanishing + w * (u * (0.018 + v) + gesture * 0.216 * sin(t + v * 4) * v * (1 - v) * 3);
  for (let i = -17; i <= 17; i++) {
    c.beginPath();
    for (let j = 0; j <= 30; j++) {
      const v = j / 30;
      c.lineTo(lane(i * 0.17, v), horizon + v * (h - horizon));
    }
    paint(c, null, Math.abs(i) === 3 ? "#ff41bf" : "#5d57ff", Math.abs(i) === 3 ? 6 + attack * 11 : 2);
  }
  for (let i = 0; i < 18; i++) {
    const v = (((i + t * 5.32) % 18) / 18) ** 2.53,
      y0 = horizon + (h - horizon) * v;
    segment(c, 0, y0, w, y0, "#af54ff", 1 + v * 3);
    const px = lane(0, v);
    rect(c, px - w * 0.011 * v, y0, w * 0.022 * v, 1 + v * 31, "#fff7ec", 0.6 + 0.4 * treble);
  }
  glow(c, vanishing, horizon, w * 0.55, h * 0.057, "#ff6aab", 0.53 + mid * 0.46);
  c.save();
  c.translate(w * 0.476, h * 0.207);
  c.transform(1, -0.087, -0.21, 1, 0, 0);
  const neon = gradient(c, 0, -h * 0.09, 0, h * 0.094, [
    [0, "#13aeff"],
    [0.41, "#f8ffff"],
    [0.5, "#ff4bb9"],
    [0.91, "#ffaeff"],
    [1, "#fff"],
  ]);
  title(c, f, 0, 0, w * 0.794, h * 0.165, neon, "#17073d", 6);
  c.restore();
  rect(c, w * 0.107, h * 0.711, w * 0.735, h * 0.056, "#10052a", 0.91);
  credits(c, f, w * 0.475, h * 0.739, w * 0.675, "#63faff", 29);
}

function rosette(c, x, y, r, n, t, color, paper) {
  c.save();
  c.translate(x, y);
  c.rotate(t);
  for (let i = 0; i < n; i++) {
    c.rotate(TAU / n);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(r * 0.34, -r * 0.15, r * 0.82, -r * 0.26, r, 0);
    c.bezierCurveTo(r * 0.78, r * 0.18, r * 0.51, r * 0.13, 0, 0);
    paint(c, i % 2 ? color : "#688eaf", paper, 2);
    segment(c, r * 0.29, 0, r * 0.79, 0, paper, 1.4);
    disc(c, r * 0.873, 0, r * 0.025, paper);
  }
  disc(c, 0, 0, r * 0.237, paper, color, 4);
  disc(c, 0, 0, r * 0.139, color);
  c.restore();
}
export function porcelain(c, f) {
  const { w, h, bass, mid, gesture, t, treble } = f;
  const ink = "#124489",
    paper = "#fbf4de";
  rect(c, 0, 0, w, h, paper);
  const tile = Math.min(w / 3, h / 4),
    x = w * 0.5,
    y = h * 0.534;
  for (let i = -Math.ceil(w / tile / 2); i <= w / tile / 2 + 1; i++) {
    for (let j = -Math.ceil(h / tile / 2); j <= h / tile / 2 + 1; j++) {
      const tx = x + tile * i,
        ty = y + tile * j;
      c.strokeStyle = "#4978ad";
      c.lineWidth = 2;
      c.strokeRect(tx - tile / 2, ty - tile / 2, tile, tile);
      rosette(c, tx, ty, tile * (0.46 + treble * 0.064), 10, sin(i + j + t * 0.7) * 0.38, ink, paper);
      star(c, tx + tile / 2, ty + tile / 2, tile * 0.19, 8, 0.38, ink, 0, paper, 3);
    }
  }
  const r = Math.min(w * 0.435, h * 0.317);
  disc(c, x, y, r, paper, ink, 8);
  disc(c, x, y, r * 0.946, null, ink, 2);
  for (let j = 0; j < 44; j++) {
    const a = (j * TAU) / 44 + sin(t * 0.45) * 0.156;
    oval(c, x + cos(a) * r * 0.867, y + sin(a) * r * 0.867, r * 0.063, r * 0.025, a + 0.65, ink);
  }
  rosette(c, x, y, r * (0.56 + gesture * 0.1 + bass * 0.178), 18, t * 0.24, ink, paper);
  rosette(c, x, y, r * (0.31 + 0.095 * mid), 12, -t * 0.42, ink, paper);
  for (const [cy, rh, rw] of [
    [0.189, 0.133, 0.404],
    [0.78, 0.059, 0.393],
  ]) {
    oval(c, x, h * cy, w * rw, h * rh, 0, paper, ink, 5);
    oval(c, x, h * cy, w * rw - 8, h * rh - 8, 0, null, ink, 2);
  }
  title(c, f, x, h * 0.185, w * 0.638, h * 0.176, ink);
  credits(c, f, x, h * 0.78, w * 0.617, ink, 31);
}
