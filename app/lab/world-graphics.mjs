import { TAU, disc, segment, glow, rect, noise, mix } from "./look-tools.mjs";
import { sky, star, polygon, paint, speckles, title, credits, waveTitle } from "./world-tools.mjs";
const { sin, cos } = Math;

export function splash(c, f) {
  const { w, h, t, bass, mid, gesture, attack } = f;
  const red = "#f4302a",
    ink = "#130e21",
    yellow = "#ffe52e",
    blue = "#00a7d9";
  const x = w * 0.48,
    y = h * 0.431;
  rect(c, 0, 0, w, h, red);
  for (let i = 0; i < 44; i++) {
    const a = (i * TAU) / 44 + 0.047 * sin(t * 1.07);
    const q = (0.13 + noise(i) * 0.24) * w;
    polygon(
      c,
      [
        [x + cos(a) * q, y + sin(a) * q],
        [x + cos(a) * h * 2, y + sin(a) * h * 2],
        [x + cos(a + 0.057) * h * 2, y + sin(a + 0.057) * h * 2],
      ],
      i % 4 ? ink : yellow,
    );
  }
  c.beginPath();
  for (let j = 0; j < h / 17; j++)
    for (let i = 0; i < w / 17; i++) {
      const px = i * 17 + (j % 2) * 8,
        py = j * 17,
        s = 1.4 + 4.4 * (0.5 + 0.5 * sin(i * 0.23 + j * 0.056 + t));
      c.moveTo(px + s, py);
      c.arc(px, py, s, 0, TAU);
    }
  paint(c, "#210e22aa");
  for (let i = 0; i < 7; i++) {
    c.save();
    c.translate(x, y);
    c.rotate((TAU * (i + 0.21)) / 7 + 0.12 * mid);
    const reach = (0.49 + 0.15 * noise(i) + attack * 0.14) * Math.min(h, w);
    polygon(
      c,
      [
        [0, 0],
        [reach * 0.61, -65],
        [reach * 0.62, 4],
        [reach * 1.18, -65],
        [reach * 0.48, 68],
        [reach * 0.46, 7],
        [0, 50],
      ],
      "#fffbde",
      ink,
      7,
    );
    c.restore();
  }
  for (const [k, color] of [ink, blue, ink, yellow].entries()) {
    c.beginPath();
    for (let i = 0; i < 32; i++) {
      const a = (TAU * i) / 32 + 0.05 * sin(t + i);
      const r =
        (i % 2 ? 0.67 : 0.86 + noise(i) * 0.31 + gesture * 0.19 + attack * 0.35) *
        (1 - k * 0.081 + 0.16 * bass);
      c.lineTo(x + cos(a) * r * w * 0.666, y + sin(a) * r * h * 0.36);
    }
    c.closePath();
    paint(c, color, ink, 6);
  }
  const angle = -0.187 - 0.034 * mid;
  title(c, f, x + 3, y + 6, w * 0.784, h * 0.275, ink, ink, 9, angle);
  title(c, f, x, y, w * 0.784, h * 0.275, "#fff9dc", red, 6, angle);
  c.save();
  c.translate(w * 0.472, h * 0.748);
  c.rotate(0.044);
  rect(c, -w * 0.387 + 8, -36 + 9, w * 0.774, 72, ink);
  rect(c, -w * 0.387, -36, w * 0.774, 72, "#fffbe8");
  c.lineWidth = 6;
  c.strokeStyle = ink;
  c.strokeRect(-w * 0.387, -36, w * 0.774, 72);
  credits(c, f, 0, 0, w * 0.698, ink, 40);
  c.restore();
}

