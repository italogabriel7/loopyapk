import { db } from '../db/schema';
import type { ISODate, Meal, MealType } from '../db/types';
import { sumNutrients } from '../domain/calories';
import { alive, makeRepo } from './base';

const base = makeRepo<Meal>(db.meals);

export const MEAL_TYPES: MealType[] = ['cafe', 'almoco', 'lanche', 'jantar', 'ceia'];
export const MEAL_LABEL: Record<MealType, string> = {
  cafe: 'Café da manhã',
  almoco: 'Almoço',
  lanche: 'Lanche',
  jantar: 'Jantar',
  ceia: 'Ceia'
};

/** Tipo sugerido pela hora do dia. */
export function mealTypeFor(time: string): MealType {
  const h = Number(time.slice(0, 2));
  if (h < 10) return 'cafe';
  if (h < 15) return 'almoco';
  if (h < 18) return 'lanche';
  if (h < 22) return 'jantar';
  return 'ceia';
}

export const mealTotals = (m: Pick<Meal, 'items'>) => sumNutrients(m.items);

export const mealRepo = {
  ...base,

  async byDate(date: ISODate): Promise<Meal[]> {
    return (await db.meals.where('date').equals(date).toArray()).filter(alive).sort((a, b) => a.time.localeCompare(b.time));
  },

  /** Inclusive nas duas pontas. */
  async between(from: ISODate, to: ISODate): Promise<Meal[]> {
    return (await db.meals.where('date').between(from, to, true, true).toArray()).filter(alive);
  },

  async last(): Promise<Meal | undefined> {
    const all = (await db.meals.toArray()).filter(alive);
    return all.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0];
  },

  /** Copia as refeições de um dia para outro (sem fotos). Devolve quantas copiou. */
  async copyDay(from: ISODate, to: ISODate): Promise<number> {
    const src = await this.byDate(from);
    for (const m of src) {
      await base.create({ date: to, time: m.time, type: m.type, items: m.items, photos: [], note: m.note ?? null });
    }
    return src.length;
  }
};
