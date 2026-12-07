import { SYNC_STORES, type LoopyDB, type SyncStore } from '../db/schema';
import type { PhotoRef, SyncFields } from '../db/types';
import { UNDO_MS } from '../repos/base';
import { fromRemote, STORE_TO_REMOTE, toRemote } from './mapping';
import { createOutbox } from './outbox';
import { createPhotoSync, type PhotoSync } from './photoSync';
import type { Remote } from './remote';
import { syncStatus } from './status';

type AnyRow = SyncFields & { id: string } & Record<string, unknown>;

const BATCH = 100;
const PAGE = 1000;
const lastPulledKey = (s: SyncStore) => `lastPulled:${s}`;

const photoPaths = (row: Record<string, unknown>): string[] => {
  const list = (row.photos as PhotoRef[] | undefined) ?? [];
  const one = row.photo as PhotoRef | null | undefined;
  return [...list.map((p) => p.path), ...(one ? [one.path] : [])];
};

export interface SyncEngineOptions {
  db: LoopyDB;
  /** null = Supabase não configurado (modo só local) */
  remote: Remote | null;
  now?: () => number;
  isOnline?: () => boolean;
}

export function createSyncEngine({ db, remote, now = Date.now, isOnline = () => navigator.onLine }: SyncEngineOptions) {
  const outbox = createOutbox(db);
  let userId: string | null = null;
  const photos: PhotoSync = createPhotoSync(db, () => remote, () => userId, isOnline);
  let running: Promise<void> | null = null;

  const table = (s: SyncStore) => db.table<AnyRow, string>(s);

  /** Exclusão ainda dentro da janela do "Desfazer"? */
  const inUndoWindow = (r: AnyRow) => !!r.deletedAt && now() - Date.parse(r.deletedAt) < UNDO_MS;

  async function pendingCount() {
    let n = await outbox.count();
    for (const s of SYNC_STORES) n += await table(s).where('dirty').equals(1).count();
    return n;
  }

  async function push(r: Remote, uid: string) {
    for (const s of SYNC_STORES) {
      const dirty = (await table(s).where('dirty').equals(1).toArray()).filter((row) => !inUndoWindow(row) && row.userId !== null);
      for (let i = 0; i < dirty.length; i += BATCH) {
        const batch = dirty.slice(i, i + BATCH);
        await r.upsert(STORE_TO_REMOTE[s], batch.map((row) => toRemote(s, row, uid)));
        const removedPhotos: string[] = [];
        await db.transaction('rw', table(s), async () => {
          for (const row of batch) {
            const cur = await table(s).get(row.id);
            if (!cur || cur.updatedAt !== row.updatedAt) continue; // mudou durante o envio: fica dirty
            if (cur.deletedAt) {
              await table(s).delete(row.id); // servidor confirmou a exclusão
              removedPhotos.push(...photoPaths(cur));
            } else {
              await table(s).update(row.id, { dirty: 0, userId: uid });
            }
          }
        });
        if (removedPhotos.length) {
          await r.removePhotos(removedPhotos).catch(() => undefined);
          await photos.forget(removedPhotos);
        }
      }
    }
  }

  async function pull(r: Remote) {
    for (const s of SYNC_STORES) {
      let since = (await db.settings.get(lastPulledKey(s)))?.value as string | undefined;
      for (;;) {
        const rows = await r.pull(STORE_TO_REMOTE[s], since ?? null, PAGE);
        if (!rows.length) break;
        const forget: string[] = [];
        await db.transaction('rw', table(s), async () => {
          for (const remoteRow of rows) {
            const incoming = fromRemote(s, remoteRow) as AnyRow;
            const local = await table(s).get(incoming.id);
            // last-write-wins: alteração local pendente e mais nova não é sobrescrita
            if (local?.dirty && local.updatedAt > incoming.updatedAt) continue;
            if (incoming.deletedAt) {
              if (local) await table(s).delete(incoming.id);
              forget.push(...photoPaths(incoming));
            } else {
              await table(s).put(incoming);
            }
          }
        });
        if (forget.length) await photos.forget(forget);
        since = rows[rows.length - 1].synced_at as string;
        await db.settings.put({ key: lastPulledKey(s), value: since });
        if (rows.length < PAGE) break;
      }
    }
  }

  /** Modo só local: apaga de vez o que foi excluído há mais tempo que a janela do desfazer. */
  async function purgeLocal() {
    for (const s of SYNC_STORES) {
      const gone = (await table(s).toArray()).filter((r) => r.deletedAt && !inUndoWindow(r));
      await table(s).bulkDelete(gone.map((r) => r.id));
      await photos.forget(gone.flatMap(photoPaths));
    }
  }

  async function runOnce() {
    if (!remote) {
      await purgeLocal();
      syncStatus.set({ enabled: false, pending: 0, error: null });
      return;
    }
    if (!isOnline()) {
      syncStatus.set({ online: false, pending: await pendingCount() });
      return;
    }
    const uid = await remote.userId();
    if (!uid) return;
    userId = uid;
    syncStatus.set({ online: true, syncing: true, error: null });
    try {
      await outbox.flush(remote);
      await photos.uploadPending(remote);
      await push(remote, uid);
      await pull(remote);
      syncStatus.set({ syncing: false, lastSyncAt: now(), error: null, pending: await pendingCount() });
    } catch (e) {
      syncStatus.set({ syncing: false, error: e instanceof Error ? e.message : String(e), pending: await pendingCount() });
      throw e;
    }
  }

  return {
    outbox,
    photos,
    pendingCount,
    setUserId(id: string | null) {
      userId = id;
    },
    /** push → pull. Chamadas simultâneas compartilham a mesma execução. */
    sync(): Promise<void> {
      if (!running) running = runOnce().finally(() => (running = null));
      return running;
    },
    /** Esquece as marcas de pull (próximo sync baixa tudo de novo). */
    async resetPullMarks() {
      await db.settings.bulkDelete(SYNC_STORES.map(lastPulledKey));
    }
  };
}

export type SyncEngine = ReturnType<typeof createSyncEngine>;
