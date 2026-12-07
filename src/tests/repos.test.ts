// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/schema';
import { foodRepo } from '../repos/foodRepo';
import { mealRepo } from '../repos/mealRepo';
import { waterRepo } from '../repos/waterRepo';
import { exerciseRepo, templateRepo, workoutRepo } from '../repos/workoutRepo';
import { eventRepo } from '../repos/eventRepo';
import { noteRepo } from '../repos/noteRepo';
import { routineRepo } from '../repos/routineRepo';
import { recipeNutrition, recipeRepo } from '../repos/recipeRepo';
import { shoppingRepo } from '../repos/shoppingRepo';
import { progressRepo } from '../repos/progressRepo';
import { profileRepo } from '../repos/profileRepo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('seed', () => {
  it('popula alimentos e exercícios no primeiro uso', async () => {
    expect(await db.foods.count()).toBeGreaterThanOrEqual(28);
    expect(await db.exercises.count()).toBeGreaterThanOrEqual(35);
  });
});

describe('CRUD genérico + soft delete', () => {
  it('cria com campos de sync, atualiza, exclui e desfaz', async () => {
    const n = await noteRepo.create({ title: 'A', body: '', checklist: [], color: 'default', pinned: false, photos: [] });
    expect(n.dirty).toBe(1);
    expect(n.id).toMatch(/[0-9a-f-]{36}/);

    await noteRepo.update(n.id, { title: 'B' });
    expect((await noteRepo.get(n.id))?.title).toBe('B');

    await noteRepo.remove(n.id);
    expect(await noteRepo.get(n.id)).toBeUndefined();
    expect(await noteRepo.all()).toHaveLength(0);
    expect((await db.notes.get(n.id))?.deletedAt).toBeTruthy(); // ainda existe (soft)

    await noteRepo.restore(n.id);
    expect((await noteRepo.get(n.id))?.title).toBe('B');
  });
});

