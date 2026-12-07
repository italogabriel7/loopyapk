import { db } from './schema';

/** Preferências locais do aparelho (não sincronizam). */
export const settings = {
  async get<T>(key: string, fallback: T): Promise<T> {
    const row = await db.settings.get(key);
    return row === undefined ? fallback : (row.value as T);
  },
  async set(key: string, value: unknown) {
    await db.settings.put({ key, value });
  },
  async remove(key: string) {
    await db.settings.delete(key);
  }
};
