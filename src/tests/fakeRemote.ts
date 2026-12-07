import type { ReminderRow } from '../db/types';
import type { RemoteRow } from '../sync/mapping';
import type { Remote } from '../sync/remote';

/** Supabase em memória, com as mesmas regras do trigger (LWW + synced_at do servidor). */
export class FakeRemote implements Remote {
  tables = new Map<string, Map<string, RemoteRow>>();
  photos = new Map<string, Blob>();
  reminders: (ReminderRow & { sent: boolean; acked: boolean })[] = [];
  private clock = 0;
  constructor(public uid: string | null = 'user-1') {}

  table(name: string) {
    if (!this.tables.has(name)) this.tables.set(name, new Map());
    return this.tables.get(name)!;
  }
  private tick() {
    return new Date(Date.UTC(2026, 0, 1) + ++this.clock).toISOString();
  }

  async userId() { return this.uid; }

  async upsert(table: string, rows: RemoteRow[]) {
    const t = this.table(table);
    for (const r of rows) {
      const old = t.get(r.id as string);
      if (old && (r.updated_at as string) < (old.updated_at as string)) continue; // LWW
      t.set(r.id as string, { ...old, ...r, user_id: old?.user_id ?? this.uid, synced_at: this.tick() });
    }
  }

  async pull(table: string, since: string | null, limit: number) {
    return [...this.table(table).values()]
      .filter((r) => !since || (r.synced_at as string) > since)
      .sort((a, b) => (a.synced_at as string).localeCompare(b.synced_at as string))
      .slice(0, limit);
  }

  async uploadPhoto(path: string, blob: Blob) { this.photos.set(path, blob); }
  async downloadPhoto(path: string) {
    const b = this.photos.get(path);
    if (!b) throw new Error('404');
    return b;
  }
  async removePhotos(paths: string[]) { paths.forEach((p) => this.photos.delete(p)); }

  async replaceReminders(eventId: string, rows: ReminderRow[]) {
    this.reminders = this.reminders.filter((r) => r.eventId !== eventId || r.sent);
    this.reminders.push(...rows.map((r) => ({ ...r, sent: false, acked: false })));
  }
  async cancelReminders(eventId: string) {
    this.reminders = this.reminders.filter((r) => r.eventId !== eventId || r.sent);
  }
  async insertReminder(row: ReminderRow) { this.reminders.push({ ...row, sent: false, acked: false }); }
  async ackReminder(id: string) {
    const r = this.reminders.find((x) => x.id === id);
    if (r) r.acked = true;
  }
}
