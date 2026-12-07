import { describe, expect, it } from 'vitest';
import { format } from 'date-fns';
import { nextOccurrences, occurrencesBetween, occursOn } from '../domain/recurrence';

const at = (y: number, m: number, d: number, h = 15, min = 30) => new Date(y, m - 1, d, h, min);
const fmt = (ds: Date[]) => ds.map((d) => format(d, 'yyyy-MM-dd HH:mm'));

describe('recurrence', () => {
  it('não repete: só a própria data, se ainda não passou', () => {
    const e = { start: at(2026, 11, 30).toISOString(), repeat: 'none' as const };
    expect(fmt(nextOccurrences(e, at(2026, 11, 1), 5))).toEqual(['2026-11-30 15:30']);
    expect(nextOccurrences(e, at(2026, 12, 1), 5)).toEqual([]);
  });

  it('diário', () => {
    const e = { start: at(2026, 1, 30, 8, 0).toISOString(), repeat: 'daily' as const };
    expect(fmt(nextOccurrences(e, at(2026, 2, 27, 9, 0), 3))).toEqual(['2026-02-28 08:00', '2026-03-01 08:00', '2026-03-02 08:00']);
    expect(occursOn(e, at(2026, 1, 29))).toBe(false);
    expect(occursOn(e, at(2027, 7, 4))).toBe(true);
  });

  it('semanal', () => {
    const e = { start: at(2026, 12, 7, 19, 0).toISOString(), repeat: 'weekly' as const }; // segunda
    expect(fmt(nextOccurrences(e, at(2026, 12, 8), 2))).toEqual(['2026-12-14 19:00', '2026-12-21 19:00']);
    expect(occursOn(e, at(2027, 1, 4))).toBe(true); // segunda
    expect(occursOn(e, at(2027, 1, 5))).toBe(false);
  });

  it('mensal no dia 31 cai no último dia dos meses curtos, sem derivar', () => {
    const e = { start: at(2026, 1, 31, 10, 0).toISOString(), repeat: 'monthly' as const };
    expect(fmt(nextOccurrences(e, at(2026, 1, 1), 5))).toEqual([
      '2026-01-31 10:00',
      '2026-02-28 10:00',
      '2026-03-31 10:00',
      '2026-04-30 10:00',
      '2026-05-31 10:00'
    ]);
    expect(occursOn(e, at(2026, 2, 28))).toBe(true);
    expect(occursOn(e, at(2026, 4, 30))).toBe(true);
    expect(occursOn(e, at(2026, 4, 29))).toBe(false);
  });

  it('ano bissexto: 31/01/2028 → 29/02/2028', () => {
    const e = { start: at(2028, 1, 31, 10, 0).toISOString(), repeat: 'monthly' as const };
    expect(fmt(nextOccurrences(e, at(2028, 2, 1), 1))).toEqual(['2028-02-29 10:00']);
  });

  it('ocorrências num intervalo', () => {
    const e = { start: at(2026, 12, 1, 7, 0).toISOString(), repeat: 'daily' as const };
    expect(occurrencesBetween(e, at(2026, 12, 10, 0, 0), at(2026, 12, 13, 0, 0))).toHaveLength(3);
  });
});
