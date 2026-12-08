import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { alive } from '../repos/base';
import { toDay, weekOf } from '../domain/dates';

export type DataSource = 'meals' | 'water' | 'workouts';

const EMPTY: ReadonlySet<string> = new Set();

/** Dias (yyyy-MM-dd) da semana de `date` que têm algum registro nas fontes indicadas. */
export function useDaysWithData(date: Date, sources: DataSource[]): ReadonlySet<string> {
  const week = weekOf(date);
  const from = toDay(week[0]);
  const to = toDay(week[6]);
  return (
    useLiveQuery(async () => {
      const set = new Set<string>();
      for (const s of sources) {
        const rows = await db[s].where('date').between(from, to, true, true).toArray();
        for (const r of rows) if (alive(r)) set.add(r.date);
      }
      return set as ReadonlySet<string>;
    }, [from, to, sources.join()]) ?? EMPTY
  );
}
