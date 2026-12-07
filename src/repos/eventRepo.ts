import { db } from '../db/schema';
import type { AgendaEvent } from '../db/types';
import { nextOccurrences, occurrencesBetween } from '../domain/recurrence';
import { makeRepo } from './base';

const base = makeRepo<AgendaEvent>(db.events);

export interface Occurrence {
  event: AgendaEvent;
  at: Date;
}

export const eventRepo = {
  ...base,

  /** Ocorrências (com repetição expandida) em [from, to), em ordem. */
  async occurrences(from: Date, to: Date): Promise<Occurrence[]> {
    const all = await base.all();
    return all
      .flatMap((event) => occurrencesBetween(event, from, to).map((at) => ({ event, at })))
      .sort((a, b) => a.at.getTime() - b.at.getTime());
  },

  /** Próximas `count` ocorrências não concluídas a partir de agora. */
  async upcoming(count = 3, from = new Date()): Promise<Occurrence[]> {
    const all = (await base.all()).filter((e) => !e.done);
    return all
      .flatMap((event) => nextOccurrences(event, from, count).map((at) => ({ event, at })))
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .slice(0, count);
  }
};
