// One fixed QR profile for the short, public cue link. Byte mode, v4-L,
// single Reed–Solomon block (80 data + 20 check words), mask 0.
// Layout and format tables: https://www.thonky.com/qr-code-tutorial/
function multiply(x, y) {
  let n = 0;
  while (y) {
    if (y & 1) n ^= x;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
    y >>= 1;
  }
  return n;
}
function codewords(bytes) {
  const bits = [];
  const append = (v, n) => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1);
  };
  append(4, 4);
  append(bytes.length, 8);
  for (const b of bytes) append(b, 8);
  append(0, 4);
  let pad = 0;
  while (bits.length < 640) append(pad++ % 2 ? 0x11 : 0xec, 8);
  const data = Array.from({ length: 80 }, (_, i) =>
    bits.slice(i * 8, i * 8 + 8).reduce((sum, bit) => (sum << 1) | bit, 0),
  );
  let generator = [1],
    power = 1;
  for (let i = 0; i < 20; i++) {
    const next = [...generator, 0];
    generator.forEach((n, j) => {
      next[j + 1] ^= multiply(n, power);
    });
    generator = next;
    power = multiply(power, 2);
  }
  const work = [...data, ...Array(20).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = work[i];
    generator.forEach((n, j) => {
      work[i + j] ^= multiply(n, factor);
    });
  }
  return [...data, ...work.slice(80)];
}
export function cueMatrix(url) {
  const bytes = new TextEncoder().encode(url);
  if (bytes.length > 78) return null;
  const cells = Array.from({ length: 33 }, () => Array(33).fill(null));
  function mark(x, y, on) {
    if (x >= 0 && y >= 0 && x < 33 && y < 33) cells[y][x] = Boolean(on);
  }
  for (const [x, y, size] of [
    [3, 3, 4],
    [29, 3, 4],
    [3, 29, 4],
    [26, 26, 2],
  ]) {
    for (let dx = -size; dx <= size; dx++)
      for (let dy = -size; dy <= size; dy++) {
        const r = Math.max(Math.abs(dx), Math.abs(dy));
        mark(x + dx, y + dy, size === 4 ? r < 2 || r === 3 : r !== 1);
      }
  }
  for (let i = 8; i <= 24; i++) {
    mark(i, 6, i % 2 === 0);
    mark(6, i, i % 2 === 0);
  }
  const fmt = 0b111011111000100;
  for (let i = 0; i < 15; i++) {
    const bit = (fmt >> i) & 1;
    if (i < 8) {
      mark(8, i < 6 ? i : i + 1, bit);
      mark(32 - i, 8, bit);
    } else {
      mark(i === 8 ? 7 : 14 - i, 8, bit);
      mark(8, 18 + i, bit);
    }
  }
  mark(8, 25, true);
  const code = codewords(bytes);
  let bit = 0,
    up = true;
  for (let right = 32; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let row = 0; row < 33; row++) {
      const y = up ? 32 - row : row;
      for (let x = right; x >= right - 1; x--)
        if (cells[y][x] === null) {
          const value = (code[Math.floor(bit / 8)] >> (7 - (bit % 8))) & 1;
          mark(x, y, value ^ Number((x + y) % 2 === 0));
          bit++;
        }
    }
    up = !up;
  }
  return cells;
}
export function paintCueCode(ctx, matrix, x, y, moduleSize) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(x, y, 41 * moduleSize, 41 * moduleSize);
  ctx.fillStyle = "#000";
  matrix.forEach((row, j) =>
    row.forEach((on, i) => {
      if (on) ctx.fillRect(x + (i + 4) * moduleSize, y + (j + 4) * moduleSize, moduleSize, moduleSize);
    }),
  );
}