describe('repositórios', () => {
  it('perfil: salva, recalcula metas', async () => {
    await profileRepo.save({
      name: 'Ana', sex: 'M', birthDate: '2001-01-10', heightCm: 175, weightKg: 80,
      activity: 'moderado', goal: 'manter', kcalGoal: 0, waterGoalMl: 0
    });
    const p = await profileRepo.recalcGoals();
    expect(p?.waterGoalMl).toBe(2800);
    expect(p?.kcalGoal).toBeGreaterThan(2000);
    expect(p?.settings.glassSizes).toEqual([200, 250, 500]);
  });

  it('alimentos: busca sem acento, recentes primeiro, código de barras', async () => {
    expect((await foodRepo.search('FEIJAO')).map((f) => f.name)).toContain('Feijão carioca cozido');
    const custom = await foodRepo.create({
      name: 'Granola da casa', kcalPer100: 450, proteinPer100: 10, carbPer100: 60, fatPer100: 18, isCustom: true, barcode: '7890000000001'
    });
    expect((await foodRepo.byBarcode('7890000000001'))?.id).toBe(custom.id);
    await mealRepo.create({ date: '2026-12-07', time: '08:00', type: 'cafe', items: [{ foodId: custom.id, name: custom.name, grams: 40, kcal: 180, protein: 4, carb: 24, fat: 7.2 }], photos: [] });
    expect((await foodRepo.search(''))[0].id).toBe(custom.id);
  });

  it('refeições: por dia, copiar dia', async () => {
    await mealRepo.create({ date: '2026-12-06', time: '12:00', type: 'almoco', items: [], photos: [] });
    await mealRepo.create({ date: '2026-12-06', time: '08:00', type: 'cafe', items: [], photos: [] });
    expect((await mealRepo.byDate('2026-12-06')).map((m) => m.time)).toEqual(['08:00', '12:00']);
    expect(await mealRepo.copyDay('2026-12-06', '2026-12-07')).toBe(2);
    expect(await mealRepo.byDate('2026-12-07')).toHaveLength(2);
  });

  it('água: total do dia ignora excluídos', async () => {
    await waterRepo.add(250, '2026-12-07');
    const w = await waterRepo.add(500, '2026-12-07');
    expect(await waterRepo.totalByDate('2026-12-07')).toBe(750);
    await waterRepo.remove(w.id);
    expect(await waterRepo.totalByDate('2026-12-07')).toBe(250);
  });

  it('treinos, exercícios e fichas', async () => {
    const ex = (await exerciseRepo.search('musculacao moderada'))[0];
    expect(ex.met).toBe(5);
    await workoutRepo.create({ date: '2026-12-07', time: '18:00', items: [{ exerciseId: ex.id, name: ex.name, minutes: 60, kcal: 400 }], photos: [] });
    expect(await workoutRepo.byDate('2026-12-07')).toHaveLength(1);
    const t = await templateRepo.create({ name: 'Treino A', exercises: [{ exerciseId: ex.id, name: ex.name, sets: 3, reps: 10, restSec: 60 }] });
    await templateRepo.update(t.id, { name: 'Treino A1' });
    expect((await templateRepo.list())[0].name).toBe('Treino A1');
  });

  it('agenda: próximos compromissos expandindo repetição e ignorando concluídos', async () => {
    const from = new Date(2026, 11, 7, 9, 0);
    await eventRepo.create({ title: 'Diário', start: new Date(2026, 11, 1, 10, 0).toISOString(), allDay: false, remindMinutesBefore: [], repeat: 'daily', done: false, pushIds: [] });
    await eventRepo.create({ title: 'Feito', start: new Date(2026, 11, 7, 9, 30).toISOString(), allDay: false, remindMinutesBefore: [], repeat: 'none', done: true, pushIds: [] });
    const next = await eventRepo.upcoming(3, from);
    expect(next.map((o) => o.event.title)).toEqual(['Diário', 'Diário', 'Diário']);
    expect(next[0].at.getDate()).toBe(7);
  });

  it('notas: fixadas no topo e busca no checklist', async () => {
    await noteRepo.create({ title: 'Mercado', body: '', checklist: [{ id: '1', text: 'Pão de açúcar', done: false }], color: 'lime', pinned: false, photos: [] });
    await noteRepo.create({ title: 'Ideias', body: '', checklist: [], color: 'default', pinned: true, photos: [] });
    expect((await noteRepo.list())[0].title).toBe('Ideias');
    expect((await noteRepo.list('acucar')).map((n) => n.title)).toEqual(['Mercado']);
  });

  it('rotina: copiar dia e bloco atual/próximo', async () => {
    await routineRepo.create({ weekday: 1, startTime: '08:00', endTime: '12:00', type: 'FACULDADE', title: 'Aula', remind: false });
    await routineRepo.create({ weekday: 1, startTime: '18:00', endTime: '19:00', type: 'ACADEMIA', title: 'Treino', remind: false });
    await routineRepo.copyDay(1, [2, 3]);
    expect(await routineRepo.byWeekday(3)).toHaveLength(2);
    const { current, next } = await routineRepo.nowAndNext(new Date(2026, 11, 7, 9, 0)); // segunda 09:00
    expect(current?.title).toBe('Aula');
    expect(next?.title).toBe('Treino');
  });

  it('receitas e lista de compras somando ingredientes repetidos', async () => {
    const foods = await foodRepo.map();
    const arroz = [...foods.values()].find((f) => f.name === 'Arroz branco cozido')!;
    const frango = [...foods.values()].find((f) => f.name.startsWith('Frango'))!;
    const r1 = await recipeRepo.create({ name: 'Marmita 1', servings: 2, items: [{ foodId: arroz.id, name: arroz.name, grams: 300 }, { foodId: frango.id, name: frango.name, grams: 200 }], photos: [] });
    const r2 = await recipeRepo.create({ name: 'Marmita 2', servings: 1, items: [{ foodId: arroz.id, name: arroz.name, grams: 100 }], photos: [] });
    expect(recipeNutrition(r1, foods).perServing.kcal).toBe(Math.round((384 + 318) / 2));

    await shoppingRepo.addFromRecipes([{ recipe: r1, marmitas: 4 }, { recipe: r2, marmitas: 2 }]);
    const list = await shoppingRepo.list();
    expect(list.find((i) => i.name === arroz.name)?.qty).toBe(600 + 200);
    expect(list.find((i) => i.name === frango.name)?.qty).toBe(400);

    await shoppingRepo.update(list[0].id, { checked: true });
    await shoppingRepo.clearChecked();
    expect(await shoppingRepo.list()).toHaveLength(1);
  });

  it('progresso: ordem cronológica e primeiro/último', async () => {
    await progressRepo.create({ date: '2026-12-01', weightKg: 82, photos: [] });
    await progressRepo.create({ date: '2026-11-01', weightKg: 85, photos: [] });
    await progressRepo.create({ date: '2026-12-07', weightKg: 80.5, waistCm: 88, photos: [] });
    expect((await progressRepo.list()).map((m) => m.date)).toEqual(['2026-11-01', '2026-12-01', '2026-12-07']);
    expect(await progressRepo.firstLast('weightKg')).toEqual({ first: 85, last: 80.5 });
  });
});
