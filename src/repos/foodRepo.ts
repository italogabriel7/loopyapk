import { db } from '../db/schema';
import type { Food } from '../db/types';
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
      for (const it of m.items) if (!ids.includes(it.foodId)) ids.push(it.foodId);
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
  }
};
