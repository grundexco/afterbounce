import { TAU, disc, segment, gradient, glow, rect, noise, mix, unit, label } from "./look-tools.mjs";
import { sky, star, oval, polygon, paint, speckles, title, credits } from "./world-tools.mjs";
const { sin, cos } = Math;

export function optical(c, f) {
  const { w, h, t, bass, mid, gesture, attack } = f;
  const x = w * (0.48 + 0.086 * sin(t * 1.3)),
    y = h * (0.49 + 0.052 * cos(t * 0.9));
  const ink = "#161313",
    paper = "#fff6e6",
    ringCount = 15;
  rect(c, 0, 0, w, h, paper);
  // Each ring shares the previous ring’s outer vertices, including the moving seam.
  function point(r, i) {
    const a = (TAU * i) / 32 + gesture * r * 0.37 + sin(r * 0.5 + t) * 0.155 + mid * 0.38;
    const d = 11 * Math.pow(1.392, r) * (1 + bass * 0.29 + 0.14 * cos(a * 3 + t + r * 0.21));
    return [x + cos(a) * d, y + sin(a) * d * 1.12];
  }
  const travel = (t * 1.75) % 2;
  for (let j = -2; j < ringCount; j++) {
    const r = travel + j;
    for (let i = j & 1; i < 32; i += 2) {
      polygon(c, [point(r, i), point(r, i + 1), point(r + 1, i + 1), point(r + 1, i)], ink, ink, 1.4);
    }
  }
  disc(c, x, y, 14 + attack * 26, ink);
  c.save();
  c.translate(w * 0.48, h * 0.659);
  c.rotate(-0.16 + 0.025 * attack);
  rect(c, -w, -h * 0.102, 2 * w, h * 0.204, "#cdff18");
  rect(c, -w, h * 0.102, 2 * w, h * 0.06, ink);
  title(c, f, 0, 0, w * 0.807, h * 0.178, ink);
  credits(c, f, 0, h * 0.131, w * 0.744, paper, 30);
  c.restore();
}

function frond(c, f, x, y, length, angle, seed) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const bend = sin(f.t * 0.95 + seed) * 0.13 + 0.1 * f.mid;
  const pale = seed % 2 ? "#d7fef2" : "#a5dbeb";
  const spine = (u) => length * (u * u * bend + 0.048 * sin(u * 5 + seed) * u);
  c.beginPath();
  for (let j = 0; j <= 40; j++) c.lineTo(spine(j / 40), (-length * j) / 40);
  paint(c, null, pale, 3);
  for (let j = 1; j <= 27; j++) {
    const u = j / 28;
    for (const side of [-1, 1]) {
      const r =
        length *
        (0.09 + 0.068 * f.gesture + 0.029 * f.bass) *
        Math.pow(sin(Math.PI * u), 0.57) *
        (0.86 + 0.22 * noise(j + seed));
      c.save();
      c.translate(spine(u), -length * u);
      c.scale(side, 1);
      c.rotate(-0.36 - 0.46 * u - 0.12 * sin(seed + u * 7 + f.t * 1.28) - f.bass * 0.26);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(r * 0.48, -r * 0.16, r, -r * 0.17);
      c.quadraticCurveTo(r * 0.56, r * 0.21, 0, 0);
      paint(c, pale);
      segment(c, 0, 0, r * 0.85, -r * 0.116, "#358bc5", 0.9);
      c.restore();
    }
  }
  c.restore();
}
export function cyanotype(c, f) {
  const { w, h, bass, treble } = f;
  sky(c, f, ["#07144e", "#0343aa", "#0766c3", "#032879"]);
  glow(c, w * 0.68, h * 0.62, w * 0.85, h * 0.52, "#29b0db", 0.18 + bass * 0.65);
  c.save();
  c.beginPath();
  c.rect(w * 0.04, h * 0.028, w * 0.92, h * 0.944);
  c.clip();
  for (let j = 0; j < 16; j++) {
    c.globalAlpha = 0.09 + noise(j) * 0.17;
    frond(
      c,
      f,
      noise(j + 122) * w,
      h * 1.09,
      h * (0.25 + 0.5 * noise(j + 300)),
      (noise(j + 90) - 0.5) * 1.46,
      j,
    );
  }
  c.globalAlpha = 0.86 + 0.14 * treble;
  frond(c, f, w * 0.83, h * 1.06, h * 0.7, -0.47, 5);
  frond(c, f, w * 0.12, h * 1.04, h * 0.63, 0.125, 12);
  frond(c, f, w * 1.1, h * 0.91, h * 0.561, -0.361, 7);
  frond(c, f, -w * 0.08, h * 0.81, h * 0.46, 0.21, 14);
  c.restore();
  speckles(c, f, "#dcffff", 640, 1.7);
  c.strokeStyle = "#baebeb";
  c.lineWidth = 2;
  c.strokeRect(w * 0.04, h * 0.028, w * 0.92, h * 0.944);
  title(c, f, w * 0.438, h * 0.191, w * 0.643, h * 0.171, "#eefff5", "#092d81", 2);
  credits(c, f, w * 0.441, h * 0.312, w * 0.588, "#e6fff5", 31);
}

