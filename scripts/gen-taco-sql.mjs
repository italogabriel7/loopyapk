// Gera supabase/seed/taco.sql a partir de supabase/seed/taco.csv (Tabela TACO, 4ª ed.).
// Uso: npm run seed:taco [-- caminho/do.csv]
//
// Tolerante ao formato: separador , ou ; (detectado), decimais com vírgula, "Tr"/"NA"/"*"/vazio → 0,
// cabeçalhos em português com ou sem acento. Colunas reconhecidas:
//   id / número / código · nome / alimento / descrição · energia (kcal) · proteína · carboidrato · lipídeos / gordura
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

const src = resolve(process.argv[2] ?? 'supabase/seed/taco.csv');
const out = resolve('supabase/seed/taco.sql');

let text;
try {
  text = readFileSync(src, 'utf8').replace(/^﻿/, '');
} catch {
  console.error(`Arquivo não encontrado: ${src}\nColoque o CSV da TACO em supabase/seed/taco.csv.`);
  process.exit(1);
}

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Divide uma linha CSV respeitando aspas. */
function splitLine(line, sep) {
  const cells = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (c === sep && !q) { cells.push(cur); cur = ''; } else cur += c;
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}

export function parseNum(v) {
  const s = String(v ?? '').trim();
  if (!s || /^(tr|na|nd|\*|-|–)$/i.test(s)) return 0;
  const n = Number(s.replace(/\./g, (m, i, all) => (all.includes(',') ? '' : m)).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

const lines = text.split(/\r?\n/).filter((l) => l.trim());
const sep = (lines[0].match(/;/g) ?? []).length > (lines[0].match(/,/g) ?? []).length ? ';' : ',';
const header = splitLine(lines[0], sep).map(norm);

const find = (...tests) => header.findIndex((h) => tests.some((t) => (typeof t === 'string' ? h === t : t.test(h))));
const col = {
  id: find('id', 'numero', 'numero do alimento', 'codigo', /^n[º°o]?\.?$/),
  name: find('nome', 'alimento', 'descricao', 'descricao dos alimentos', /descri/),
  kcal: find(/energia.*kcal/, 'kcal', 'energia', /calori/),
  protein: find(/^proteina/),
  carbs: find(/^carboidrato/),
  fat: find(/^lipid/, /^gordura/)
};
const missing = Object.entries(col).filter(([k, i]) => i < 0 && k !== 'id').map(([k]) => k);
if (missing.length) {
  console.error(`Colunas não encontradas: ${missing.join(', ')}\nCabeçalho lido: ${header.join(' | ')}`);
  process.exit(1);
}

const esc = (s) => `'${s.replace(/'/g, "''")}'`;
const rows = [];
const seen = new Set();
for (const [i, line] of lines.slice(1).entries()) {
  const c = splitLine(line, sep);
  const name = (c[col.name] ?? '').replace(/\s+/g, ' ').trim();
  if (!name) continue;
  const id = col.id >= 0 && /^\d+$/.test(c[col.id] ?? '') ? Number(c[col.id]) : i + 1;
  if (seen.has(id)) continue;
  seen.add(id);
  const v = [parseNum(c[col.kcal]), parseNum(c[col.protein]), parseNum(c[col.carbs]), parseNum(c[col.fat])];
  rows.push(`(${id}, ${esc(name)}, ${v.join(', ')})`);
}
if (!rows.length) {
  console.error('Nenhuma linha válida no CSV.');
  process.exit(1);
}

const sql = `-- Gerado por scripts/gen-taco-sql.mjs a partir de ${basename(src)}. Não edite à mão.
-- Rode depois das migrações (precisa da tabela public.taco_foods, migração 0007).
begin;
insert into public.taco_foods (id, name, kcal_100g, protein_100g, carbs_100g, fat_100g) values
${rows.join(',\n')}
on conflict (id) do update set
  name = excluded.name, kcal_100g = excluded.kcal_100g, protein_100g = excluded.protein_100g,
  carbs_100g = excluded.carbs_100g, fat_100g = excluded.fat_100g;
commit;
`;
writeFileSync(out, sql);
console.log(`${rows.length} alimentos → ${out}`);
