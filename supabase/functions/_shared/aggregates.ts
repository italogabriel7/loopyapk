// Consultas agregadas FIXAS sobre os dados do usuário. Nada de SQL livre:
// cada consulta lê colunas conhecidas, com o cliente do usuário (RLS) e filtro por user_id.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { weekStart } from './time.ts';

export const QUERIES = ['nutricao', 'agua', 'treinos', 'recordes', 'peso'] as const;
export type QueryId = (typeof QUERIES)[number];

interface MealItem { name?: string; kcal?: number; protein?: number; carb?: number; fat?: number }
interface SetLog { weightKg?: number | null; reps?: number | null }
interface WorkoutItem { exerciseId?: string; name?: string; minutes?: number; kcal?: number; weightKg?: number | null; reps?: number | null; setLog?: SetLog[] | null }

const r1 = (n: number) => Math.round(n * 10) / 10;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export interface Range { from: string; to: string }

async function nutricao(db: SupabaseClient, uid: string, r: Range) {
  const meals = await rows<{ date: string; items: MealItem[] }>(
    db.from('meals').select('date, items').eq('user_id', uid).is('deleted_at', null).gte('date', r.from).lte('date', r.to)
  );
  const byDay = new Map<string, { kcal: number; p: number; c: number; g: number }>();
  const freq = new Map<string, number>();
  for (const m of meals) {
    const d = byDay.get(m.date) ?? { kcal: 0, p: 0, c: 0, g: 0 };
    for (const it of m.items ?? []) {
      d.kcal += num(it.kcal); d.p += num(it.protein); d.c += num(it.carb); d.g += num(it.fat);
      if (it.name) freq.set(it.name, (freq.get(it.name) ?? 0) + 1);
    }
    byDay.set(m.date, d);
  }
  const days = [...byDay].sort(([a], [b]) => a.localeCompare(b));
  const n = days.length || 1;
  const tot = { kcal: sum(days.map(([, d]) => d.kcal)), p: sum(days.map(([, d]) => d.p)), c: sum(days.map(([, d]) => d.c)), g: sum(days.map(([, d]) => d.g)) };
  return {
    dias_com_registro: days.length,
    total: { kcal: Math.round(tot.kcal), proteina_g: r1(tot.p), carbo_g: r1(tot.c), gordura_g: r1(tot.g) },
    media_por_dia_com_registro: { kcal: Math.round(tot.kcal / n), proteina_g: r1(tot.p / n), carbo_g: r1(tot.c / n), gordura_g: r1(tot.g / n) },
    por_dia: days.map(([data, d]) => ({ data, kcal: Math.round(d.kcal), proteina_g: r1(d.p), carbo_g: r1(d.c), gordura_g: r1(d.g) })),
    alimentos_mais_registrados: [...freq].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([nome, vezes]) => ({ nome, vezes }))
  };
}

async function agua(db: SupabaseClient, uid: string, r: Range, metaMl: number | null) {
  const list = await rows<{ date: string; ml: number }>(
    db.from('water_entries').select('date, ml').eq('user_id', uid).is('deleted_at', null).gte('date', r.from).lte('date', r.to)
  );
  const byDay = new Map<string, number>();
  for (const w of list) byDay.set(w.date, (byDay.get(w.date) ?? 0) + num(w.ml));
  const days = [...byDay].sort(([a], [b]) => a.localeCompare(b));
  const total = sum(days.map(([, v]) => v));
  return {
    dias_com_registro: days.length,
    total_ml: total,
    media_ml_por_dia_com_registro: days.length ? Math.round(total / days.length) : 0,
    meta_diaria_ml: metaMl,
    dias_meta_batida: metaMl ? days.filter(([, v]) => v >= metaMl).length : null,
    por_dia: days.map(([data, ml]) => ({ data, ml }))
  };
}

const setsOf = (it: WorkoutItem): { w: number; reps: number }[] =>
  it.setLog?.length
    ? it.setLog.filter((s) => s.weightKg && s.reps).map((s) => ({ w: num(s.weightKg), reps: num(s.reps) }))
    : it.weightKg && it.reps
      ? [{ w: num(it.weightKg), reps: num(it.reps) }]
      : [];

