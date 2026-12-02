// Generates the app icons into public/ (no image deps): `node scripts/icons.mjs`
import fs from 'node:fs';
import zlib from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const clamp = (v) => Math.max(0, Math.min(1, v));
// Distance from p to segment ab.
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function roundRectDist(px, py, size, r) {
  const qx = Math.abs(px - size / 2) - (size / 2 - r);
  const qy = Math.abs(py - size / 2) - (size / 2 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Blue tile with a white stopwatch. `full` = edge-to-edge (maskable / iOS), smaller glyph. */
function icon(size, full) {
  const out = Buffer.alloc(size * size * 4);
  const s = full ? size * 0.74 : size;
  const cx = size / 2, cy = (size - s) / 2 + s * 0.53, R = s * 0.27, w = s * 0.075, hw = s * 0.065;
  const top = (size - s) / 2 + s * 0.17;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const px = x + 0.5, py = y + 0.5;
      const bgA = full ? 1 : clamp(0.5 - roundRectDist(px, py, size, size * 0.22));
      const t = y / size; // vertical gradient #2f8cff → #0062d6
      let r = 0x2f + (0x00 - 0x2f) * t, g = 0x8c + (0x62 - 0x8c) * t, b = 0xff + (0xd6 - 0xff) * t;
      const d = Math.min(
        Math.abs(Math.hypot(px - cx, py - cy) - R) - w / 2,
        segDist(px, py, cx - s * 0.06, top, cx + s * 0.06, top) - w / 2,
        segDist(px, py, cx, cy, cx, cy - R * 0.55) - hw / 2,
        segDist(px, py, cx, cy, cx + R * 0.42, cy + R * 0.25) - hw / 2,
      );
      const fg = clamp(0.5 - d);
      r += (255 - r) * fg; g += (255 - g) * fg; b += (255 - b) * fg;
      const i = (y * size + x) * 4;
      out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = Math.round(bgA * 255);
    }
  return png(size, out);
}

fs.mkdirSync('public', { recursive: true });
for (const [name, size, full] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true], ['apple-touch-icon.png', 180, true]])
  fs.writeFileSync(`public/${name}`, icon(size, full));
console.log('icons written to public/');
