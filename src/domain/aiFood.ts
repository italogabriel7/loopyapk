import type { MealItem, MealType } from '../db/types';
import { itemNutrients } from './calories';

/** Item devolvido por analyze-food-photo. */
export interface PhotoItem {
  nome: string;
  gramas: number;
  confianca: number;
  source: 'taco' | 'ai_estimate';
  taco_id: number | null;
  taco_nome: string | null;
  por_100g: { kcal: number; proteina: number; carbo: number; gordura: number };
}

export interface PhotoAnalysis {
  meal_type: MealType;
  items: PhotoItem[];
}

/** Sugestão devolvida por suggest-food. */
export interface FoodSuggestion {
  nome: string;
  porcao: string;
  kcal: number;
  proteina: number;
  itens: { id: string; nome: string; gramas: number; kcal: number; proteina: number }[];
}

export const GRAM_STEP = 10;

/** ±10 g, nunca abaixo de 10 g. */
export const stepGrams = (g: number, dir: 1 | -1) => Math.max(GRAM_STEP, Math.round((g + dir * GRAM_STEP) / GRAM_STEP) * GRAM_STEP);

export const photoNutrients = (it: Pick<PhotoItem, 'gramas' | 'por_100g'>) =>
  itemNutrients(
    { kcalPer100: it.por_100g.kcal, proteinPer100: it.por_100g.proteina, carbPer100: it.por_100g.carbo, fatPer100: it.por_100g.gordura },
    it.gramas
  );

/** Item da foto vira MealItem (sem alimento local: foodId vazio, origem marcada). */
export const photoToMealItem = (it: PhotoItem): MealItem => ({
  foodId: '',
  name: it.nome.trim() || it.taco_nome || 'Alimento',
  grams: it.gramas,
  ...photoNutrients(it),
  source: it.source
});

/** "no almoço", "na ceia". */
export const mealPrep = (t: MealType) => (t === 'ceia' ? 'na' : 'no');
