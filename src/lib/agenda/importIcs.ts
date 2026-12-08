import ICAL from 'ical.js';
import type { Repeat } from '../../db/types';

/** Evento já no formato do app, pronto para criar/atualizar. */
export interface IcsEvent {
  /** `${feed}:${UID}` (+ `#início` quando a repetição foi expandida) */
  icsUid: string;
  title: string;
  description: string | null;
  start: string;
  end: string | null;
  allDay: boolean;
  repeat: Repeat;
}

const HORIZON_DAYS = 180;
const MAX_EXPANDED = 60;
const MAX_EVENTS = 1000;

const SIMPLE: Record<string, Repeat> = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly' };

/** Chave curta e estável de uma origem (arquivo ou URL): os UIDs de cada uma ficam separados. */
export function feedKey(source: string): string {
  let h = 5381;
  for (let i = 0; i < source.length; i++) h = ((h << 5) + h + source.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * Repetição que o app sabe representar (diária/semanal/mensal, intervalo 1, sem fim e sem
 * BY-regras diferentes do próprio início). O resto é expandido em ocorrências avulsas.
 */
function simpleRepeat(ev: InstanceType<typeof ICAL.Event>): Repeat | null {
  const rrules = ev.component.getAllProperties('rrule');
  if (rrules.length !== 1 || ev.component.hasProperty('rdate') || ev.component.hasProperty('exdate')) return null;
  const r = rrules[0].getFirstValue() as InstanceType<typeof ICAL.Recur>;
  const rep = r.freq ? SIMPLE[r.freq] : undefined;
  if (!rep || (r.interval ?? 1) !== 1 || r.count || r.until) return null;
  const parts = Object.keys(r.parts ?? {});
  if (!parts.length) return rep;
  // BYDAY com um único dia igual ao do início (comum no Google: FREQ=WEEKLY;BYDAY=MO)
  if (rep === 'weekly' && parts.length === 1 && parts[0] === 'BYDAY') {
    const days = r.parts.BYDAY as string[];
    const code = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][ev.startDate.toJSDate().getDay()];
    if (days.length === 1 && days[0] === code) return rep;
  }
  return null;
}

const iso = (t: InstanceType<typeof ICAL.Time>) => t.toJSDate().toISOString();

/** Data de dia inteiro vira meia-noite local (como o editor do app faz). */
function allDayISO(t: InstanceType<typeof ICAL.Time>) {
  return new Date(t.year, t.month - 1, t.day).toISOString();
}

/**
 * Lê um .ics e devolve os eventos. Eventos repetidos complexos viram ocorrências
 * de hoje até 180 dias (no máximo 60 por evento). Exceções (RECURRENCE-ID) são respeitadas.
 */
export function parseIcs(text: string, feed: string, now = new Date()): IcsEvent[] {
  const root = new ICAL.Component(ICAL.parse(text));
  for (const tz of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);

  const comps = root.getAllSubcomponents('vevent');
  const masters = new Map<string, InstanceType<typeof ICAL.Event>>();
  const exceptions: InstanceType<typeof ICAL.Event>[] = [];
  for (const c of comps) {
    const ev = new ICAL.Event(c);
    if (!ev.uid || !ev.startDate) continue;
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else masters.set(ev.uid, ev);
  }
  for (const ex of exceptions) masters.get(ex.uid)?.relateException(ex);
  // (não dá para confiar em ev.exceptions para isso: em alguns casos o objeto é compartilhado)
  const withExceptions = new Set(exceptions.map((e) => e.uid));

  const horizon = new Date(now.getTime() + HORIZON_DAYS * 86400_000);
  const out: IcsEvent[] = [];
  for (const ev of masters.values()) {
    if (ev.component.getFirstPropertyValue('status') === 'CANCELLED') continue;
    const allDay = ev.startDate.isDate;
    const base = { title: (ev.summary || 'Sem título').slice(0, 200), description: ev.description ? ev.description.slice(0, 2000) : null, allDay };
    const toStart = (t: InstanceType<typeof ICAL.Time>) => (allDay ? allDayISO(t) : iso(t));
    const toEnd = (t: InstanceType<typeof ICAL.Time> | null) => (allDay || !t ? null : iso(t));
    const key = `${feed}:${ev.uid}`;

    if (!ev.isRecurring()) {
      out.push({ ...base, icsUid: key, start: toStart(ev.startDate), end: toEnd(ev.endDate), repeat: 'none' });
    } else {
      const rep = withExceptions.has(ev.uid) ? null : simpleRepeat(ev);
      if (rep) {
        out.push({ ...base, icsUid: key, start: toStart(ev.startDate), end: toEnd(ev.endDate), repeat: rep });
      } else {
        const it = ev.iterator();
        let n = 0;
        for (let t = it.next(); t && n < MAX_EXPANDED; t = it.next()) {
          const d = ev.getOccurrenceDetails(t);
          const start = d.startDate.toJSDate();
          if (start > horizon) break;
          if (start < new Date(now.getTime() - 86400_000)) continue;
          const occ = d.item;
          out.push({
            title: (occ.summary || base.title).slice(0, 200),
            description: base.description,
            allDay,
            icsUid: `${key}#${toStart(d.startDate)}`,
            start: toStart(d.startDate),
            end: toEnd(d.endDate),
            repeat: 'none'
          });
          n++;
        }
      }
    }
    if (out.length >= MAX_EVENTS) break;
  }
  return out;
}
