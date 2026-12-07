import { db } from '../db/schema';
import type { Food, Recipe } from '../db/types';
import { itemNutrients, sumNutrients, type Nutrients } from '../domain/calories';
import { makeRepo } from './base';

const base = makeRepo<Recipe>(db.recipes);

/** Total da receita e por porção (usando os valores atuais dos alimentos). */
export function recipeNutrition(recipe: Pick<Recipe, 'items' | 'servings'>, foods: Map<string, Food>): { total: Nutrients; perServing: Nutrients } {
  const total = sumNutrients(
    recipe.items.map((it) => {
      const f = foods.get(it.foodId);
      return f ? itemNutrients(f, it.grams) : { kcal: 0, protein: 0, carb: 0, fat: 0 };
    })
  );
  const s = recipe.servings > 0 ? recipe.servings : 1;
  const r1 = (n: number) => Math.round((n / s) * 10) / 10;
  return {
    total,
    perServing: { kcal: Math.round(total.kcal / s), protein: r1(total.protein), carb: r1(total.carb), fat: r1(total.fat) }
  };
}

export const recipeRepo = {
  ...base,
  async list(): Promise<Recipe[]> {
    return (await base.all()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }
};
