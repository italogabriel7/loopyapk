import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReminderRow } from '../db/types';
import type { RemoteRow } from './mapping';

/** Fotos de progresso ficam num bucket privado à parte; o resto, em "photos". Caminho: {uid}/{tabela}/{id}/{arquivo}. */
export const bucketFor = (path: string) => (path.split('/')[1] === 'progress_photos' ? 'progress-photos' : 'photos');

/** Tudo o que o motor de sync precisa do servidor. Os testes usam uma implementação em memória. */
export interface Remote {
  userId(): Promise<string | null>;
  upsert(table: string, rows: RemoteRow[]): Promise<void>;
  /** Linhas com synced_at > since, em ordem de synced_at. */
  pull(table: string, since: string | null, limit: number): Promise<RemoteRow[]>;
  uploadPhoto(path: string, blob: Blob): Promise<void>;
  downloadPhoto(path: string): Promise<Blob>;
  removePhotos(paths: string[]): Promise<void>;
  replaceReminders(eventId: string, rows: ReminderRow[]): Promise<void>;
  cancelReminders(eventId: string): Promise<void>;
  insertReminder(row: ReminderRow): Promise<void>;
  ackReminder(id: string): Promise<void>;
}

const reminderToRemote = (r: ReminderRow) => ({
  id: r.id,
  event_id: r.eventId,
  fire_at: r.fireAt,
  title: r.title,
  body: r.body,
  url: r.url,
  updated_at: new Date().toISOString()
});

function check<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw new Error(res.error.message);
  return res;
}

export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async userId() {
      const { data } = await client.auth.getSession();
      return data.session?.user.id ?? null;
    },

    async upsert(table, rows) {
      if (!rows.length) return;
      check(await client.from(table).upsert(rows, { onConflict: 'id', defaultToNull: false }));
    },

    async pull(table, since, limit) {
      let q = client.from(table).select('*').order('synced_at', { ascending: true }).limit(limit);
      if (since) q = q.gt('synced_at', since);
      const { data } = check(await q);
      return (data ?? []) as RemoteRow[];
    },

    async uploadPhoto(path, blob) {
      check(await client.storage.from(bucketFor(path)).upload(path, blob, { upsert: true, contentType: blob.type || 'image/webp' }));
    },

    async downloadPhoto(path) {
      const { data } = check(await client.storage.from(bucketFor(path)).download(path));
      if (!data) throw new Error('Foto não encontrada');
      return data;
    },

    async removePhotos(paths) {
      for (const b of new Set(paths.map(bucketFor))) {
        const list = paths.filter((p) => bucketFor(p) === b);
        check(await client.storage.from(b).remove(list));
      }
    },

    async replaceReminders(eventId, rows) {
      check(await client.from('reminders').delete().eq('event_id', eventId).eq('sent', false));
      if (rows.length) check(await client.from('reminders').insert(rows.map(reminderToRemote)));
    },

    async cancelReminders(eventId) {
      check(await client.from('reminders').delete().eq('event_id', eventId).eq('sent', false));
    },

    async insertReminder(row) {
      check(await client.from('reminders').upsert(reminderToRemote(row)));
    },

    async ackReminder(id) {
      check(await client.from('reminders').update({ acked: true }).eq('id', id));
    }
  };
}