export function deco(c, f) {
  const { w, h, t, bass, treble, attack, gesture } = f;
  const gold = "#f3cb7e",
    dark = "#071f25",
    x = w * 0.5,
    y = h * 0.537;
  sky(c, f, ["#03191e", "#135057", "#071a1e"]);
  for (let i = -23; i <= 23; i++) {
    const a = i * 0.044;
    const reach = h * (0.37 + 0.05 * sin(i * 0.65 + t * 1.3) + 0.07 * treble);
    segment(c, x, y, x + sin(a) * reach, y - cos(a) * reach, "#51847b", 2);
  }
  for (const side of [-1, 1]) {
    const start = x + w * 0.38 * side,
      dx = side * w * (0.4 + 0.31 * sin(t * 1.32 + side) + 0.23 * bass);
    polygon(
      c,
      [
        [start, h * 0.7],
        [start - dx - 52, 0],
        [start - dx + 52, 0],
      ],
      "#ffedb032",
    );
  }
  const r = Math.min(w, h) * (0.222 + bass * 0.061);
  disc(
    c,
    x,
    y,
    r,
    gradient(c, x, y - r, x, y + r, [
      [0, "#fff4b2"],
      [0.5, "#e4a747"],
      [1, "#9f5d2c"],
    ]),
  );
  for (let j = 0; j < 5; j++) disc(c, x, y, r + 9 + j * 9, null, gold, 1.3);
  for (let j = -6; j <= 6; j++) {
    const bw = w * 0.091,
      x0 = x + j * bw,
      abs = Math.abs(j);
    const roof =
      h *
      (0.672 -
        (0.19 + 0.155 * gesture) / (1 + abs * 0.5) -
        0.054 * noise(abs + 21) -
        bass * 0.076 * (0.4 + noise(abs)));
    rect(c, x0 - bw * 0.49, roof, bw * 0.98, h - roof, dark);
    for (let i = 0; i < 4; i++) {
      const sw = bw * (0.44 - 0.1 * i),
        top = roof - i * h * 0.025;
      rect(c, x0 - sw, top, 2 * sw, h * 0.09, dark);
      segment(c, x0 - sw, top, x0 + sw, top, gold, 3);
      for (const side of [-1, 1])
        segment(c, x0 + sw * side, top, x0 + sw * side, h * 0.742, gold, i === 0 ? 3 : 1);
    }
    segment(c, x0, roof - h * 0.134, x0, roof, gold, 2);
    star(c, x0, roof - h * 0.134, 6 + attack * 20, 4, 0.15, "#fff1ad");
    for (let k = 0; k < 10; k++) {
      if (noise(k + abs * 9) < 0.34 + treble * 0.65)
        rect(c, x0 - bw * 0.098, roof + 10 + k * 14, bw * 0.196, 7, gold);
    }
  }
  const by = h * 0.63;
  rect(c, 0, by, w, h, dark);
  for (let i = 0; i < 3; i++) {
    const inset = 24 + 9 * i;
    c.strokeStyle = gold;
    c.lineWidth = i === 1 ? 4 : 1.4;
    c.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    const dy = by - 11 + i * 6;
    segment(c, inset, dy, w - inset, dy, gold, 2);
  }
  title(c, f, w * 0.49, h * 0.711, w * 0.764, h * 0.132, "#ffe0a1");
  credits(c, f, w * 0.49, h * 0.808, w * 0.69, gold, 27);
  for (let j = 0; j < 3; j++) star(c, x + 39 * (j - 1), h * 0.909, j === 1 ? 24 : 12, 4, 0.47, gold);
}

