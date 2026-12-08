import { db } from '../../db/schema';
import type { Workout } from '../../db/types';
import { alive } from '../../repos/base';

export interface SetPoint {
  date: string;
  weightKg: number;
  reps: number;
}

export type PRType = 'weight' | '1rm';
export interface PRResult {
  isPR: boolean;
  type: PRType | null;
}

/** 1RM estimado (Epley). */
export const epley = (weightKg: number, reps: number) => weightKg * (1 + reps / 30);

/** Séries com peso de um exercício num treino: as da sessão (setLog) ou, nos registros antigos, o peso × reps do item. */
export function setsInWorkout(w: Pick<Workout, 'date' | 'items'>, exerciseId: string): SetPoint[] {
  const out: SetPoint[] = [];
  for (const it of w.items) {
    if (it.exerciseId !== exerciseId) continue;
    if (it.setLog?.length) {
      for (const s of it.setLog) if (s.weightKg && s.reps) out.push({ date: w.date, weightKg: s.weightKg, reps: s.reps });
    } else if (it.weightKg && it.reps) {
      out.push({ date: w.date, weightKg: it.weightKg, reps: it.reps });
    }
  }
  return out;
}

/** Todas as séries registradas de um exercício, em todos os treinos. */
export async function exerciseHistory(exerciseId: string): Promise<SetPoint[]> {
  const all = (await db.workouts.toArray()).filter(alive);
  return all.flatMap((w) => setsInWorkout(w, exerciseId));
}

export function bests(sets: SetPoint[]) {
  let maxWeight = 0;
  let max1rm = 0;
  for (const s of sets) {
    maxWeight = Math.max(maxWeight, s.weightKg);
    max1rm = Math.max(max1rm, epley(s.weightKg, s.reps));
  }
  return { maxWeight, max1rm };
}

/**
 * Compara uma série com o histórico. Sem histórico não é recorde (senão toda primeira série seria).
 * Peso maior que o maior já feito → 'weight'; senão, 1RM estimado maior → '1rm'.
 */
export function evaluatePR(history: SetPoint[], weightKg: number | null, reps: number | null): PRResult {
  if (!weightKg || !reps || weightKg <= 0 || reps <= 0 || history.length === 0) return { isPR: false, type: null };
  const b = bests(history);
  if (weightKg > b.maxWeight) return { isPR: true, type: 'weight' };
  if (epley(weightKg, reps) > b.max1rm + 1e-9) return { isPR: true, type: '1rm' };
  return { isPR: false, type: null };
}

/**
 * Recorde contra o histórico salvo + as séries já feitas nesta sessão (`extra`),
 * para não comemorar duas vezes a mesma marca.
 */
export async function checkPersonalRecord(exerciseId: string, weightKg: number | null, reps: number | null, extra: SetPoint[] = []): Promise<PRResult> {
  return evaluatePR([...(await exerciseHistory(exerciseId)), ...extra], weightKg, reps);
}
