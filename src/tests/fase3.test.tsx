import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Markdown } from '../components/Markdown';
import { db } from '../db/schema';
import type { MealItem } from '../db/types';
import { mealPrep, photoNutrients, photoToMealItem, stepGrams, type PhotoItem } from '../domain/aiFood';
import { audioExt, pickAudioMime } from '../domain/voice';
import { AIError, invokeAI } from '../lib/ai';
import { fitWithin } from '../lib/image';
import { foodRepo } from '../repos/foodRepo';
import { mealRepo } from '../repos/mealRepo';
import { profileRepo } from '../repos/profileRepo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const photoItem = (p: Partial<PhotoItem> = {}): PhotoItem => ({
  nome: 'Arroz branco',
  gramas: 150,
  confianca: 0.8,
  source: 'taco',
  taco_id: 3,
  taco_nome: 'Arroz, tipo 1, cozido',
  por_100g: { kcal: 128, proteina: 2.5, carbo: 28.1, gordura: 0.2 },
  ...p
});

describe('foto do prato', () => {
  it('reduz para no máximo 1024 px sem ampliar', () => {
    expect(fitWithin(4032, 3024)).toEqual({ w: 1024, h: 768 });
    expect(fitWithin(3000, 4000)).toEqual({ w: 768, h: 1024 });
    expect(fitWithin(800, 600)).toEqual({ w: 800, h: 600 });
  });

  it('stepper de 10 g não passa de 10 g para baixo', () => {
    expect(stepGrams(150, 1)).toBe(160);
    expect(stepGrams(155, -1)).toBe(150);
    expect(stepGrams(10, -1)).toBe(10);
  });

  it('kcal ao vivo pela regra de três e item vira MealItem sem alimento local', () => {
    const it = photoItem({ gramas: 200 });
    expect(photoNutrients(it)).toEqual({ kcal: 256, protein: 5, carb: 56.2, fat: 0.4 });
    const m = photoToMealItem({ ...it, nome: '  ', source: 'ai_estimate' });
    expect(m).toMatchObject({ foodId: '', name: 'Arroz, tipo 1, cozido', grams: 200, kcal: 256, source: 'ai_estimate' });
  });

  it('“no almoço”, “na ceia”', () => {
    expect(mealPrep('almoco')).toBe('no');
    expect(mealPrep('ceia')).toBe('na');
  });

  it('itens da foto não entram nos recentes (não têm alimento local)', async () => {
    const [food] = await foodRepo.all();
    await mealRepo.addItem('2026-12-07', 'almoco', photoToMealItem(photoItem()), '12:00');
    await mealRepo.addItem('2026-12-07', 'almoco', { foodId: food.id, name: food.name, grams: 100, kcal: 1, protein: 1, carb: 1, fat: 1 }, '12:00');
    expect(await foodRepo.recentIds()).toEqual([food.id]);
    expect((await foodRepo.recents()).map((r) => r.food.id)).toEqual([food.id]);
  });
});

describe('voz', () => {
  it('iOS grava mp4; os demais webm', () => {
    const safari = (t: string) => t === 'audio/mp4';
    const chrome = (t: string) => t.startsWith('audio/webm');
    expect(pickAudioMime(safari)).toBe('audio/mp4');
    expect(pickAudioMime(chrome)).toBe('audio/webm;codecs=opus');
    expect(pickAudioMime(() => false)).toBe('');
    expect(audioExt('audio/mp4')).toBe('m4a');
    expect(audioExt('audio/webm;codecs=opus')).toBe('webm');
  });
});

describe('sugestões', () => {
  it('manda primeiro os alimentos mais registrados, com a última porção usada', async () => {
    const [a, b] = await foodRepo.all();
    const it = (id: string, grams: number): MealItem => ({ foodId: id, name: id, grams, kcal: 1, protein: 1, carb: 1, fat: 1 });
    await mealRepo.addItem('2026-12-05', 'almoco', it(b.id, 80), '12:00');
    await mealRepo.addItem('2026-12-06', 'almoco', it(b.id, 120), '12:00');
    await mealRepo.addItem('2026-12-06', 'jantar', it(a.id, 50), '19:00');
    const top = await foodRepo.forSuggestion(30);
    expect(top[0]).toMatchObject({ food: { id: b.id }, grams: 120 });
    expect(top[1].food.id).toBe(a.id);
    expect(top.length).toBeLessThanOrEqual(30);
    expect(new Set(top.map((t) => t.food.id)).size).toBe(top.length);
  });
});

describe('cliente de IA', () => {
  it('sem Supabase configurado: erro amigável, sem chamar nada', async () => {
    await expect(invokeAI('ask-data', { pergunta: 'oi' })).rejects.toBeInstanceOf(AIError);
    await expect(invokeAI('ask-data', { pergunta: 'oi' })).rejects.toMatchObject({ code: 'config' });
  });

  it('perfil novo guarda o fuso do aparelho', async () => {
    const p = await profileRepo.save({ name: 'Ana' } as never);
    expect(p.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });
});

describe('Markdown da IA', () => {
  it('renderiza listas e negrito sem interpretar HTML', () => {
    const { container } = render(<Markdown text={'# Semana\n**Foi bem:** treinos\n\n- água <img src=x onerror=alert(1)>\n- proteína\n\n1. dormir'} />);
    expect(container.querySelector('h3')?.textContent).toBe('Semana');
    expect(container.querySelector('strong')?.textContent).toBe('Foi bem:');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
    expect(container.querySelectorAll('ol li')).toHaveLength(1);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<img src=x');
  });
});