export function contours(c, f) {
  const { w, h, t, bass, gesture, mid, attack } = f;
  const ink = "#19332d",
    map = "#e1ecd6",
    red = "#e04826";
  rect(c, 0, 0, w, h, map);
  const step = 54;
  for (let i = 0; i < w; i += step) segment(c, i, 0, i, h, "#9cbba7");
  for (let i = 0; i < h; i += step) segment(c, 0, i, w, i, "#9cbba7");
  const peak = w * (0.47 + 0.098 * sin(t * 0.81)),
    y = h * 0.508;
  // Draw a family of nested irregular contour lines, with a migrating ridge and saddle.
  for (let j = 0; j < 58; j++) {
    const base = (j + 1) * Math.min(w, h) * 0.014;
    c.beginPath();
    for (let i = 0; i <= 152; i++) {
      const a = (TAU * i) / 152;
      const phase = t * 0.68 + j * 0.041;
      const d =
        base *
        (1 +
          0.214 * sin(a * 2 + phase) +
          0.122 * cos(3 * a - phase) +
          0.052 * sin(7 * a + mid * 2) +
          gesture * 0.08 * sin(a * 11 + t * 1.3));
      const ridge = 0.073 * w * sin(j * 0.087 + t);
      const x = peak + cos(a) * d + ridge;
      const py =
        y + sin(a) * d * 1.2 + h * 0.057 * sin(j * 0.122 + bass * 2.56 + a * 0.21 * sin(a * 0.5));
      c.lineTo(x, py);
    }
    c.closePath();
    paint(c, null, j % 6 === 0 ? ink : "#557e5e", j % 6 === 0 ? 2.9 : 1.38);
  }
  c.setLineDash([11, 9]);
  c.beginPath();
  c.moveTo(w * 0.03, h * 0.81);
  c.bezierCurveTo(w * 0.229, h * 0.462, w * 0.749, h * 0.724, w * 0.687, h * 0.346);
  paint(c, null, red, 5);
  c.setLineDash([]);
  const px = peak + w * 0.073 * sin(t),
    py = y + 0.057 * h * sin(bass * 2.56);
  disc(c, px, py, 24 + attack * 43, null, red, 3);
  disc(c, px, py, 9, red, map, 3);
  for (const side of [-1, 1]) {
    segment(c, px + 15 * side, py, px + 45 * side, py, red, 3);
    segment(c, px, py + 15 * side, px, py + 45 * side, red, 3);
  }
  polygon(
    c,
    [
      [w * 0.865, h * 0.086],
      [w * 0.892, h * 0.173],
      [w * 0.865, h * 0.154],
      [w * 0.836, h * 0.173],
    ],
    ink,
  );
  const cartouche = w * 0.681;
  rect(c, w * 0.067, h * 0.087, cartouche, h * 0.178, map);
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.strokeRect(w * 0.067, h * 0.087, cartouche, h * 0.178);
  title(c, f, w * 0.407, h * 0.175, cartouche * 0.91, h * 0.145, ink);
  c.save();
  c.translate(w * 0.472, h * 0.739);
  c.rotate(-0.082);
  rect(c, -w * 0.398, -36, w * 0.796, 72, map);
  c.strokeStyle = ink;
  c.lineWidth = 2;
  c.strokeRect(-w * 0.398, -36, w * 0.796, 72);
  credits(c, f, 0, 0, w * 0.733, ink, 32);
  c.restore();
  for (let i = 0; i < 6; i++) rect(c, w * 0.069 + i * 20, h * 0.894, 20, 10, i % 2 ? map : ink);
}

