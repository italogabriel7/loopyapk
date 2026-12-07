import type { Table, UpdateSpec } from 'dexie';
import type { SyncFields } from '../db/types';
import { notifyLocalChange } from '../sync/changes';

export const nowISO = () => new Date().toISOString();
export const newId = (): string => crypto.randomUUID();

/** Janela do "Desfazer": exclusões mais novas que isso ainda não sobem. */
export const UNDO_MS = 6000;

export type Row = SyncFields & { id: string };
/** O que o chamador informa ao criar (sem campos de sync). */
export type NewRow<T extends Row> = Omit<T, keyof SyncFields | 'id'> & { id?: string };
export type Patch<T extends Row> = Partial<Omit<T, keyof SyncFields | 'id'>>;

export const alive = <T extends { deletedAt?: string | null }>(r: T | undefined): r is T => !!r && !r.deletedAt;

/** CRUD comum sobre uma tabela do Dexie com campos de sync e soft delete. */
export function makeRepo<T extends Row>(table: Table<T, string>) {
  return {
    table,

    async create(data: NewRow<T>): Promise<T> {
      const t = nowISO();
      const row = { ...data, id: data.id ?? newId(), createdAt: t, updatedAt: t, deletedAt: null, dirty: 1 } as unknown as T;
      await table.add(row);
      notifyLocalChange();
      return row;
    },

    async update(id: string, patch: Patch<T>): Promise<void> {
      await table.update(id, { ...patch, updatedAt: nowISO(), dirty: 1 } as unknown as UpdateSpec<T>);
      notifyLocalChange();
    },

    /** Soft delete: some da UI na hora; o sync apaga de verdade depois da janela do desfazer. */
    async remove(id: string): Promise<void> {
      const t = nowISO();
      await table.update(id, { deletedAt: t, updatedAt: t, dirty: 1 } as unknown as UpdateSpec<T>);
      notifyLocalChange();
    },

    /** Desfazer exclusão. */
    async restore(id: string): Promise<void> {
      await table.update(id, { deletedAt: null, updatedAt: nowISO(), dirty: 1 } as unknown as UpdateSpec<T>);
      notifyLocalChange();
    },

    async get(id: string): Promise<T | undefined> {
      const r = await table.get(id);
      return alive(r) ? r : undefined;
    },

    async all(): Promise<T[]> {
      return (await table.toArray()).filter(alive);
    }
  };
}
