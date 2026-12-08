import type { ISODate } from '../db/types';
import { shiftDay } from './dates';

export interface Point {
  date: ISODate;
  value: number;
}

/**
 * Média móvel de 7 dias: para cada pesagem, a média das pesagens dos 7 dias corridos
 * terminando nela (dias sem pesagem não contam). Várias no mesmo dia viram a média do dia.
 */
export function movingAverage(points: Point[], days = 7): Point[] {
  const byDay = new Map<ISODate, number[]>();
  for (const p of points) byDay.set(p.date, [...(byDay.get(p.date) ?? []), p.value]);
  const daily = [...byDay].map(([date, vs]) => ({ date, value: vs.reduce((a, b) => a + b, 0) / vs.length })).sort((a, b) => a.date.localeCompare(b.date));
  return daily.map((p) => {
    const from = shiftDay(p.date, -(days - 1));
    const win = daily.filter((q) => q.date >= from && q.date <= p.date);
    return { date: p.date, value: Math.round((win.reduce((a, b) => a + b.value, 0) / win.length) * 10) / 10 };
  });
}
