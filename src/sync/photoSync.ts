import type { LoopyDB } from '../db/schema';
import type { PhotoRef } from '../db/types';
import type { Remote } from './remote';

export const PHOTO_CACHE_LIMIT = 200 * 1024 * 1024;

export function createPhotoSync(
  db: LoopyDB,
  getRemote: () => Remote | null,
  getUserId: () => string | null,
  isOnline: () => boolean = () => navigator.onLine
) {
  const inflight = new Map<string, Promise<Blob | undefined>>();

  async function evict(limit = PHOTO_CACHE_LIMIT) {
    let total = 0;
    await db.photoCache.each((p) => { total += p.size; });
    if (total <= limit) return;
    const old = await db.photoCache.orderBy('lastAccess').toArray();
    for (const p of old) {
      if (total <= limit) break;
      if (p.pending) continue; // ainda não subiu: nunca descarta
      await db.photoCache.delete(p.path);
      total -= p.size;
    }
  }

  return {
    /** Guarda a foto (já comprimida) localmente como pendente e devolve a referência. Sobe no próximo sync. */
    async save(blob: Blob, table: string, recordId: string): Promise<PhotoRef> {
      const ext = blob.type === 'image/jpeg' ? 'jpg' : 'webp';
      const path = `${getUserId() ?? 'local'}/${table}/${recordId}/${crypto.randomUUID()}.${ext}`;
      await db.photoCache.put({ path, blob, size: blob.size, lastAccess: Date.now(), pending: 1 });
      await evict();
      return { path };
    },

    /** Blob do cache ou baixado do Storage (e guardado no cache). */
    async get(path: string): Promise<Blob | undefined> {
      const hit = await db.photoCache.get(path);
      if (hit) {
        void db.photoCache.update(path, { lastAccess: Date.now() });
        return hit.blob;
      }
      const remote = getRemote();
      if (!remote || !isOnline()) return undefined;
      if (!inflight.has(path)) {
        inflight.set(
          path,
          remote
            .downloadPhoto(path)
            .then(async (blob) => {
              await db.photoCache.put({ path, blob, size: blob.size, lastAccess: Date.now(), pending: 0 });
              await evict();
              return blob;
            })
            .catch(() => undefined)
            .finally(() => inflight.delete(path))
        );
      }
      return inflight.get(path);
    },

    /** Sobe todas as fotos pendentes. */
    async uploadPending(remote: Remote) {
      const pending = await db.photoCache.where('pending').equals(1).toArray();
      for (const p of pending) {
        await remote.uploadPhoto(p.path, p.blob);
        await db.photoCache.update(p.path, { pending: 0 });
      }
    },

    async forget(paths: string[]) {
      await db.photoCache.bulkDelete(paths);
    },

    pendingCount() {
      return db.photoCache.where('pending').equals(1).count();
    }
  };
}

export type PhotoSync = ReturnType<typeof createPhotoSync>;
