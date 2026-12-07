import type { Transaction } from 'dexie';
import type { Exercise, Food } from './types';
import { SEED_EXERCISES, SEED_FOODS } from './seedData';

/** Mesmo carimbo do supabase/seed.sql: o pull não vê diferença e não duplica. */
const SEED_TS = '2026-01-01T00:00:00.000Z';

export const seedFoods = (): Food[] =>
  SEED_FOODS.map((f) => ({
    ...f,
    portionName: f.portionName ?? null,
    portionGrams: f.portionGrams ?? null,
    barcode: null,
    isCustom: false,
    userId: null,
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
    deletedAt: null,
    dirty: 0
  }));

export const seedExercises = (): Exercise[] =>
  SEED_EXERCISES.map((e) => ({
    ...e,
    userId: null,
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
    deletedAt: null,
    dirty: 0
  }));

/** Chamado no evento "populate" do Dexie (primeira abertura, inclusive offline). */
export async function seedInto(tx: Transaction) {
  await tx.table('foods').bulkPut(seedFoods());
  await tx.table('exercises').bulkPut(seedExercises());
}
