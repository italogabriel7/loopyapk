import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Mascot } from '../components/brand/Mascot';
import { moodToState } from '../components/brand/mascotAssets';
import { db } from '../db/schema';
import type { Meal, WaterEntry, Workout } from '../db/types';
import { challengeProgress } from '../domain/challenge';
import { checkinInsights, type CheckinDay } from '../domain/checkins';
import { shiftDay } from '../domain/dates';
import { cellOpacity, yearGrid } from '../domain/habits';
import { bestStreak, currentStreak, mascotStage, type DayFacts } from '../domain/streak';
import { heatBonus } from '../domain/water';
import { movingAverage } from '../domain/weight';
import { monthStats } from '../domain/wrapped';
import { feedKey, parseIcs } from '../lib/agenda/importIcs';
import { mascotMood } from '../lib/mascot/rules';
import { parseQuickAction, stripQuickParams } from '../lib/quickActions';
import { checkinRepo } from '../repos/checkinRepo';
import { eventRepo } from '../repos/eventRepo';
import { habitRepo } from '../repos/habitRepo';
import { goalDays } from '../repos/streakRepo';
import { waterRepo } from '../repos/waterRepo';
import { waterReminderTimes } from '../services/notifications';
import { toRemote } from '../sync/mapping';
import { bucketFor } from '../sync/remote';

beforeEach(async () => {
  await db.delete();
  await db.open();
});
// desmonta o app antes de apagar o banco no próximo teste
afterEach(cleanup);

const at = (h: number, m = 0) => new Date(2026, 11, 7, h, m);

