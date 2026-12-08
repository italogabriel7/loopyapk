import { db } from '../db/schema';
import type { Habit, HabitLog, ISODate } from '../db/types';
import { alive, makeRepo } from './base';

const base = makeRepo<Habit>(db.habits);
const logs = makeRepo<HabitLog>(db.habitLogs);

export const habitRepo = {
  ...base,

  /** Ativos (não arquivados), por ordem de criação. */
  async active(): Promise<Habit[]> {
    return (await base.all()).filter((h) => !h.archived).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },

  async isDone(habitId: string, date: ISODate): Promise<boolean> {
    return (await db.habitLogs.where('[habitId+date]').equals([habitId, date]).toArray()).some(alive);
  },

  /**
   * Marca/desmarca. Reaproveita a linha do dia (desmarcar = soft delete; marcar de novo = restaurar),
   * para não acumular linhas nem conflitar entre aparelhos. Devolve o novo estado.
   */
  async toggle(habitId: string, date: ISODate, on?: boolean): Promise<boolean> {
    const rows = await db.habitLogs.where('[habitId+date]').equals([habitId, date]).toArray();
    const live = rows.filter(alive);
    const want = on ?? live.length === 0;
    if (want && !live.length) {
      if (rows[0]) await logs.restore(rows[0].id);
      else await logs.create({ habitId, date });
    } else if (!want) {
      for (const r of live) await logs.remove(r.id);
    }
    return want;
  },

  /** Checks vivos em [from, to] (inclusive), sem duplicar hábito+dia. */
  async logsBetween(from: ISODate, to: ISODate): Promise<HabitLog[]> {
    const rows = (await db.habitLogs.where('date').between(from, to, true, true).toArray()).filter(alive);
    const seen = new Set<string>();
    return rows.filter((r) => {
      const k = `${r.habitId}|${r.date}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
};

export const habitLogRepo = logs;
