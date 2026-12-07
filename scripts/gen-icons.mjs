// Gera os ícones PNG do Loopy sem dependências: "L" em --on-accent sobre círculo --accent.
// Uso: npm run icons
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(OUT, { recursive: true });

const ACCENT = [0xe2, 0xff, 0x1f];
const DARK = [0x0b, 0x0b, 0x0c];

// ---- PNG encoder (RGBA 8-bit) ----
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

// ---- rasterizador com supersampling 4x4 ----
// layers: [{ test(x,y) => bool, color }], coordenadas normalizadas 0..1, pintadas em ordem.
function render(size, layers) {
  const buf = Buffer.alloc(size * size * 4);
  const S = 4;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const x = (px + (sx + 0.5) / S) / size;
          const y = (py + (sy + 0.5) / S) / size;
          let col = null;
          for (const l of layers) if (l.test(x, y)) col = l.color;
          if (col) { r += col[0]; g += col[1]; b += col[2]; a += 1; }
        }
      }
      const i = (py * size + px) * 4;
      const n = S * S;
      buf[i] = a ? Math.round(r / a) : 0;
      buf[i + 1] = a ? Math.round(g / a) : 0;
      buf[i + 2] = a ? Math.round(b / a) : 0;
      buf[i + 3] = Math.round((a / n) * 255);
    }
  }
  return buf;
}

const circle = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const any = (...fs) => (x, y) => fs.some((f) => f(x, y));
const all = () => true;

// "L" centralizado (ocupa ~46% da altura, dentro da safe zone de ícones maskable)
const L = any(rect(0.37, 0.27, 0.49, 0.73), rect(0.37, 0.61, 0.65, 0.73));
const PLUS = any(rect(0.44, 0.27, 0.56, 0.73), rect(0.27, 0.44, 0.73, 0.56));

function save(name, size, layers) {
  writeFileSync(join(OUT, name), encodePNG(size, render(size, layers)));
  console.log('ok', name);
}

const roundIcon = [{ test: circle(0.5, 0.5, 0.5), color: ACCENT }, { test: L, color: DARK }];
save('icon-192.png', 192, roundIcon);
save('icon-512.png', 512, roundIcon);
save('maskable-512.png', 512, [{ test: all, color: ACCENT }, { test: L, color: DARK }]);
save('apple-touch-icon.png', 180, [{ test: all, color: ACCENT }, { test: L, color: DARK }]);

const plusIcon = [{ test: circle(0.5, 0.5, 0.5), color: ACCENT }, { test: PLUS, color: DARK }];
for (const n of ['meal', 'water', 'workout', 'event']) save(`shortcut-${n}.png`, 96, plusIcon);

writeFileSync(
  join(OUT, 'icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#E2FF1F"/><path d="M37 27h12v34h16v12H37z" fill="#0B0B0C"/></svg>\n`
);
console.log('ok icon.svg');
