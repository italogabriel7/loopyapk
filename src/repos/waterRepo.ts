import { db } from '../db/schema';
import type { ISODate, WaterEntry } from '../db/types';
import { nowTime, today } from '../domain/dates';
import { alive, makeRepo } from './base';

const base = makeRepo<WaterEntry>(db.water);

export const waterRepo = {
  ...base,

  async byDate(date: ISODate): Promise<WaterEntry[]> {
    return (await db.water.where('date').equals(date).toArray()).filter(alive).sort((a, b) => a.time.localeCompare(b.time));
  },

  async totalByDate(date: ISODate): Promise<number> {
    return (await this.byDate(date)).reduce((s, w) => s + w.ml, 0);
  },

  /** Registro rápido de um copo (hora = agora se for hoje). */
  add(ml: number, date: ISODate = today()) {
    return base.create({ date, time: date === today() ? nowTime() : '12:00', ml });
  }
};
