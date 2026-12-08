import type { Meal, WaterEntry, Workout } from '../db/types';

export interface MonthStats {
  month: string; // yyyy-MM
  workouts: number;
  workoutMinutes: number;
  waterLiters: number;
  topMeal: { name: string; times: number } | null;
  /** Maior peso levantado no mês que bateu o recorde de até então (ou o maior do mês, se não houve recorde). */
  topLift: { exercise: string; weightKg: number; isPR: boolean } | null;
}

const setsOf = (it: Workout['items'][number]) =>
  it.setLog?.length
    ? it.setLog.filter((s) => s.weightKg && s.reps).map((s) => s.weightKg as number)
    : it.weightKg && it.reps
      ? [it.weightKg]
      : [];

/**
 * Números da retrospectiva de um mês. `allWorkouts` traz o histórico inteiro (para saber o que era recorde).
 */
export function monthStats(month: string, meals: Meal[], water: WaterEntry[], allWorkouts: Workout[]): MonthStats {
  const inMonth = (d: string) => d.startsWith(month);
  const ws = allWorkouts.filter((w) => inMonth(w.date));
  const freq = new Map<string, number>();
  for (const m of meals.filter((x) => inMonth(x.date))) {
    for (const it of m.items) freq.set(it.name, (freq.get(it.name) ?? 0) + 1);
  }
  const top = [...freq].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];

  const best = new Map<string, number>();
  let pr: MonthStats['topLift'] = null;
  let heaviest: MonthStats['topLift'] = null;
  for (const w of [...allWorkouts].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const it of w.items) {
      for (const kg of setsOf(it)) {
        const prev = best.get(it.name);
        if (inMonth(w.date)) {
          if (prev !== undefined && kg > prev && (!pr || kg > pr.weightKg)) pr = { exercise: it.name, weightKg: kg, isPR: true };
          if (!heaviest || kg > heaviest.weightKg) heaviest = { exercise: it.name, weightKg: kg, isPR: false };
        }
        if (prev === undefined || kg > prev) best.set(it.name, kg);
      }
    }
  }

  return {
    month,
    workouts: ws.length,
    workoutMinutes: Math.round(ws.reduce((s, w) => s + w.items.reduce((a, i) => a + (i.minutes || 0), 0), 0)),
    waterLiters: Math.round(water.filter((x) => inMonth(x.date)).reduce((s, x) => s + x.ml, 0) / 100) / 10,
    topMeal: top ? { name: top[0], times: top[1] } : null,
    topLift: pr ?? heaviest
  };
}
