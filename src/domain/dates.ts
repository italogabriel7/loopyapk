import { addDays, differenceInYears, format, parse, startOfWeek } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { HHmm, ISODate } from '../db/types';

export const TIMEZONE = 'America/Fortaleza';

export const toDay = (d: Date): ISODate => format(d, 'yyyy-MM-dd');
export const today = (): ISODate => toDay(new Date());
export const toTime = (d: Date): HHmm => format(d, 'HH:mm');
export const nowTime = (): HHmm => toTime(new Date());

/** 'yyyy-MM-dd' → Date à meia-noite local */
export const parseDay = (s: ISODate): Date => parse(s, 'yyyy-MM-dd', new Date());
/** dia + hora local → Date */
export const atTime = (day: ISODate, time: HHmm): Date => parse(`${day} ${time}`, 'yyyy-MM-dd HH:mm', new Date());

export const shiftDay = (day: ISODate, n: number): ISODate => toDay(addDays(parseDay(day), n));

/** Semana de segunda a domingo que contém d. */
export const weekOf = (d: Date): Date[] => {
  const start = startOfWeek(d, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
};

export const fmtLong = (d: Date) => format(d, "EEEE, d 'de' MMMM", { locale: ptBR });
/** "Segunda, 7 de dezembro" */
export const fmtWeekdayDate = (d: Date) => `${WEEKDAY_NAMES[d.getDay()]}, ${format(d, "d 'de' MMMM", { locale: ptBR })}`;
export const fmtShort = (d: Date) => format(d, 'dd/MM');
export const fmtMonth = (d: Date) => format(d, "MMMM 'de' yyyy", { locale: ptBR });
export const fmtWeekdayShort = (d: Date) => format(d, 'EEEEEE', { locale: ptBR }).replace('.', '');
export const fmtDayHeader = (d: Date) => format(d, "EEE, d 'de' MMM", { locale: ptBR });

export const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** Ordem de exibição: segunda primeiro. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const ageAt = (birthDate: ISODate, ref = new Date()) => differenceInYears(ref, parseDay(birthDate));

const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
export const fmtNum = (n: number, digits: 0 | 1 = 0) => (digits ? nf1 : nf0).format(n);

/** "HH:mm" → minutos desde meia-noite */
export const minutesOf = (t: HHmm) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Primeiro nome com a inicial maiúscula: "ítalo gabriel" → "Ítalo". */
export const firstName = (full: string) => capitalize((full.trim().split(/\s+/)[0] ?? '').toLocaleLowerCase('pt-BR'));