async function treinos(db: SupabaseClient, uid: string, r: Range) {
  const list = await rows<{ date: string; items: WorkoutItem[] }>(
    db.from('workouts').select('date, items').eq('user_id', uid).is('deleted_at', null).gte('date', r.from).lte('date', r.to)
  );
  const weeks = new Map<string, { treinos: number; minutos: number; kcal: number; volume: number }>();
  const freq = new Map<string, number>();
  for (const w of list) {
    const k = weekStart(w.date);
    const acc = weeks.get(k) ?? { treinos: 0, minutos: 0, kcal: 0, volume: 0 };
    acc.treinos += 1;
    for (const it of w.items ?? []) {
      acc.minutos += num(it.minutes);
      acc.kcal += num(it.kcal);
      acc.volume += sum(setsOf(it).map((s) => s.w * s.reps));
      if (it.name) freq.set(it.name, (freq.get(it.name) ?? 0) + 1);
    }
    weeks.set(k, acc);
  }
  const ws = [...weeks].sort(([a], [b]) => a.localeCompare(b));
  return {
    treinos: list.length,
    dias_treinados: new Set(list.map((w) => w.date)).size,
    minutos: Math.round(sum(ws.map(([, v]) => v.minutos))),
    kcal_gastas: Math.round(sum(ws.map(([, v]) => v.kcal))),
    volume_kg: Math.round(sum(ws.map(([, v]) => v.volume))),
    por_semana: ws.map(([semana_inicio, v]) => ({ semana_inicio, treinos: v.treinos, minutos: Math.round(v.minutos), volume_kg: Math.round(v.volume) })),
    exercicios_mais_feitos: [...freq].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([nome, vezes]) => ({ nome, vezes }))
  };
}

/** Recordes de todo o histórico e quais foram batidos dentro do período. */
async function recordes(db: SupabaseClient, uid: string, r: Range) {
  const list = await rows<{ date: string; items: WorkoutItem[] }>(
    db.from('workouts').select('date, items').eq('user_id', uid).is('deleted_at', null).order('date')
  );
  const best = new Map<string, { peso: number; data: string; rm: number; rmData: string }>();
  const novos: { exercicio: string; peso_kg: number; reps: number; data: string }[] = [];
  for (const w of list) {
    for (const it of w.items ?? []) {
      const name = it.name ?? 'Exercício';
      for (const s of setsOf(it)) {
        const b = best.get(name);
        const rm = s.w * (1 + s.reps / 30);
        if (b && s.w > b.peso && w.date >= r.from && w.date <= r.to) novos.push({ exercicio: name, peso_kg: s.w, reps: s.reps, data: w.date });
        if (!b) best.set(name, { peso: s.w, data: w.date, rm, rmData: w.date });
        else {
          if (s.w > b.peso) Object.assign(b, { peso: s.w, data: w.date });
          if (rm > b.rm) Object.assign(b, { rm, rmData: w.date });
        }
      }
    }
  }
  return {
    melhores: [...best]
      .sort((a, b) => b[1].peso - a[1].peso)
      .slice(0, 15)
      .map(([exercicio, b]) => ({ exercicio, maior_peso_kg: b.peso, data: b.data, melhor_1rm_estimado_kg: r1(b.rm) })),
    recordes_de_peso_no_periodo: novos
  };
}

async function peso(db: SupabaseClient, uid: string, r: Range) {
  const list = await rows<{ date: string; weight_kg: number | null }>(
    db.from('measurements').select('date, weight_kg').eq('user_id', uid).is('deleted_at', null).not('weight_kg', 'is', null)
      .gte('date', r.from).lte('date', r.to).order('date')
  );
  const ws = list.map((m) => ({ data: m.date, kg: num(m.weight_kg) }));
  return {
    registros: ws.length,
    media_kg: ws.length ? r1(sum(ws.map((w) => w.kg)) / ws.length) : null,
    primeiro: ws[0] ?? null,
    ultimo: ws[ws.length - 1] ?? null,
    variacao_kg: ws.length > 1 ? r1(ws[ws.length - 1].kg - ws[0].kg) : null,
    por_dia: ws
  };
}

/** Roda as consultas pedidas e devolve um objeto pronto para mandar ao modelo. */
export async function runQueries(db: SupabaseClient, uid: string, r: Range, ids: QueryId[]) {
  const { data: profile } = await db.from('profiles').select('kcal_goal, water_goal_ml').eq('id', uid).maybeSingle();
  const out: Record<string, unknown> = {
    periodo: { de: r.from, ate: r.to },
    metas: { kcal_diaria: profile?.kcal_goal ?? null, agua_diaria_ml: profile?.water_goal_ml ?? null }
  };
  const set = new Set(ids);
  if (set.has('nutricao')) out.nutricao = await nutricao(db, uid, r);
  if (set.has('agua')) out.agua = await agua(db, uid, r, profile?.water_goal_ml ?? null);
  if (set.has('treinos')) out.treinos = await treinos(db, uid, r);
  if (set.has('recordes')) out.recordes = await recordes(db, uid, r);
  if (set.has('peso')) out.peso = await peso(db, uid, r);
  return out;
}
