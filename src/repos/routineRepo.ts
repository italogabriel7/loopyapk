import { db } from '../db/schema';
import type { RoutineBlock, RoutineType } from '../db/types';
import { minutesOf } from '../domain/dates';
import { alive, makeRepo } from './base';

const base = makeRepo<RoutineBlock>(db.routine);

export const ROUTINE_TYPES: RoutineType[] = ['FACULDADE', 'ACADEMIA', 'TRABALHO', 'REFEICAO', 'ESTUDO', 'SONO', 'OUTRO'];
export const ROUTINE_LABEL: Record<RoutineType, string> = {
  FACULDADE: 'Faculdade',
  ACADEMIA: 'Academia',
  TRABALHO: 'Trabalho',
  REFEICAO: 'Refeição',
  ESTUDO: 'Estudo',
  SONO: 'Sono',
  OUTRO: 'Outro'
};
export const routineColor = (t: RoutineType) => `var(--blk-${t === 'REFEICAO' ? 'refeicao' : t.toLowerCase()})`;

export const routineRepo = {
  ...base,

  async byWeekday(weekday: number): Promise<RoutineBlock[]> {
    return (await db.routine.where('weekday').equals(weekday).toArray())
      .filter(alive)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  },

  /** Copia os blocos de um dia para outros (substitui o que havia nos dias de destino). */
  async copyDay(from: number, to: number[]): Promise<void> {
    const src = await this.byWeekday(from);
    for (const day of to) {
      if (day === from) continue;
      for (const b of await this.byWeekday(day)) await base.remove(b.id);
      for (const b of src) {
        await base.create({ weekday: day, startTime: b.startTime, endTime: b.endTime, type: b.type, title: b.title, remind: b.remind });
      }
    }
  },

  /** Bloco em andamento e o próximo do dia, para o Início. */
  async nowAndNext(at = new Date()): Promise<{ current?: RoutineBlock; next?: RoutineBlock }> {
    const blocks = await this.byWeekday(at.getDay());
    const m = at.getHours() * 60 + at.getMinutes();
    const end = (b: RoutineBlock) => (b.endTime === '00:00' ? 24 * 60 : minutesOf(b.endTime));
    const current = blocks.find((b) => minutesOf(b.startTime) <= m && m < end(b));
    const next = blocks.find((b) => minutesOf(b.startTime) > m);
    return { current, next };
  }
};
