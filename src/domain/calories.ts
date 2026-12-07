import type { Activity, Food, Goal, Sex } from '../db/types';
import { ageAt } from './dates';

export interface BodyData {
  sex: Sex;
  birthDate: string;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: Goal;
}

export const ACTIVITY_FACTOR: Record<Activity, number> = {
  sedentario: 1.2,
  leve: 1.375,
  moderado: 1.55,
  intenso: 1.725,
  muito_intenso: 1.9
};

export const ACTIVITY_LABEL: Record<Activity, string> = {
  sedentario: 'Sedentário',
  leve: 'Leve (1–3x/semana)',
  moderado: 'Moderado (3–5x/semana)',
  intenso: 'Intenso (6–7x/semana)',
  muito_intenso: 'Muito intenso (2x/dia)'
};

export const GOAL_LABEL: Record<Goal, string> = {
  perder: 'Perder peso',
  manter: 'Manter',
  ganhar: 'Ganhar massa'
};

/** TMB por Mifflin-St Jeor. */
export function bmr(p: Pick<BodyData, 'sex' | 'birthDate' | 'heightCm' | 'weightKg'>, ref = new Date()): number {
  const age = ageAt(p.birthDate, ref);
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * age;
  return p.sex === 'M' ? base + 5 : base - 161;
}

export function tdee(p: Pick<BodyData, 'sex' | 'birthDate' | 'heightCm' | 'weightKg' | 'activity'>, ref = new Date()): number {
  return bmr(p, ref) * ACTIVITY_FACTOR[p.activity];
}

/** Meta diária arredondada para o múltiplo de 10 mais próximo. */
export function kcalGoal(p: BodyData, ref = new Date()): number {
  const t = tdee(p, ref);
  const adj = p.goal === 'perder' ? -500 : p.goal === 'ganhar' ? 300 : 0;
  return Math.round((t + adj) / 10) * 10;
}

export function exerciseKcal(met: number, weightKg: number, minutes: number): number {
  return Math.round((met * weightKg * minutes) / 60);
}

export interface Nutrients {
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Regra de três a partir dos valores por 100 g. */
export function itemNutrients(
  food: Pick<Food, 'kcalPer100' | 'proteinPer100' | 'carbPer100' | 'fatPer100'>,
  grams: number
): Nutrients {
  const f = grams / 100;
  return {
    kcal: Math.round(food.kcalPer100 * f),
    protein: r1(food.proteinPer100 * f),
    carb: r1(food.carbPer100 * f),
    fat: r1(food.fatPer100 * f)
  };
}

export function sumNutrients(items: Nutrients[]): Nutrients {
  const t = items.reduce(
    (a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, carb: a.carb + i.carb, fat: a.fat + i.fat }),
    { kcal: 0, protein: 0, carb: 0, fat: 0 }
  );
  return { kcal: Math.round(t.kcal), protein: r1(t.protein), carb: r1(t.carb), fat: r1(t.fat) };
}

export interface DayBalance {
  consumed: number;
  burned: number;
  /** consumido − gasto */
  net: number;
  /** meta − consumido + gasto */
  remaining: number;
}

export function dayBalance(consumed: number, burned: number, goal: number): DayBalance {
  return { consumed, burned, net: consumed - burned, remaining: goal - consumed + burned };
}

/** Metas de macros (g) a partir da meta de kcal: 30% P, 45% C, 25% G. */
export function macroGoals(kcal: number) {
  return {
    protein: Math.round((kcal * 0.3) / 4),
    carb: Math.round((kcal * 0.45) / 4),
    fat: Math.round((kcal * 0.25) / 9)
  };
}
