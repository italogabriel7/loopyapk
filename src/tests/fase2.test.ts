// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, LoopyDB } from '../db/schema';
import type { MealItem, Template } from '../db/types';
import { epley, evaluatePR, checkPersonalRecord } from '../lib/workout/records';
import { createSession, sessionToWorkout } from '../lib/workout/session';
import { favoriteRepo, foodRepo } from '../repos/foodRepo';
import { mealRepo } from '../repos/mealRepo';
import { exerciseRepo, workoutRepo } from '../repos/workoutRepo';
import { createSyncEngine } from '../sync/syncEngine';
import { FakeRemote } from './fakeRemote';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const item = (foodId: string, name: string, grams: number): MealItem => ({ foodId, name, grams, kcal: grams, protein: 1, carb: 1, fat: 1 });

describe('recordes (Epley)', () => {
  const hist = [
    { date: '2026-12-01', weightKg: 60, reps: 10 }, // 1RM 80
    { date: '2026-12-03', weightKg: 70, reps: 5 } // 1RM ~81,7
  ];
  it('peso maior que o maior já feito é recorde de peso', () => {
    expect(evaluatePR(hist, 72.5, 3)).toEqual({ isPR: true, type: 'weight' });
  });
  it('mesmo peso com mais reps é recorde de 1RM', () => {
    expect(epley(70, 6)).toBeGreaterThan(epley(70, 5));
    expect(evaluatePR(hist, 70, 6)).toEqual({ isPR: true, type: '1rm' });
  });
  it('igualar não é recorde; sem histórico também não', () => {
    expect(evaluatePR(hist, 70, 5).isPR).toBe(false);
    expect(evaluatePR([], 100, 10).isPR).toBe(false);
    expect(evaluatePR(hist, null, 10).isPR).toBe(false);
  });
  it('considera as séries já feitas na sessão', async () => {
    const [ex] = await exerciseRepo.all();
    await workoutRepo.create({ date: '2026-12-01', time: '08:00', items: [{ exerciseId: ex.id, name: ex.name, minutes: 10, kcal: 50, setLog: [{ weightKg: 50, reps: 10, doneAt: '' }] }], photos: [] });
    expect((await checkPersonalRecord(ex.id, 55, 10)).isPR).toBe(true);
    expect((await checkPersonalRecord(ex.id, 55, 10, [{ date: '', weightKg: 55, reps: 10 }])).isPR).toBe(false);
  });
});

describe('sessão de treino', () => {
  it('pré-preenche peso e reps da última sessão e gera o registro com setLog', async () => {
    const [ex] = await exerciseRepo.all();
    await workoutRepo.create({
      date: '2026-12-01', time: '08:00', photos: [],
      items: [{ exerciseId: ex.id, name: ex.name, minutes: 10, kcal: 50, setLog: [{ weightKg: 40, reps: 12, doneAt: '' }, { weightKg: 42.5, reps: 10, doneAt: '' }] }]
    });
    const tpl = { id: 't1', name: 'Treino A', exercises: [{ exerciseId: ex.id, name: ex.name, sets: 3, reps: 8, weightKg: 20, restSec: 0 }] } as unknown as Template;
    const start = Date.parse('2026-12-07T10:00:00');
    const s = await createSession(tpl, start);
    expect(s.exercises[0].restSec).toBe(90); // padrão quando a ficha não define
    expect(s.exercises[0].sets.map((x) => [x.weightKg, x.reps])).toEqual([[40, 12], [42.5, 10], [42.5, 10]]);

    s.exercises[0].sets[0].done = true;
    s.exercises[0].sets[1].done = true;
    const { workout, summary } = sessionToWorkout(s, await exerciseRepo.map(), 70, start + 45 * 60000);
    expect(summary.minutes).toBe(45);
    expect(summary.volume).toBe(40 * 12 + 42.5 * 10);
    expect(summary.sets).toBe(2);
    expect(workout.templateId).toBe('t1');
    expect(workout.items[0].setLog).toHaveLength(2);
    expect(workout.items[0].weightKg).toBe(42.5);
  });
});