export function neon(c, f) {
  const { w, h, t, bass, mid, treble, gesture, attack } = f;
  const cream = "#fffcca",
    cyan = "#31f6f4",
    pink = "#ff375c",
    ink = "#10172c";
  sky(c, f, ["#100b26", "#351340", "#8c3651", "#fa764b", "#251b36"]);
  speckles(c, f, "#fffada", 209, 1.3);
  for (let j = 0; j < 3; j++) {
    c.beginPath();
    c.moveTo(0, h);
    for (let i = 0; i < 81; i++) {
      c.lineTo(
        (w * i) / 80,
        h * (0.79 + j * 0.066 + 0.058 * sin(i * 0.095 + j * 3) + noise(79 * j + i) * 0.037),
      );
    }
    c.lineTo(w, h);
    paint(c, ["#643046", "#2d233e", "#130e23"][j]);
  }
  const x = w * 0.475,
    y = h * 0.446,
    radius = Math.min(w * 0.437, h * 0.359);
  for (const side of [-1, 1]) {
    const xx = x + side * radius * 0.408;
    rect(c, xx - 13, y, 26, h, ink);
    rect(c, xx - 9, y, 5, h, "#c77365");
  }
  glow(c, x, y, radius * (1.32 + gesture), radius * (1.62 + gesture), pink, 0.21 + mid * 0.52);
  c.save();
  c.translate(x, y);
  c.rotate(-0.118);
  for (let i = 3; i > 0; i--) {
    const span = radius * (1 + i * (0.056 + 0.14 * gesture + 0.08 * bass));
    const rise = span * 0.936;
    c.globalAlpha = (0.13 + 0.67 * bass + 0.17 * attack) * (1 - 0.16 * i);
    polygon(
      c,
      [
        [-span, 0],
        [0, -rise],
        [span, 0],
        [0, rise],
      ],
      null,
      i % 2 ? cyan : pink,
      4 + 4 * mid,
    );
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 3; i++) {
    const rx = radius * (1 - i * 0.048),
      ry = radius * (0.936 - i * 0.046);
    const points = [
      [-rx, 0],
      [0, -ry],
      [rx, 0],
      [0, ry],
    ];
    polygon(c, points, ink, [cyan, "#21424e", pink][i], i ? 7 : 13);
  }
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 13; j++) {
      const a = (i * TAU) / 4,
        u = j / 13;
      const nx = radius * 0.955 * ((1 - u) * cos(a) + u * cos(a + TAU / 4)),
        ny = radius * 0.89 * ((1 - u) * sin(a) + u * sin(a + TAU / 4));
      const on = sin(((j + i * 13) * Math.PI) / 2 - t * 9) > 0.02 - attack * 0.6;
      disc(c, nx, ny, on ? 5.2 : 3.4, on ? cream : "#86463c");
    }
  const sx = radius * 0.46,
    sy = -radius * 0.725;
  star(c, sx, sy, radius * (0.287 + 0.095 * bass), 8, 0.158, pink, 0.16, ink, 7);
  star(c, sx, sy, radius * (0.246 + 0.083 * bass), 8, 0.142, cream, 0.16);
  disc(c, sx, sy, radius * 0.048, cyan);
  const boxH = Math.min(h * 0.281, radius * 0.9) * (1 + 0.12 * bass),
    width = 0.874 * w;
  c.beginPath();
  c.roundRect(-width / 2, -boxH / 2, width, boxH, 42);
  paint(c, "#170c2b", pink, 11);
  c.beginPath();
  c.roundRect(-width / 2 + 12, -boxH / 2 + 13, width - 24, boxH - 26, 35);
  paint(c, null, cream, 3.3);
  c.shadowColor = pink;
  c.shadowBlur = 6 + gesture * 16 + treble * 18;
  title(c, f, 0, 0, width * (0.835 + 0.066 * bass), boxH * 0.826, cream, pink, 5 + attack * 7);
  c.shadowBlur = 0;
  c.restore();
  const band = h * 0.712;
  c.save();
  c.translate(x, band);
  c.rotate(0.074);
  rect(c, -w * 0.367, -29, w * 0.734, 58, ink);
  c.strokeStyle = cyan;
  c.lineWidth = 4;
  c.strokeRect(-w * 0.367, -29, w * 0.734, 58);
  credits(c, f, 0, 0, w * 0.681, cyan, 36);
  c.restore();
}

export function loom(c, f) {
  const { w, h, t, gesture, mid, treble, bass, attack } = f;
  const colors = [
    "#151826",
    "#c44930",
    "#f5b638",
    "#e1d8b7",
    "#225c5a",
    "#bf483d",
    "#24203e",
    "#f4cb9c",
  ];
  const size = 54 + gesture * 63;
  rect(c, 0, 0, w, h, colors[0]);
  const cols = Math.ceil(w / size) + 1,
    rows = Math.ceil(h / size) + 1;
  for (let j = -1; j < rows; j++) {
    for (let i = -1; i < cols; i++) {
      const phase = t * 1.25 + i * 0.64 + j * 0.38;
      const px = i * size,
        py = j * size;
      const k = (Math.abs(i - 3) + Math.abs(j - 6) + Math.floor(j / 3) + 16) % 8;
      const a = colors[k],
        b = colors[(k + 3) % 8];
      const fold = (0.5 + 0.29 * cos(phase) + 0.17 * bass) * size;
      rect(c, px, py, size + 1, size + 1, a);
      const cx = i % 2 ? size - fold : fold;
      polygon(
        c,
        [
          [px, py + size],
          [px + cx, py],
          [px + size, py + size],
        ],
        b,
      );
      if ((i + j) % 3 === 0)
        disc(c, px + size * 0.5, py + size * 0.5, size * (0.15 + 0.073 * mid), colors[(k + 5) % 8]);
      for (let l = 0; l < 6; l++) {
        const x0 = px + (l * size) / 6;
        segment(c, x0, py + 2, x0 + size / 12, py + size - 2, "#19132c39", 3);
      }
    }
  }
  const center = h * 0.448;
  const border = Math.min(w * 0.106, h * 0.082);
  const panel = w * 0.777,
    height = h * 0.272;
  c.save();
  c.translate(w * 0.48, center);
  rect(c, -panel / 2, -height / 2, panel, height, "#181c2c");
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = (i / 16 - 0.5) * panel;
      const y = side * (height * 0.5 - 1);
      const reach = border * (0.47 + 0.39 * treble + 0.19 * sin(i + t));
      polygon(
        c,
        [
          [x, y],
          [x + panel / 32, y + side * reach],
          [x + panel / 16, y],
        ],
        "#181c2c",
      );
      segment(
        c,
        x + panel / 32,
        y + side * 7,
        x + panel / 32,
        y + side * (reach - 6),
        colors[2 + (i % 4)],
        5,
      );
    }
  }
  waveTitle(
    c,
    f,
    0,
    -0.026 * h,
    panel * 0.94,
    h * 0.172,
    "#ffe4a0",
    (u) => sin(u * TAU + t * 2) * (3 + attack * 13),
  );
  credits(c, f, 0, h * 0.084, panel * 0.844, "#f3a484", 29);
  c.restore();
  for (let i = 0; i < h; i += 5) rect(c, 0, i, w, 1.7, "#140e1d", 0.4);
  for (let i = 0; i < w; i += 6) rect(c, i, 0, 1.6, h, "#ffe5b2", 0.23);
}