// A small temperature field is magnified by the canvas. The full video frame never needs pixel readback.
let heat;
const heatRamp = [
  "#07051a",
  "#261274",
  "#383ece",
  "#0077ef",
  "#11e3d4",
  "#f9ed47",
  "#ff7616",
  "#ec1435",
  "#ffb49d",
  "#fffae3",
];
const lut = Array.from({ length: 256 }, (_, i) => {
  const pos = (i / 255) * (heatRamp.length - 1),
    idx = Math.min(heatRamp.length - 2, Math.floor(pos));
  return parseInt(mix(heatRamp[idx], heatRamp[idx + 1], pos - idx).slice(1), 16);
});
export function thermal(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  if (typeof document !== "undefined") {
    const width = 128,
      height = Math.round((width * h) / w);
    if (!heat || heat.height !== height) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      heat = { canvas, ctx, height, map: ctx.createImageData(width, height) };
    }
    const pixels = heat.map.data;
    const freq = 4 + gesture * 9,
      radius = 0.192 + bass * 0.118;
    for (let j = 0; j < height; j++) {
      const v = (j / height - 0.48) * 1.48;
      const bend = 0.11 * sin(v * 6 + t * 1.45) + 0.064 * cos(v * 11 - t * 0.9);
      for (let i = 0; i < width; i++) {
        const u = i / width - 0.5 + bend;
        const d = Math.sqrt(u * u + v * v);
        const a = Math.atan2(v, u);
        const contour =
          d -
          radius +
          (0.045 + 0.047 * mid) * sin(a * 3 + t * 1.6) +
          0.036 * cos(freq * u + v * 8 - t * 2);
        const field =
          0.87 * Math.exp(-contour * contour * (42 - 14 * bass)) +
          0.071 * cos(d * freq * 4 - t * 2) +
          0.1 * treble +
          0.045;
        const color = lut[Math.round(unit(field) * 255)],
          idx = (j * width + i) * 4;
        pixels[idx] = color >> 16;
        pixels[idx + 1] = (color >> 8) & 255;
        pixels[idx + 2] = color & 255;
        pixels[idx + 3] = 255;
      }
    }
    heat.ctx.putImageData(heat.map, 0, 0);
    c.drawImage(heat.canvas, 0, 0, w, h);
  }
  for (let i = 0; i < h; i += 6) rect(c, 0, i, w, 1, "#120619", 0.27);
  const x = w * 0.47,
    center = h * 0.474;
  const cross = 28 + attack * 38;
  segment(c, x - cross, center, x + cross, center, "#fffcdc", 2);
  segment(c, x, center - cross, x, center + cross, "#fffcdc", 2);
  for (let i = 0; i < 10; i++) rect(c, w * 0.086 + i * 13, h * 0.103, 13, 15, heatRamp[i]);
  title(c, f, x, h * 0.697, w * 0.804, h * 0.161, "#fffcee", "#0e0926", 5);
  rect(c, w * 0.074, h * 0.783, w * 0.792, h * 0.052, "#10061c", 0.88);
  credits(c, f, x, h * 0.808, w * 0.75, "#fffcee", 27);
}

export function overprint(c, f) {
  const { w, h, t, bass, mid, attack, gesture } = f;
  const black = "#14120f",
    paper = "#f6eed9",
    red = "#ff4522";
  rect(c, 0, 0, w, h, paper);
  const left = w * 0.075;
  c.save();
  c.beginPath();
  c.rect(0, h * 0.305, w, h);
  c.clip();
  c.globalCompositeOperation = "multiply";
  const shift = 0.12 + gesture * 0.23;
  for (let j = 0; j < 8; j++) {
    const radius = Math.min(w, h) * (0.207 + 0.084 * bass + 0.052 * cos(j * 0.69 + t * 2));
    const x = w * (0.5 + shift * sin(j * 0.56 + t * 0.71 + mid * 0.49)),
      y = h * (0.407 + j * 0.078);
    disc(c, x, y, radius, j % 2 ? "#10a1d2" : red);
    disc(c, x, y, radius * 0.78, null, paper, 5);
  }
  c.restore();
  const y = h * 0.193;
  rect(c, left, h * 0.077, w * 0.812, 6, black);
  label(c, f.lettering, left, y, w * 0.81, h * 0.192, black, f.font, "left", 2);
  const band = h * 0.305;
  rect(c, left, band, w * 0.811, h * 0.058, black);
  credits(c, f, w * 0.477, band + 0.029 * h, w * 0.749, paper, 31);
  for (let i = 0; i < 9; i++)
    rect(
      c,
      left,
      h * (0.409 + i * 0.022),
      w * (0.077 + 0.049 * attack + 0.033 * sin(i * 0.43 + t)),
      7,
      black,
    );
}
