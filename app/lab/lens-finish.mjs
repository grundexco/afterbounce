// All passes stay in Canvas 2D, including MP4 capture. Reuse small surfaces
// across frames, never read pixels back and skip effects on the gallery tiles.
let halo, tube;
const soft = new Set([8, 10, 66, 67, 68, 73, 76, 77]);
function surface(layer, width, height) {
  const buffer = layer ?? document.createElement("canvas").getContext("2d", { alpha: false });
  if (buffer.canvas.width !== width || buffer.canvas.height !== height) {
    buffer.canvas.width = width;
    buffer.canvas.height = height;
  }
  return buffer;
}

export function lensFinish(c, f) {
  if (typeof document === "undefined" || !c.canvas || Math.min(f.width, f.height) < 220) return;
  const { w, h, attack, treble, bass } = f;
  const crt = f.look === 9 || f.look === 79;
  const softPrint = soft.has(f.look);
  const cols = Math.ceil(f.width / 10),
    rows = Math.ceil(f.height / 10);
  halo = surface(halo, cols, rows);
  halo.drawImage(c.canvas, 0, 0, cols, rows);
  c.save();
  if (crt) {
    // A real bowed scan raster. Rows compress at the top and bottom.
    // The displaced red/blue afterimage is derived from the same signal as the type.
    tube = surface(tube, f.width, f.height);
    tube.drawImage(c.canvas, 0, 0);
    c.fillStyle = "#06080a";
    c.fillRect(0, 0, w, h);
    const slices = 72;
    for (let i = 0; i < slices; i++) {
      const v = (i + 0.5) / slices - 0.5;
      const inset = w * v * v * (0.077 + bass * 0.036);
      const shift = attack * attack * w * 0.026 * Math.sin(i * 0.81 + f.motionTime * 7);
      c.drawImage(
        tube.canvas,
        0,
        (i * f.height) / slices,
        f.width,
        f.height / slices,
        inset + shift,
        (i * h) / slices,
        w - inset * 2,
        h / slices + 0.72,
      );
    }
    c.globalCompositeOperation = "screen";
    for (const side of [-1, 1]) {
      halo.drawImage(tube.canvas, 0, 0, cols, rows);
      halo.globalCompositeOperation = "multiply";
      halo.fillStyle = side === 1 ? "#ff0733" : "#00dcff";
      halo.fillRect(0, 0, cols, rows);
      halo.globalCompositeOperation = "source-over";
      c.globalAlpha = 0.13 + 0.22 * attack;
      c.drawImage(halo.canvas, side * (4 + attack * 20), 0, w, h);
    }
    halo.drawImage(tube.canvas, 0, 0, cols, rows);
  }
  // Squaring the tiny buffer isolates highlights before the soft screen pass.
  halo.globalCompositeOperation = "multiply";
  halo.drawImage(halo.canvas, 0, 0);
  halo.globalCompositeOperation = "source-over";
  c.globalCompositeOperation = "screen";
  c.globalAlpha = (softPrint ? 0.055 : crt ? 0.23 : 0.105) * (1 + attack * 0.98 + treble * 0.56);
  c.drawImage(halo.canvas, -w * 0.007, -h * 0.005, w * 1.014, h * 1.01);
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 1;
  const vignette = c.createRadialGradient(
    w * 0.5,
    h * 0.47,
    Math.min(w, h) * 0.32,
    w * 0.5,
    h * 0.48,
    Math.hypot(w, h) * 0.51,
  );
  vignette.addColorStop(0, "#06031300");
  vignette.addColorStop(0.7, "#06031308");
  vignette.addColorStop(1, crt ? "#020109b8" : softPrint ? "#260f1b2a" : "#10091b69");
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, h);
  c.restore();
}