export function monolith(c, f) {
  const { w, h, t, gesture, bass, mid, attack } = f;
  const x = w * 0.5,
    vanish = h * 0.559;
  sky(c, f, ["#160f15", "#8e281e", "#ff6436", "#fb974b", "#35131a"]);
  const radius = Math.min(w * 0.254, h * 0.189) * (1 + 0.21 * bass);
  glow(c, x, vanish, radius * 1.6, radius * 1.7, "#ff9033", 0.94);
  disc(c, x, vanish, radius, "#ffe39a");
  // Successive doorways advance toward the camera along the same vanishing lines.
  for (let j = 7; j >= 0; j--) {
    const depth = (8 - j + ((t * 0.51) % 1)) / 9;
    const scale = depth ** 2.26;
    const dx = w * (0.079 + gesture * 0.092 + 0.055 * bass + scale * 0.574);
    const top = vanish - h * (0.083 + 0.13 * bass + scale * 0.688);
    const face = mix("#9c3226", "#140f16", depth);
    const inner = mix("#f16e43", "#623128", depth);
    const thick = Math.min(h * 0.133, scale * h * 0.117);
    const floor = vanish + h * (0.092 + scale * 0.355);
    for (const sign of [-1, 1]) {
      const sx = x + sign * dx;
      const side = sx + sign * w;
      polygon(
        c,
        [
          [sx, top],
          [side, top],
          [side, h],
          [sx, floor],
        ],
        face,
      );
      polygon(
        c,
        [
          [sx, top],
          [sx + sign * thick, top - thick],
          [sx + sign * thick, floor + thick],
          [sx, floor],
        ],
        sign < 0 ? inner : mix(inner, "#210f16", 0.52),
      );
      segment(c, sx, top, sx, floor, "#f78d54", 1 + attack * 2);
      for (let k = 0; k < 8; k++) {
        const amount = k / 8;
        segment(
          c,
          sx + sign * thick * amount,
          top - thick * amount,
          sx + sign * thick * amount,
          floor + thick * amount,
          "#1d14132e",
          1.8,
        );
      }
    }
    rect(c, 0, 0, w, top - thick, face);
    polygon(
      c,
      [
        [x - dx - thick, top - thick],
        [x + dx + thick, top - thick],
        [x + dx, top],
        [x - dx, top],
      ],
      mix(face, "#050616", 0.36),
    );
  }
  const floorH = h * 0.618;
  rect(c, 0, floorH, w, h, "#170f14");
  for (let i = 0; i < 20; i++) {
    const v = i / 20,
      yy = floorH + (h - floorH) * v ** 2;
    const half = w * (0.12 + v ** 2 * 0.588);
    const step = (h - floorH) * ((v + 0.05) ** 2 - v ** 2);
    rect(c, x - half, yy, half * 2, step * 0.44, mix("#e67d44", "#301924", v));
    rect(c, x - half, yy, half * 2, 1.5, "#e08558");
  }
  glow(c, x, floorH, w * 0.37, h * 0.135, "#ff8632", 0.44 + mid * 0.35);
  speckles(c, f, "#976255", 940, 2.4);
  title(c, f, x, h * 0.196, w * 0.76, h * 0.206, "#ffdfb4", "#331219", 4);
  rect(c, w * 0.156, h * 0.71, w * 0.688, h * 0.062, "#180e15", 0.94);
  credits(c, f, x, h * 0.741, w * 0.622, "#ffe2bf", 32);
}
