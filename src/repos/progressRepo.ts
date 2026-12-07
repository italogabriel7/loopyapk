import { db } from '../db/schema';
import type { Measurement } from '../db/types';
import { alive, makeRepo } from './base';

const base = makeRepo<Measurement>(db.measurements);

export const MEASURE_FIELDS = [
  { key: 'weightKg', label: 'Peso', unit: 'kg' },
  { key: 'waistCm', label: 'Cintura', unit: 'cm' },
  { key: 'hipCm', label: 'Quadril', unit: 'cm' },
  { key: 'chestCm', label: 'Peito', unit: 'cm' },
  { key: 'armCm', label: 'Braço', unit: 'cm' },
  { key: 'thighCm', label: 'Coxa', unit: 'cm' },
  { key: 'bodyFatPct', label: 'Gordura', unit: '%' }
] as const;
export type MeasureKey = (typeof MEASURE_FIELDS)[number]['key'];

export const progressRepo = {
  ...base,

  /** Em ordem cronológica. */
  async list(): Promise<Measurement[]> {
    return (await db.measurements.orderBy('date').toArray()).filter(alive);
  },

  /** Primeiro e último valor registrados de um campo (para a variação). */
  async firstLast(key: MeasureKey): Promise<{ first?: number; last?: number }> {
    const vals = (await this.list()).map((m) => m[key]).filter((v): v is number => typeof v === 'number');
    return { first: vals[0], last: vals[vals.length - 1] };
  }
};
