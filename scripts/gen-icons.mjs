// Gera os ícones do PWA e os recortes provisórios do mascote a partir das artes em design/brand/.
// Uso: npm run icons   (precisa do sharp, que é devDependency)
//
// ÍCONE PROVISÓRIO: a fonte (design/brand/icone-mascote.png) é um conceito raster. Quando chegar o
// ícone definitivo, troque o arquivo e rode de novo.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ICON_SRC = join(ROOT, 'design/brand/icone-mascote.png');
const SHEET_SRC = join(ROOT, 'design/brand/mascote-original.png');
const ICONS = join(ROOT, 'public/icons');
const MASCOT = join(ROOT, 'public/mascot/provisorio');
mkdirSync(ICONS, { recursive: true });
mkdirSync(MASCOT, { recursive: true });

const BG = '#0B0B10';
const PURPLE = '#7C4DEB';

/** Limites do squircle roxo (tudo fora dele é preto na arte). */
async function squircleBounds() {
  const { data, info } = await sharp(ICON_SRC).raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => {
    const i = (y * info.width + x) * info.channels;
    return data[i] + data[i + 1] + data[i + 2];
  };
  const mx = Math.floor(info.width / 2);
  const my = Math.floor(info.height / 2);
  let l = 0, r = info.width - 1, t = 0, b = info.height - 1;
  while (px(l, my) < 60) l++;
  while (px(r, my) < 60) r--;
  while (px(mx, t) < 60) t++;
  while (px(mx, b) < 60) b--;
  let d = 0;
  while (px(l + d, t + d) < 60) d++;
  return { l, t, w: r - l + 1, h: b - t + 1, diag: d };
}

/** Squircle recortado com cantos transparentes (sem as bordas pretas). */
async function squircle() {
  const { l, t, w, h, diag } = await squircleBounds();
  const size = Math.max(w, h);
  const radius = Math.round(diag / (1 - Math.SQRT1_2)); // raio equivalente medido na diagonal
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`);
  const cropped = await sharp(ICON_SRC)
    .extract({ left: l, top: t, width: w, height: h })
    .resize(size, size, { fit: 'fill' })
    .png()
    .toBuffer();
  return sharp(cropped).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
}

/** Recorte "cheio" (só roxo, sem canto nenhum), para quem já aplica a própria máscara (iOS). */
async function fullBleed() {
  const { l, t, w, h, diag } = await squircleBounds();
  const inset = diag + 12;
  const side = Math.min(w, h) - inset * 2;
  return sharp(ICON_SRC).extract({ left: l + inset, top: t + inset, width: side, height: side }).png().toBuffer();
}

const sq = await squircle();
const full = await fullBleed();

const out = async (buf, name, size) => {
  await sharp(buf).resize(size, size).png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 }).toFile(join(ICONS, name));
  console.log('ok', `icons/${name}`);
};

// "any": squircle com cantos transparentes
await out(sq, 'icon-192.png', 192);
await out(sq, 'icon-512.png', 512);
await out(sq, 'favicon-32.png', 32);
// iOS arredonda sozinho e não aceita transparência: recorte cheio
await sharp(full).resize(180, 180).flatten({ background: PURPLE }).png({ palette: true, quality: 90, effort: 10 }).toFile(join(ICONS, 'apple-touch-icon.png'));
console.log('ok', 'icons/apple-touch-icon.png');
// maskable: conteúdo dentro de 80% do centro, fundo #0B0B10
{
  const inner = await sharp(sq).resize(410, 410).png().toBuffer();
  await sharp({ create: { width: 512, height: 512, channels: 4, background: BG } })
    .composite([{ input: inner, left: 51, top: 51 }])
    .png({ palette: true, quality: 90, effort: 10 })
    .toFile(join(ICONS, 'maskable-512.png'));
  console.log('ok', 'icons/maskable-512.png');
}

// favicon vetorial: o símbolo de infinito (legível em 16px)
writeFileSync(
  join(ICONS, 'icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#8B5CF6"/><stop offset="1" stop-color="#C4B5FD"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="${BG}"/><path d="M32 32C28.5 26.5 25 23 20 23a9 9 0 0 0 0 18c5 0 8.5-3.5 12-9s7-9 12-9a9 9 0 0 1 0 18c-5 0-8.5-3.5-12-9Z" fill="none" stroke="url(#g)" stroke-width="5.5" stroke-linejoin="round"/></svg>\n`
);
console.log('ok', 'icons/icon.svg');

// Atalhos do manifest (96px): ícone lucide em lilás sobre quadrado escuro
const SHORTCUTS = {
  'shortcut-meal.png': ['M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2', 'M7 2v20', 'M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7'],
  'shortcut-water.png': ['M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z'],
  'shortcut-workout.png': ['M14.4 14.4 9.6 9.6', 'M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z', 'm21.5 21.5-1.4-1.4', 'M3.9 3.9 2.5 2.5', 'M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z'],
  'shortcut-event.png': ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M8 14h.01', 'M12 14h.01', 'M16 14h.01', 'M8 18h.01', 'M12 18h.01', 'M16 18h.01']
};
for (const [name, paths] of Object.entries(SHORTCUTS)) {
  const extra = name === 'shortcut-event.png' ? '<rect width="18" height="18" x="3" y="4" rx="2"/>' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="24" fill="#1B1927"/><g transform="translate(24 24) scale(2)" fill="none" stroke="#A78BFA" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${extra}${paths.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(join(ICONS, name));
  console.log('ok', `icons/${name}`);
}

// ---- Mascote: recortes PROVISÓRIOS (só boas-vindas e cabeçalho do Início) ----
// Herói das boas-vindas: o ícone 3D (mascote inteiro sobre o squircle roxo), 220px @2x.
await sharp(sq).resize(440, 440).webp({ quality: 88 }).toFile(join(MASCOT, 'hero.webp'));
console.log('ok', 'mascot/provisorio/hero.webp');
// Rostos "Feliz" e "Sonolento" da folha do personagem, para o cabeçalho (72px @2x).
const FACES = { 'rosto-feliz.webp': 699, 'rosto-sonolento.webp': 921 };
for (const [name, left] of Object.entries(FACES)) {
  await sharp(SHEET_SRC).extract({ left, top: 541, width: 98, height: 98 }).resize(160, 160, { kernel: 'lanczos3' }).webp({ quality: 90 }).toFile(join(MASCOT, name));
  console.log('ok', `mascot/provisorio/${name}`);
}
