import { db } from '../db/schema';
import type { Recipe, ShoppingItem } from '../db/types';
import { normalize } from '../domain/text';
import { makeRepo } from './base';

const base = makeRepo<ShoppingItem>(db.shopping);

export interface RecipeSelection {
  recipe: Recipe;
  /** quantas marmitas (porções) quero fazer */
  marmitas: number;
}

/** Soma os ingredientes de várias receitas (g), juntando alimentos repetidos. */
export function sumIngredients(selections: RecipeSelection[]) {
  const acc = new Map<string, { name: string; grams: number; fromRecipeId: string }>();
  for (const { recipe, marmitas } of selections) {
    if (marmitas <= 0) continue;
    const factor = marmitas / (recipe.servings > 0 ? recipe.servings : 1);
    for (const it of recipe.items) {
      const cur = acc.get(it.foodId);
      const grams = it.grams * factor;
      if (cur) cur.grams += grams;
      else acc.set(it.foodId, { name: it.name, grams, fromRecipeId: recipe.id });
    }
  }
  return [...acc.values()].map((v) => ({ ...v, grams: Math.ceil(v.grams) }));
}

export const shoppingRepo = {
  ...base,

  /** Não marcados primeiro, depois por nome. */
  async list(): Promise<ShoppingItem[]> {
    return (await base.all()).sort(
      (a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name, 'pt-BR')
    );
  },

  /** Gera itens a partir das receitas; se já houver o mesmo item (não marcado, mesma unidade), soma. */
  async addFromRecipes(selections: RecipeSelection[]): Promise<number> {
    const items = sumIngredients(selections);
    const existing = (await this.list()).filter((i) => !i.checked);
    for (const it of items) {
      const same = existing.find((e) => normalize(e.name) === normalize(it.name) && (e.unit ?? '') === 'g');
      if (same) await base.update(same.id, { qty: (same.qty ?? 0) + it.grams });
      else await base.create({ name: it.name, qty: it.grams, unit: 'g', checked: false, fromRecipeId: it.fromRecipeId });
    }
    return items.length;
  },

  async clearChecked(): Promise<string[]> {
    const ids = (await this.list()).filter((i) => i.checked).map((i) => i.id);
    for (const id of ids) await base.remove(id);
    return ids;
  }
};
