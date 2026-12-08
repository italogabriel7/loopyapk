import type { ISODate } from '../db/types';

export const MIN_DAYS_FOR_INSIGHTS = 21;

export interface CheckinDay {
  date: ISODate;
  sleep: number;
  energy: number;
  /** volume de treino do dia (kg × reps) */
  volume: number;
  /** minutos de treino do dia */
  minutes: number;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * Relações simples (sem estatística pesada): compara dias de sono bom (≥ 4) com os demais.
 * Só sai alguma coisa com 21+ dias de check-in e pelo menos 3 dias em cada grupo.
 */
export function checkinInsights(days: CheckinDay[]): string[] {
  if (days.length < MIN_DAYS_FOR_INSIGHTS) return [];
  const good = days.filter((d) => d.sleep >= 4);
  const bad = days.filter((d) => d.sleep < 4);
  if (good.length < 3 || bad.length < 3) return [];
  const out: string[] = [];
  const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const trained = (xs: CheckinDay[]) => xs.filter((d) => d.minutes > 0 || d.volume > 0);
  const vg = avg(trained(good).map((d) => d.volume));
  const vb = avg(trained(bad).map((d) => d.volume));
  if (vg > 0 && vb > 0 && Math.abs(vg - vb) / Math.max(vg, vb) >= 0.1) {
    out.push(`Com sono ≥ 4, seu volume médio de treino foi ${nf.format(Math.round(vg))} kg; com sono < 4, ${nf.format(Math.round(vb))} kg.`);
  }
  const eg = avg(good.map((d) => d.energy));
  const eb = avg(bad.map((d) => d.energy));
  if (Math.abs(eg - eb) >= 0.5) out.push(`Sua energia média é ${nf.format(eg)} nos dias de sono bom e ${nf.format(eb)} nos outros.`);
  const tg = trained(good).length / good.length;
  const tb = trained(bad).length / bad.length;
  if (Math.abs(tg - tb) >= 0.15) out.push(`Você treinou em ${Math.round(tg * 100)}% dos dias de sono bom e em ${Math.round(tb * 100)}% dos outros.`);
  return out;
}
