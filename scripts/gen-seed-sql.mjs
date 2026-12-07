// Gera supabase/seed.sql a partir de src/db/seedData.ts (fonte única).
// Requer Node 22.18+/23.6+ (lê .ts com type stripping). Uso: npm run seed:sql
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_EXERCISES, SEED_FOODS } from '../src/db/seedData.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const q = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const n = (v) => (v == null ? 'null' : String(v));

const foods = SEED_FOODS.map(
  (f) =>
    `  (${q(f.id)}, null, ${q(f.name)}, ${n(f.kcalPer100)}, ${n(f.proteinPer100)}, ${n(f.carbPer100)}, ${n(f.fatPer100)}, ${q(f.portionName)}, ${n(f.portionGrams)}, false, '2026-01-01T00:00:00Z')`
).join(',\n');

const exercises = SEED_EXERCISES.map(
  (e) => `  (${q(e.id)}, null, ${q(e.name)}, ${q(e.category)}, ${n(e.met)}, '2026-01-01T00:00:00Z')`
).join(',\n');

const sql = `-- GERADO por scripts/gen-seed-sql.mjs a partir de src/db/seedData.ts. Não edite à mão.
-- Dados globais (user_id = null): visíveis para todos, só leitura pelo app.

insert into public.foods
  (id, user_id, name, kcal_per_100, protein_per_100, carb_per_100, fat_per_100, portion_name, portion_grams, is_custom, updated_at)
values
${foods}
on conflict (id) do update set
  name = excluded.name,
  kcal_per_100 = excluded.kcal_per_100,
  protein_per_100 = excluded.protein_per_100,
  carb_per_100 = excluded.carb_per_100,
  fat_per_100 = excluded.fat_per_100,
  portion_name = excluded.portion_name,
  portion_grams = excluded.portion_grams,
  updated_at = excluded.updated_at;

insert into public.exercises (id, user_id, name, category, met, updated_at)
values
${exercises}
on conflict (id) do update set
  name = excluded.name,
  category = excluded.category,
  met = excluded.met,
  updated_at = excluded.updated_at;
`;

writeFileSync(join(root, 'supabase', 'seed.sql'), sql);
console.log(`seed.sql: ${SEED_FOODS.length} alimentos, ${SEED_EXERCISES.length} exercícios`);
