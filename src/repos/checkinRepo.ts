import { db } from '../db/schema';
import type { Checkin, ISODate } from '../db/types';
import { alive, makeRepo } from './base';

const base = makeRepo<Checkin>(db.checkins);

export const checkinRepo = {
  ...base,

  async byDate(date: ISODate): Promise<Checkin | undefined> {
    return (await db.checkins.where('date').equals(date).toArray()).filter(alive).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  },

  /** Um check-in por dia: atualiza o do dia ou cria. Campo ausente começa em 3. */
  async set(date: ISODate, patch: Partial<Pick<Checkin, 'energy' | 'sleep'>>): Promise<Checkin> {
    const cur = await this.byDate(date);
    if (cur) {
      await base.update(cur.id, patch);
      return { ...cur, ...patch };
    }
    return base.create({ date, energy: patch.energy ?? 3, sleep: patch.sleep ?? 3 });
  },

  async list(): Promise<Checkin[]> {
    return (await base.all()).sort((a, b) => a.date.localeCompare(b.date));
  }
};
