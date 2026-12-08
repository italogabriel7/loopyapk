import { db } from '../db/schema';
import type { ProgressPhoto } from '../db/types';
import { makeRepo } from './base';

const base = makeRepo<ProgressPhoto>(db.progressPhotos);

export const progressPhotoRepo = {
  ...base,

  /** Mais antigas primeiro. */
  async list(): Promise<ProgressPhoto[]> {
    return (await base.all()).sort((a, b) => a.takenOn.localeCompare(b.takenOn));
  },

  /** Agrupa por mês (yyyy-MM), em ordem. */
  async byMonth(): Promise<Map<string, ProgressPhoto[]>> {
    const m = new Map<string, ProgressPhoto[]>();
    for (const p of await this.list()) {
      const k = p.takenOn.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  }
};
