import type { ISODate } from '../db/types';
import { anyGoalMet, type DayFacts } from './streak';

export type ChallengeGoal = 'treinos' | 'agua_dias' | 'dias_meta';

export const GOAL_LABEL: Record<ChallengeGoal, { title: string; unit: string }> = {
  treinos: { title: 'Treinos', unit: 'treinos' },
  agua_dias: { title: 'Dias com a meta de água', unit: 'dias' },
  dias_meta: { title: 'Dias com alguma meta batida', unit: 'dias' }
};

/** Progresso de uma pessoa no período [from, to], a partir dos fatos por dia dela. */
export function challengeProgress(goal: ChallengeGoal, facts: Map<ISODate, DayFacts>, from: ISODate, to: ISODate): number {
  let n = 0;
  for (const [d, f] of facts) {
    if (d < from || d > to) continue;
    if (goal === 'treinos') n += f.workouts;
    else if (goal === 'agua_dias') n += f.waterGoal > 0 && f.waterMl >= f.waterGoal ? 1 : 0;
    else n += anyGoalMet(f) ? 1 : 0;
  }
  return n;
}
