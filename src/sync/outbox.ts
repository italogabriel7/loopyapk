import type { LoopyDB } from '../db/schema';
import type { OutboxOp, ReminderRow } from '../db/types';
import { notifyLocalChange } from './changes';
import type { Remote } from './remote';

type NewOp = OutboxOp extends infer O ? (O extends OutboxOp ? Omit<O, 'seq' | 'createdAt'> : never) : never;

/**
 * Fila de operações que não são "uma linha de tabela" (agendamento de lembretes).
 * As linhas comuns usam o campo dirty; a outbox guarda o resto até haver internet.
 */
export function createOutbox(db: LoopyDB) {
  return {
    async enqueue(op: NewOp) {
      // Para o mesmo evento, só a última substituição/cancelamento importa.
      if (op.kind === 'reminders.replace' || op.kind === 'reminders.cancel') {
        const old = await db.outbox
          .filter((o) => (o.kind === 'reminders.replace' || o.kind === 'reminders.cancel') && o.eventId === op.eventId)
          .primaryKeys();
        await db.outbox.bulkDelete(old);
      }
      await db.outbox.add({ ...op, createdAt: new Date().toISOString() } as OutboxOp);
      notifyLocalChange();
    },

    count() {
      return db.outbox.count();
    },

    /** Executa em ordem; para no primeiro erro (fica para o próximo sync). */
    async flush(remote: Remote) {
      const ops = await db.outbox.orderBy('seq').toArray();
      for (const op of ops) {
        await run(remote, op);
        await db.outbox.delete(op.seq!);
      }
    }
  };
}

async function run(remote: Remote, op: OutboxOp) {
  switch (op.kind) {
    case 'reminders.replace': return remote.replaceReminders(op.eventId, op.reminders as ReminderRow[]);
    case 'reminders.cancel': return remote.cancelReminders(op.eventId);
    case 'reminder.insert': return remote.insertReminder(op.reminder);
    case 'reminder.ack': return remote.ackReminder(op.id);
  }
}
