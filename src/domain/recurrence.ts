import { addDays, addMonths, addWeeks, differenceInCalendarDays, isSameDay, startOfDay } from 'date-fns';
import type { Repeat } from '../db/types';

export interface Recurring {
  start: string;
  repeat: Repeat;
}

/** i-ésima ocorrência, sempre calculada a partir do início (o dia 31 cai no último dia dos meses curtos sem "derivar"). */
export function occurrenceAt(e: Recurring, i: number): Date {
  const s = new Date(e.start);
  switch (e.repeat) {
    case 'daily': return addDays(s, i);
    case 'weekly': return addWeeks(s, i);
    case 'monthly': return addMonths(s, i);
    default: return s;
  }
}

/** Índice aproximado da primeira ocorrência >= from (nunca passa do ponto). */
function firstIndexNear(e: Recurring, from: Date): number {
  const s = new Date(e.start);
  if (from <= s) return 0;
  const days = differenceInCalendarDays(from, s);
  switch (e.repeat) {
    case 'daily': return Math.max(0, days - 1);
    case 'weekly': return Math.max(0, Math.floor(days / 7) - 1);
    case 'monthly': return Math.max(0, Math.floor(days / 31) - 1);
    default: return 0;
  }
}

/** Próximas `count` ocorrências com início >= from. */
export function nextOccurrences(e: Recurring, from: Date, count: number): Date[] {
  if (e.repeat === 'none') {
    const s = new Date(e.start);
    return s >= from && count > 0 ? [s] : [];
  }
  const out: Date[] = [];
  for (let i = firstIndexNear(e, from), guard = 0; out.length < count && guard < 5000; i++, guard++) {
    const d = occurrenceAt(e, i);
    if (d >= from) out.push(d);
  }
  return out;
}

/** Ocorrências com início em [from, to). */
export function occurrencesBetween(e: Recurring, from: Date, to: Date): Date[] {
  if (e.repeat === 'none') {
    const s = new Date(e.start);
    return s >= from && s < to ? [s] : [];
  }
  const out: Date[] = [];
  for (let i = firstIndexNear(e, from), guard = 0; guard < 5000; i++, guard++) {
    const d = occurrenceAt(e, i);
    if (d >= to) break;
    if (d >= from) out.push(d);
  }
  return out;
}

/** O compromisso acontece nesse dia (local)? */
export function occursOn(e: Recurring, day: Date): boolean {
  const s = new Date(e.start);
  if (startOfDay(day) < startOfDay(s)) return false;
  switch (e.repeat) {
    case 'none': return isSameDay(s, day);
    case 'daily': return true;
    case 'weekly': return s.getDay() === day.getDay();
    case 'monthly': {
      const months = (day.getFullYear() - s.getFullYear()) * 12 + (day.getMonth() - s.getMonth());
      return isSameDay(addMonths(s, months), day);
    }
  }
}

export const REPEAT_LABEL: Record<Repeat, string> = {
  none: 'Não repete',
  daily: 'Todo dia',
  weekly: 'Toda semana',
  monthly: 'Todo mês'
};
