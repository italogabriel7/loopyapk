import { db } from '../db/schema';
import type { Food, FoodFavorite } from '../db/types';
import { matches, normalize } from '../domain/text';
import { alive, makeRepo } from './base';

const base = makeRepo<Food>(db.foods);

export const foodRepo = {
  ...base,

  /** Busca sem acento e sem caixa; alimentos recentes primeiro. */
  async search(query: string, limit = 50): Promise<Food[]> {
    const all = await base.all();
    const recent = await this.recentIds();
    const rank = (f: Food) => {
      const r = recent.indexOf(f.id);
      return r === -1 ? 1000 : r;
    };
    const q = query.trim();
    const list = q ? all.filter((f) => matches(f.name, q) || f.barcode === q) : all;
    return list
      .sort((a, b) => {
        const d = rank(a) - rank(b);
        if (d) return d;
        if (q) {
          // começa com a busca vem antes
          const sa = normalize(a.name).startsWith(normalize(q)) ? 0 : 1;
          const sb = normalize(b.name).startsWith(normalize(q)) ? 0 : 1;
          if (sa !== sb) return sa - sb;
        }
        return a.name.localeCompare(b.name, 'pt-BR');
      })
      .slice(0, limit);
  },

  /** ids dos alimentos usados nas últimas refeições (mais recente primeiro). */
  async recentIds(max = 12): Promise<string[]> {
    const meals = (await db.meals.toArray()).filter(alive).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const ids: string[] = [];
    for (const m of meals) {
      for (const it of m.items) if (it.foodId && !ids.includes(it.foodId)) ids.push(it.foodId);
      if (ids.length >= max) break;
    }
    return ids.slice(0, max);
  },

  async byBarcode(code: string): Promise<Food | undefined> {
    const list = await db.foods.where('barcode').equals(code).toArray();
    return list.find(alive);
  },

  async map(): Promise<Map<string, Food>> {
    return new Map((await db.foods.toArray()).map((f) => [f.id, f]));
  },

  /**
   * Últimos alimentos distintos registrados (mais recente primeiro), com as gramas
   * usadas da última vez: é a porção do "+" de 1 toque.
   */
  async recents(max = 20): Promise<{ food: Food; grams: number }[]> {
    const meals = (await db.meals.toArray()).filter(alive).sort((a, b) => (b.date + b.time + b.updatedAt).localeCompare(a.date + a.time + a.updatedAt));
    const foods = await this.map();
    const out: { food: Food; grams: number }[] = [];
    const seen = new Set<string>();
    for (const m of meals) {
      for (const it of [...m.items].reverse()) {
        if (seen.has(it.foodId)) continue;
        seen.add(it.foodId);
        const food = foods.get(it.foodId);
        if (alive(food)) out.push({ food, grams: it.grams });
        if (out.length >= max) return out;
      }
    }
    return out;
  },

  /** Gramas usadas da última vez com este alimento (ou a porção padrão, ou 100 g). */
  async lastGrams(food: Food): Promise<number> {
    const r = (await this.recents(200)).find((x) => x.food.id === food.id);
    return r?.grams ?? food.portionGrams ?? 100;
  },

  /**
   * Alimentos para o "o que eu como agora?": os mais registrados (com a porção usual),
   * depois favoritos, completando com a base até `max`.
   */
  async forSuggestion(max = 30): Promise<{ food: Food; grams: number }[]> {
    const foods = await this.map();
    const count = new Map<string, number>();
    const grams = new Map<string, number>();
    const meals = (await db.meals.toArray()).filter(alive).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    for (const m of meals) {
      for (const it of m.items) {
        if (!it.foodId) continue;
        count.set(it.foodId, (count.get(it.foodId) ?? 0) + 1);
        grams.set(it.foodId, it.grams);
      }
    }
    const favs = (await db.favorites.toArray()).filter(alive).map((f) => f.foodId);
    const ids = [...[...count].sort((a, b) => b[1] - a[1]).map(([id]) => id), ...favs, ...[...foods.keys()]];
    const out: { food: Food; grams: number }[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
      const food = foods.get(id);
      if (seen.has(id) || !alive(food)) continue;
      seen.add(id);
      out.push({ food, grams: grams.get(id) ?? food.portionGrams ?? 100 });
      if (out.length >= max) break;
    }
    return out;
  }
};

const favBase = makeRepo<FoodFavorite>(db.favorites);

export const favoriteRepo = {
  ...favBase,

  async ids(): Promise<Set<string>> {
    return new Set((await favBase.all()).map((f) => f.foodId));
  },

  /** Favoritos com o alimento, em ordem alfabética. */
  async list(): Promise<{ food: Food; fav: FoodFavorite }[]> {
    const foods = await foodRepo.map();
    return (await favBase.all())
      .map((fav) => ({ fav, food: foods.get(fav.foodId) }))
      .filter((x): x is { fav: FoodFavorite; food: Food } => alive(x.food))
      .sort((a, b) => a.food.name.localeCompare(b.food.name, 'pt-BR'));
  },

  /** Liga/desliga a estrela. Reaproveita a linha (mesmo apagada) para não duplicar. Devolve o novo estado. */
  async toggle(foodId: string, defaultGrams?: number): Promise<boolean> {
    const rows = await db.favorites.where('foodId').equals(foodId).toArray();
    const on = rows.find(alive);
    if (on) {
      await favBase.remove(on.id);
      return false;
    }
    const old = rows[0];
    if (old) {
      await favBase.restore(old.id);
      if (defaultGrams) await favBase.update(old.id, { defaultGrams });
    } else {
      await favBase.create({ foodId, defaultGrams: defaultGrams ?? null });
    }
    return true;
  }
};
