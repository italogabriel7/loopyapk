import { SYNC_STORES, type LoopyDB } from './schema';
import { notifyLocalChange } from '../sync/changes';

export interface BackupFile {
  app: 'loopy';
  version: 1;
  exportedAt: string;
  tables: Record<string, unknown[]>;
  photos: { path: string; type: string; base64: string }[];
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Exporta todas as tabelas sincronizadas + fotos em cache (base64). */
export async function exportBackup(db: LoopyDB): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {};
  for (const s of SYNC_STORES) {
    tables[s] = (await db.table(s).toArray()).filter((r: { deletedAt?: string | null }) => !r.deletedAt);
  }
  const photos = [];
  for (const p of await db.photoCache.toArray()) {
    photos.push({ path: p.path, type: p.blob.type || 'image/webp', base64: await blobToBase64(p.blob) });
  }
  return { app: 'loopy', version: 1, exportedAt: new Date().toISOString(), tables, photos };
}

/** Substitui os dados locais pelo backup. Tudo volta como "dirty" para subir ao servidor no próximo sync. */
export async function importBackup(db: LoopyDB, data: BackupFile): Promise<void> {
  if (data?.app !== 'loopy' || data.version !== 1) throw new Error('Arquivo de backup inválido');
  await db.transaction('rw', [...SYNC_STORES.map((s) => db.table(s)), db.photoCache], async () => {
    for (const s of SYNC_STORES) {
      const rows = (data.tables[s] ?? []) as Record<string, unknown>[];
      await db.table(s).clear();
      // dados globais (seed) não sobem; o resto fica pendente para sincronizar
      await db.table(s).bulkPut(rows.map((r) => ({ ...r, dirty: r.userId === null ? 0 : 1 })));
    }
    await db.photoCache.clear();
    await db.photoCache.bulkPut(
      data.photos.map((p) => {
        const blob = base64ToBlob(p.base64, p.type);
        return { path: p.path, blob, size: blob.size, lastAccess: Date.now(), pending: 1 as const };
      })
    );
  });
  notifyLocalChange();
}

export function downloadJSON(data: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
