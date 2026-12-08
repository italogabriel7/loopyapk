import { db } from '../db/schema';
import type { ISODate } from '../db/types';
import { anyGoalMet, type DayFacts } from '../domain/streak';
import { alive } from './base';

/** Fatos por dia (água, treinos, hábitos) em [from, to]. */
export async function dayFacts(from: ISODate, to: ISODate, waterGoal: number): Promise<Map<ISODate, DayFacts>> {
  const map = new Map<ISODate, DayFacts>();
  const get = (d: ISODate) => {
    let f = map.get(d);
    if (!f) map.set(d, (f = { waterMl: 0, waterGoal, workouts: 0, habitsDone: 0 }));
    return f;
  };
  for (const w of (await db.water.where('date').between(from, to, true, true).toArray()).filter(alive)) get(w.date).waterMl += w.ml;
  for (const w of (await db.workouts.where('date').between(from, to, true, true).toArray()).filter(alive)) get(w.date).workouts += 1;
  const seen = new Set<string>();
  for (const l of (await db.habitLogs.where('date').between(from, to, true, true).toArray()).filter(alive)) {
    if (seen.has(l.habitId + l.date)) continue;
    seen.add(l.habitId + l.date);
    get(l.date).habitsDone += 1;
  }
  return map;
}

/** Dias com pelo menos uma meta batida. */
export async function goalDays(from: ISODate, to: ISODate, waterGoal: number): Promise<Set<ISODate>> {
  const facts = await dayFacts(from, to, waterGoal);
  return new Set([...facts].filter(([, f]) => anyGoalMet(f)).map(([d]) => d));
}
