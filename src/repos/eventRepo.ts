import { db } from '../db/schema';
import type { AgendaEvent } from '../db/types';
import type { IcsEvent } from '../lib/agenda/importIcs';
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
  },

  /**
   * Aplica eventos de um .ics: cria os novos, atualiza os que mudaram (pelo icsUid).
   * `prune` (assinatura por URL): apaga os futuros daquela origem que sumiram do arquivo.
   */
  async importIcs(list: IcsEvent[], feed: string, prune = false): Promise<{ created: number; updated: number; removed: number }> {
    let created = 0;
    let updated = 0;
    let removed = 0;
    const seen = new Set<string>();
    for (const e of list) {
      seen.add(e.icsUid);
      const cur = (await db.events.where('icsUid').equals(e.icsUid).toArray())[0];
      const data = { title: e.title, description: e.description, start: e.start, end: e.end, allDay: e.allDay, repeat: e.repeat };
      if (!cur) {
        await base.create({ ...data, remindMinutesBefore: [], color: null, done: false, pushIds: [], source: 'ics', icsUid: e.icsUid });
        created++;
      } else if (cur.deletedAt) {
        continue; // a pessoa apagou: não ressuscita
      } else if (cur.title !== e.title || cur.start !== e.start || cur.end !== e.end || cur.allDay !== e.allDay || cur.repeat !== e.repeat || (cur.description ?? null) !== e.description) {
        await base.update(cur.id, data);
        updated++;
      }
    }
    if (prune) {
      const now = new Date().toISOString();
      const mine = (await db.events.where('icsUid').startsWith(`${feed}:`).toArray()).filter((x) => !x.deletedAt && !seen.has(x.icsUid!) && x.start >= now);
      for (const x of mine) {
        await base.remove(x.id);
        removed++;
      }
    }
    return { created, updated, removed };
  }
};
