import { addDays, startOfWeek } from 'date-fns';
import type { ISODate } from '../db/types';
import { toDay } from './dates';

export const HABIT_COLORS = ['#A78BFA', '#E5FF1F', '#5AB4FF', '#7BD88F', '#FF8A3D', '#8E7CFF', '#FF5C9E'];

/**
 * Grade anual estilo GitHub: 53 colunas (semanas, domingo no topo) × 7 linhas,
 * terminando na semana de `end`. Dias depois de `end` vêm como null.
 */
export function yearGrid(end: Date): (ISODate | null)[][] {
  const lastWeek = startOfWeek(end, { weekStartsOn: 0 });
  const first = addDays(lastWeek, -52 * 7);
  const endDay = toDay(end);
  const cols: (ISODate | null)[][] = [];
  for (let w = 0; w < 53; w++) {
    const col: (ISODate | null)[] = [];
    for (let d = 0; d < 7; d++) {
      const day = toDay(addDays(first, w * 7 + d));
      col.push(day <= endDay ? day : null);
    }
    cols.push(col);
  }
  return cols;
}

/** Opacidade do quadrado: proporcional a quantos hábitos foram feitos no dia (0 = vazio). */
export const cellOpacity = (done: number, total: number) => (done <= 0 || total <= 0 ? 0 : 0.35 + 0.65 * Math.min(1, done / total));