describe('busca de alimentos', () => {
  it('recentes: alimentos distintos, mais recente primeiro, com as últimas gramas', async () => {
    const [a, b] = await foodRepo.all();
    await mealRepo.create({ date: '2026-12-01', time: '08:00', type: 'cafe', items: [item(a.id, a.name, 100)], photos: [] });
    await mealRepo.create({ date: '2026-12-02', time: '12:00', type: 'almoco', items: [item(b.id, b.name, 80), item(a.id, a.name, 150)], photos: [] });
    const r = await foodRepo.recents();
    expect(r.map((x) => x.food.id)).toEqual([a.id, b.id]);
    expect(r[0].grams).toBe(150);
  });

  it('favorito liga, desliga e religa sem duplicar a linha', async () => {
    const [a] = await foodRepo.all();
    expect(await favoriteRepo.toggle(a.id, 120)).toBe(true);
    expect(await favoriteRepo.toggle(a.id)).toBe(false);
    expect(await favoriteRepo.toggle(a.id)).toBe(true);
    expect(await db.favorites.count()).toBe(1);
    expect((await favoriteRepo.list()).map((x) => x.food.id)).toEqual([a.id]);
  });

  it('addItem junta na refeição do tipo e o desfazer volta ao estado anterior', async () => {
    const [a, b] = await foodRepo.all();
    const first = await mealRepo.addItem('2026-12-07', 'almoco', item(a.id, a.name, 100), '12:00');
    expect(await mealRepo.byDate('2026-12-07')).toHaveLength(1);
    const second = await mealRepo.addItem('2026-12-07', 'almoco', item(b.id, b.name, 50), '12:05');
    const meals = await mealRepo.byDate('2026-12-07');
    expect(meals).toHaveLength(1);
    expect(meals[0].items).toHaveLength(2);
    await second.undo();
    expect((await mealRepo.byDate('2026-12-07'))[0].items).toHaveLength(1);
    await first.undo();
    expect(await mealRepo.byDate('2026-12-07')).toHaveLength(0);
  });

  it('repete um tipo de refeição de ontem', async () => {
    const [a] = await foodRepo.all();
    await mealRepo.create({ date: '2026-12-06', time: '08:00', type: 'cafe', items: [item(a.id, a.name, 100)], photos: [] });
    expect(await mealRepo.copyMealType('2026-12-06', '2026-12-07', 'almoco', '12:00')).toBeNull();
    const m = await mealRepo.copyMealType('2026-12-06', '2026-12-07', 'cafe', '08:30');
    expect(m?.items).toHaveLength(1);
  });
});

describe('offline → online (fase 2)', () => {
  let deviceB: LoopyDB;
  afterEach(async () => {
    await deviceB?.delete();
  });

  it('água, refeição, treino e favorito feitos offline sobem sozinhos e chegam ao outro aparelho', async () => {
    const server = new FakeRemote();
    let online = false;
    const a = createSyncEngine({ db, remote: server, isOnline: () => online });
    const [food] = await foodRepo.all();
    await db.water.add({ id: crypto.randomUUID(), date: '2026-12-07', time: '09:00', ml: 500, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), deletedAt: null, dirty: 1 });
    await mealRepo.addItem('2026-12-07', 'cafe', item(food.id, food.name, 100), '09:00');
    await workoutRepo.create({ date: '2026-12-07', time: '10:00', templateId: 't1', items: [], photos: [] });
    await favoriteRepo.toggle(food.id, 100);
    await a.sync();
    expect(await a.pendingCount()).toBe(4);

    online = true;
    await a.sync();
    expect(await a.pendingCount()).toBe(0);
    expect(server.table('food_favorites').size).toBe(1);
    expect([...server.table('workouts').values()][0].template_id).toBe('t1');

    deviceB = new LoopyDB(`b-${Math.random()}`);
    await deviceB.open();
    await createSyncEngine({ db: deviceB, remote: server, isOnline: () => true }).sync();
    expect(await deviceB.favorites.count()).toBe(1);
    expect(await deviceB.water.count()).toBe(1);
  });
});