describe('mascote', () => {
  const base = { lastCelebrationAt: null, waterMl: 2000, waterGoal: 2000, anyGoalMet: false };
  it('segue a ordem das regras', () => {
    // 1. comemoração nas últimas 2 h vence tudo (até a noite)
    expect(mascotMood({ ...base, now: at(23), lastCelebrationAt: at(22).getTime() }).mood).toBe('celebrate');
    expect(mascotMood({ ...base, now: at(12), lastCelebrationAt: at(9, 59).getTime() }).mood).not.toBe('celebrate');
    // 2. 22:00–05:00
    expect(mascotMood({ ...base, now: at(22) }).mood).toBe('sleepy');
    expect(mascotMood({ ...base, now: at(4, 59) }).mood).toBe('sleepy');
    // 3. água < 30% depois das 15:00, com balão
    expect(mascotMood({ ...base, now: at(15), waterMl: 500 })).toEqual({ mood: 'sad', bubble: 'Bora beber água?' });
    expect(mascotMood({ ...base, now: at(14, 59), waterMl: 500 }).mood).toBe('idle');
    // 4. meta batida
    expect(mascotMood({ ...base, now: at(10), anyGoalMet: true }).mood).toBe('happy');
    // 5. resto
    expect(mascotMood({ ...base, now: at(10) }).mood).toBe('idle');
  });

  it('evolui pela sequência', () => {
    expect([0, 6, 7, 29, 30, 99, 100].map(mascotStage)).toEqual([0, 0, 1, 1, 2, 2, 3]);
  });

  it('desliga as animações quando pedido e tem nome acessível', () => {
    const { container, rerender } = render(<Mascot state="feliz" />);
    expect(screen.getByRole('img', { name: 'Loopy feliz' })).toBeInTheDocument();
    expect(container.querySelector('.mascot')?.className).toMatch(/animated/);
    rerender(<Mascot state="feliz" animate={false} />);
    expect(container.querySelector('.mascot')?.className).not.toMatch(/animated/);
  });

  it('sem arte final, cai no símbolo de infinito sem pedir arquivo', () => {
    const { container } = render(<Mascot state="planejando" />);
    expect(screen.getByRole('img', { name: 'Loopy planejando' })).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('converte o humor do dia no estado visual', () => {
    expect(['happy', 'sleepy', 'celebrate', 'sad', 'idle'].map((m) => moodToState(m as never))).toEqual(['feliz', 'sonolento', 'conquista', 'hidratando', 'feliz']);
  });
});

describe('sequência e hábitos', () => {
  const d = '2026-12-07';
  it('conta dias seguidos; hoje ainda aberto não quebra', () => {
    const days = new Set([shiftDay(d, -1), shiftDay(d, -2), shiftDay(d, -3), shiftDay(d, -5)]);
    expect(currentStreak(days, d)).toBe(3);
    expect(currentStreak(new Set([...days, d]), d)).toBe(4);
    expect(currentStreak(new Set([shiftDay(d, -2)]), d)).toBe(0);
    expect(bestStreak(days)).toBe(3);
  });

  it('meta do dia: água, treino ou hábito', async () => {
    await waterRepo.add(2000, d);
    await habitRepo.toggle('h1', shiftDay(d, -1));
    const set = await goalDays(shiftDay(d, -5), d, 2000);
    expect([...set].sort()).toEqual([shiftDay(d, -1), d]);
  });

  it('grade anual 53×7 terminando hoje', () => {
    const g = yearGrid(new Date(2026, 11, 7)); // segunda
    expect(g).toHaveLength(53);
    expect(g.every((c) => c.length === 7)).toBe(true);
    expect(g[52][1]).toBe('2026-12-07');
    expect(g[52][0]).toBe('2026-12-06');
    expect(g[52][2]).toBeNull();
    expect(g.flat().filter(Boolean)).toHaveLength(52 * 7 + 2);
    expect(cellOpacity(0, 3)).toBe(0);
    expect(cellOpacity(3, 3)).toBe(1);
    expect(cellOpacity(1, 3)).toBeGreaterThan(0);
  });

  it('marcar/desmarcar reaproveita a linha do dia', async () => {
    const h = await habitRepo.create({ name: 'Ler', color: '#fff', archived: false });
    expect(await habitRepo.toggle(h.id, d)).toBe(true);
    expect(await habitRepo.toggle(h.id, d)).toBe(false);
    expect(await habitRepo.toggle(h.id, d)).toBe(true);
    expect(await db.habitLogs.count()).toBe(1);
    expect(await habitRepo.isDone(h.id, d)).toBe(true);
    expect(await habitRepo.logsBetween(d, d)).toHaveLength(1);
  });
});

describe('corpo', () => {
  it('média móvel de 7 dias', () => {
    const pts = [
      { date: '2026-12-01', value: 80 },
      { date: '2026-12-03', value: 79 },
      { date: '2026-12-03', value: 79.4 }, // duas no dia viram a média do dia
      { date: '2026-12-08', value: 78 }
    ];
    expect(movingAverage(pts)).toEqual([
      { date: '2026-12-01', value: 80 },
      { date: '2026-12-03', value: 79.6 },
      { date: '2026-12-08', value: 78.6 } // 02..08: 79,2 e 78
    ]);
  });

  it('check-in: um por dia', async () => {
    await checkinRepo.set('2026-12-07', { energy: 4 });
    await checkinRepo.set('2026-12-07', { sleep: 2 });
    expect(await db.checkins.count()).toBe(1);
    expect(await checkinRepo.byDate('2026-12-07')).toMatchObject({ energy: 4, sleep: 2 });
  });

  it('relações só com 21+ dias', () => {
    const mk = (i: number, sleep: number, volume: number): CheckinDay => ({ date: shiftDay('2026-11-01', i), sleep, energy: sleep, volume, minutes: volume ? 60 : 0 });
    const days = Array.from({ length: 21 }, (_, i) => (i % 2 ? mk(i, 5, 5000) : mk(i, 2, 3000)));
    expect(checkinInsights(days.slice(0, 20))).toEqual([]);
    const out = checkinInsights(days);
    expect(out[0]).toContain('sono ≥ 4');
    expect(out[0]).toContain('5.000 kg');
    expect(out[0]).toContain('3.000 kg');
  });
});

describe('água pelo clima', () => {
  it('bônus por temperatura máxima', () => {
    expect(heatBonus(31.9)).toEqual({ ml: 0, reason: null });
    expect(heatBonus(32)).toEqual({ ml: 500, reason: 'dia quente' });
    expect(heatBonus(35)).toEqual({ ml: 750, reason: 'dia muito quente' });
    expect(heatBonus(null).ml).toBe(0);
  });

  it('lembretes de água de 08:00 a 22:00', () => {
    const t = waterReminderTimes(3, new Date(2026, 11, 7, 12, 30), 1).map((x) => x.getHours());
    expect(t).toEqual([14, 17, 20]);
    expect(waterReminderTimes(0)).toEqual([]);
  });
});

describe('atalhos', () => {
  it('lê e limpa os parâmetros', () => {
    expect(parseQuickAction('?add=agua500')).toEqual({ kind: 'water', ml: 500 });
    expect(parseQuickAction('?add=agua250')).toEqual({ kind: 'water', ml: 250 });
    expect(parseQuickAction('?agua=300')).toEqual({ kind: 'water', ml: 300 });
    expect(parseQuickAction('?add=agua99999')).toBeNull();
    expect(parseQuickAction('?start=treino')).toEqual({ kind: 'startWorkout' });
    expect(parseQuickAction('?open=foto')).toEqual({ kind: 'openPhoto' });
    expect(parseQuickAction('?dia=2026-12-01')).toBeNull();
    expect(stripQuickParams(new URL('https://x.app/?add=agua500&dia=2026-12-01#a'))).toBe('/?dia=2026-12-01#a');
  });

});

const ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//teste//PT
BEGIN:VEVENT
UID:um@teste
DTSTART:20261210T180000Z
DTEND:20261210T190000Z
SUMMARY:Dentista
END:VEVENT
BEGIN:VEVENT
UID:dia@teste
DTSTART;VALUE=DATE:20261225
SUMMARY:Natal
END:VEVENT
BEGIN:VEVENT
UID:semanal@teste
DTSTART:20261207T110000Z
DTEND:20261207T120000Z
RRULE:FREQ=WEEKLY;BYDAY=MO
SUMMARY:Academia
END:VEVENT
BEGIN:VEVENT
UID:aulas@teste
DTSTART:20261208T120000Z
RRULE:FREQ=WEEKLY;BYDAY=TU,TH;COUNT=4
SUMMARY:Aula
END:VEVENT
BEGIN:VEVENT
UID:aulas@teste
RECURRENCE-ID:20261210T120000Z
DTSTART:20261210T150000Z
SUMMARY:Aula (remarcada)
END:VEVENT
END:VCALENDAR`;

describe('importar .ics', () => {
  const now = new Date('2026-12-07T00:00:00Z');
  it('mapeia eventos simples, dia inteiro, repetição simples e expande a complexa', () => {
    const list = parseIcs(ICS, 'f', now);
    const by = (t: string) => list.filter((e) => e.title.startsWith(t));
    expect(by('Dentista')[0]).toMatchObject({ icsUid: 'f:um@teste', start: '2026-12-10T18:00:00.000Z', end: '2026-12-10T19:00:00.000Z', allDay: false, repeat: 'none' });
    expect(by('Natal')[0]).toMatchObject({ allDay: true, end: null, start: new Date(2026, 11, 25).toISOString() });
    expect(by('Academia')).toHaveLength(1);
    expect(by('Academia')[0].repeat).toBe('weekly');
    const aulas = by('Aula');
    expect(aulas).toHaveLength(4);
    expect(aulas.every((a) => a.repeat === 'none')).toBe(true);
    expect(aulas.find((a) => a.title === 'Aula (remarcada)')?.start).toBe('2026-12-10T15:00:00.000Z');
  });

  it('reimportar não duplica; assinatura remove o que sumiu', async () => {
    const feed = feedKey('https://exemplo.com/a.ics');
    const list = parseIcs(ICS, feed, now);
    expect(await eventRepo.importIcs(list, feed)).toMatchObject({ created: list.length, updated: 0 });
    expect(await eventRepo.importIcs(list, feed)).toMatchObject({ created: 0, updated: 0 });
    const changed = list.map((e) => (e.title === 'Dentista' ? { ...e, title: 'Dentista (Dra. Ana)' } : e)).filter((e) => e.title !== 'Natal');
    const r = await eventRepo.importIcs(changed, feed, true);
    expect(r.updated).toBe(1);
    expect(r.removed).toBe(1);
    const all = await eventRepo.all();
    expect(all.some((e) => e.title === 'Natal')).toBe(false);
    expect(all.every((e) => e.source === 'ics')).toBe(true);
  });
});

describe('desafios, retrospectiva e sync', () => {
  it('progresso do desafio por tipo de meta', () => {
    const f = (p: Partial<DayFacts>): DayFacts => ({ waterMl: 0, waterGoal: 2000, workouts: 0, habitsDone: 0, ...p });
    const facts = new Map([
      ['2026-12-01', f({ workouts: 2 })],
      ['2026-12-02', f({ waterMl: 2500 })],
      ['2026-12-03', f({ habitsDone: 1 })],
      ['2026-11-30', f({ workouts: 1, waterMl: 3000 })]
    ]);
    expect(challengeProgress('treinos', facts, '2026-12-01', '2026-12-31')).toBe(2);
    expect(challengeProgress('agua_dias', facts, '2026-12-01', '2026-12-31')).toBe(1);
    expect(challengeProgress('dias_meta', facts, '2026-12-01', '2026-12-31')).toBe(3);
  });

  it('números do mês', () => {
    const sync = { createdAt: '', updatedAt: '', dirty: 0 as const };
    const meal = (date: string, names: string[]): Meal => ({ ...sync, id: date + names.join(), date, time: '12:00', type: 'almoco', photos: [], items: names.map((name) => ({ foodId: '', name, grams: 1, kcal: 1, protein: 0, carb: 0, fat: 0 })) });
    const wk = (date: string, kg: number): Workout => ({ ...sync, id: date + kg, date, time: '08:00', photos: [], items: [{ exerciseId: 'sup', name: 'Supino', minutes: 30, kcal: 100, setLog: [{ weightKg: kg, reps: 5, doneAt: '' }] }] });
    const water: WaterEntry[] = [{ ...sync, id: 'w', date: '2026-12-02', time: '10:00', ml: 1500 }, { ...sync, id: 'w2', date: '2026-11-30', time: '10:00', ml: 9000 }];
    const s = monthStats('2026-12', [meal('2026-12-01', ['Ovo', 'Arroz']), meal('2026-12-02', ['Ovo'])], water, [wk('2026-11-20', 60), wk('2026-12-03', 55), wk('2026-12-05', 62.5)]);
    expect(s).toMatchObject({ workouts: 2, workoutMinutes: 60, waterLiters: 1.5, topMeal: { name: 'Ovo', times: 2 }, topLift: { exercise: 'Supino', weightKg: 62.5, isPR: true } });
  });

  it('novas tabelas e bucket das fotos de progresso', () => {
    expect(toRemote('habitLogs', { id: 'a', habitId: 'h', date: '2026-12-07', dirty: 1 }, 'u')).toEqual({ id: 'a', habit_id: 'h', date: '2026-12-07' });
    expect(toRemote('progressPhotos', { id: 'p', takenOn: '2026-12-07', photos: [{ path: 'u/progress_photos/p/x.webp' }] }, 'u')).toEqual({ id: 'p', taken_on: '2026-12-07', photo_paths: ['u/progress_photos/p/x.webp'] });
    expect(bucketFor('u/progress_photos/p/x.webp')).toBe('progress-photos');
    expect(bucketFor('u/meals/m/x.webp')).toBe('photos');
  });
});
