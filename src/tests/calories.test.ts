import { describe, expect, it } from 'vitest';
import { bmr, dayBalance, exerciseKcal, itemNutrients, kcalGoal, tdee, type BodyData } from '../domain/calories';
import { waterGoal } from '../domain/water';

const REF = new Date(2026, 5, 15); // 15/06/2026
const homem: BodyData = {
  sex: 'M',
  birthDate: '2001-01-10', // 25 anos em REF
  heightCm: 175,
  weightKg: 80,
  activity: 'moderado',
  goal: 'manter'
};

describe('calories', () => {
  it('TMB Mifflin-St Jeor (homem, 80 kg, 175 cm, 25 anos)', () => {
    expect(bmr(homem, REF)).toBe(1773.75);
  });

  it('TMB mulher usa −161', () => {
    expect(bmr({ ...homem, sex: 'F' }, REF)).toBe(1773.75 - 5 - 161);
  });

  it('TDEE moderado = 2749,3', () => {
    expect(tdee(homem, REF)).toBeCloseTo(2749.3, 1);
  });

  it('metas arredondadas para múltiplos de 10', () => {
    expect(kcalGoal(homem, REF)).toBe(2750);
    expect(kcalGoal({ ...homem, goal: 'perder' }, REF)).toBe(2250);
    expect(kcalGoal({ ...homem, goal: 'ganhar' }, REF)).toBe(3050);
  });

  it('kcal de exercício por MET', () => {
    expect(exerciseKcal(5.0, 80, 60)).toBe(400);
    expect(exerciseKcal(9.8, 70, 30)).toBe(343);
  });

  it('itemNutrients por regra de três', () => {
    const arroz = { kcalPer100: 128, proteinPer100: 2.5, carbPer100: 28.1, fatPer100: 0.2 };
    expect(itemNutrients(arroz, 150)).toEqual({ kcal: 192, protein: 3.8, carb: 42.2, fat: 0.3 });
    expect(itemNutrients(arroz, 0).kcal).toBe(0);
  });

  it('saldo do dia', () => {
    expect(dayBalance(1800, 400, 2750)).toEqual({ consumed: 1800, burned: 400, net: 1400, remaining: 1350 });
  });

  it('meta de água: 35 ml/kg em múltiplos de 50', () => {
    expect(waterGoal(80)).toBe(2800);
    expect(waterGoal(63)).toBe(2200); // 2205 → 2200
  });
});
