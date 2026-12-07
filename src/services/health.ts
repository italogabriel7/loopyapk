import { db } from '../db/schema';
import type { ISODate } from '../db/types';

/**
 * Fonte de dados de saúde (passos). No app Flutter vinha do Health Connect;
 * na web não existe API para isso, então a única implementação é a manual.
 * Se um dia houver um app nativo (TWA + Health Connect), basta outra implementação desta interface.
 */
export interface HealthSource {
  readonly name: string;
  readonly canWrite: boolean;
  isAvailable(): Promise<boolean>;
  getSteps(day: ISODate): Promise<number | null>;
  setSteps(day: ISODate, steps: number | null): Promise<void>;
}

/** Passos digitados à mão, guardados no aparelho. */
export class ManualHealthSource implements HealthSource {
  readonly name = 'Manual';
  readonly canWrite = true;
  async isAvailable() {
    return true;
  }
  async getSteps(day: ISODate) {
    const row = await db.settings.get(`steps:${day}`);
    return typeof row?.value === 'number' ? row.value : null;
  }
  async setSteps(day: ISODate, steps: number | null) {
    if (steps == null) await db.settings.delete(`steps:${day}`);
    else await db.settings.put({ key: `steps:${day}`, value: Math.round(steps) });
  }
}

export const health: HealthSource = new ManualHealthSource();
export const STEPS_GOAL = 8000;
