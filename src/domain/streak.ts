import type { ISODate } from '../db/types';
import { shiftDay } from './dates';

/** O que conta como "meta do dia batida". */
export interface DayFacts {
  waterMl: number;
  waterGoal: number;
  workouts: number;
  habitsDone: number;
}

/** Pelo menos uma meta: água ≥ meta, algum treino registrado ou algum hábito marcado. */
export const anyGoalMet = (d: DayFacts) => (d.waterGoal > 0 && d.waterMl >= d.waterGoal) || d.workouts > 0 || d.habitsDone > 0;

/**
 * Dias seguidos com meta batida, terminando hoje. Se hoje ainda não bateu,
 * a sequência de ontem continua valendo (o dia não acabou).
 */
export function currentStreak(daysMet: Set<ISODate>, today: ISODate): number {
  let day = daysMet.has(today) ? today : shiftDay(today, -1);
  let n = 0;
  while (daysMet.has(day)) {
    n++;
    day = shiftDay(day, -1);
  }
  return n;
}

/** Maior sequência no conjunto. */
export function bestStreak(daysMet: Set<ISODate>): number {
  let best = 0;
  for (const d of daysMet) {
    if (daysMet.has(shiftDay(d, -1))) continue; // só começa a contar no 1º dia de cada sequência
    let n = 1;
    let cur = shiftDay(d, 1);
    while (daysMet.has(cur)) {
      n++;
      cur = shiftDay(cur, 1);
    }
    best = Math.max(best, n);
  }
  return best;
}

/** Marcos que geram comemoração. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];

/** Estágio do mascote pela sequência: 0 · 1 (≥7) · 2 (≥30) · 3 (≥100). */
export const mascotStage = (streak: number): 0 | 1 | 2 | 3 => (streak >= 100 ? 3 : streak >= 30 ? 2 : streak >= 7 ? 1 : 0);
