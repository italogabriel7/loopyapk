import { db } from '../db/schema';
import { settings } from '../db/settings';
import type { AgendaEvent, Profile, ReminderRow, RoutineBlock, Template } from '../db/types';
import { nextOccurrences } from '../domain/recurrence';
import { plannedTemplate } from '../domain/weeklyPlan';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { eventRepo } from '../repos/eventRepo';
import { ROUTINE_LABEL } from '../repos/routineRepo';
import { engine, outbox } from '../sync';

// ---------------------------------------------------------------------------
// Permissão e inscrição (Web Push)
// ---------------------------------------------------------------------------

const VAPID = import.meta.env.VITE_VAPID_PUBLIC;

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const notificationPermission = (): NotificationPermission | 'unsupported' =>
  'Notification' in window ? Notification.permission : 'unsupported';

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Só chamar depois de um clique ("Ativar lembretes"). */
export async function requestPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return 'denied';
  return Notification.requestPermission();
}

/** Inscreve este aparelho no push e registra a subscription no Supabase. */
export async function subscribe(): Promise<'ok' | 'sem-vapid' | 'sem-supabase'> {
  if (!isSupabaseConfigured) return 'sem-supabase';
  if (!VAPID) return 'sem-vapid';
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID) }));
  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      endpoint: sub.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
      device_label: deviceLabel(),
      updated_at: new Date().toISOString(),
      deleted_at: null
    },
    { onConflict: 'endpoint' }
  );
  if (error) throw new Error(error.message);
  await settings.set('pushEnabled', true);
  return 'ok';
}

export async function unsubscribe() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    if (isSupabaseConfigured) await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
  await settings.set('pushEnabled', false);
}

function deviceLabel() {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad/i.test(ua)) return 'iOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac/i.test(ua)) return 'Mac';
  return 'Navegador';
}

/** Notificação local na hora + um push real pelo servidor (chega em até 1 min). */
export async function testNotification() {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('Loopy', { body: 'Notificações funcionando ✓', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'teste' });
  if (isSupabaseConfigured && (await settings.get('pushEnabled', false))) {
    await outbox.enqueue({
      kind: 'reminder.insert',
      reminder: {
        id: crypto.randomUUID(),
        eventId: crypto.randomUUID(),
        fireAt: new Date().toISOString(),
        title: 'Loopy (push)',
        body: 'Este veio do servidor ✓',
        url: '/configuracoes'
      }
    });
    void engine.sync().catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// Agendamento (tabela reminders, via outbox; funciona offline e sobe depois)
// ---------------------------------------------------------------------------

const OCCURRENCES = 10;
const localKey = (eventId: string) => `reminders:${eventId}`;

function reminderBody(at: Date, minutesBefore: number, allDay: boolean) {
  const hora = at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (allDay) return 'Hoje';
  if (minutesBefore === 0) return `Agora, ${hora}`;
  if (minutesBefore < 60) return `Em ${minutesBefore} min (${hora})`;
  if (minutesBefore < 1440) return `Em ${minutesBefore / 60} h (${hora})`;
  return `Amanhã, ${at.toLocaleDateString('pt-BR', { weekday: 'long' })} às ${hora}`;
}

/** Linhas de reminders para as próximas ocorrências (só disparos no futuro). */
export function buildReminders(e: AgendaEvent, now = new Date()): ReminderRow[] {
  if (e.done || e.deletedAt || e.remindMinutesBefore.length === 0) return [];
  // Ocorrências que começam no futuro (dia inteiro: inclui hoje, cujo lembrete é às 08:00).
  const from = e.allDay ? new Date(now.getTime() - 24 * 3600_000) : now;
  const occ = nextOccurrences(e, from, OCCURRENCES + 1);
  const rows: ReminderRow[] = [];
  for (const at of occ) {
    const base = e.allDay ? new Date(at.getFullYear(), at.getMonth(), at.getDate(), 8, 0) : at;
    for (const m of e.remindMinutesBefore) {
      const fire = new Date(base.getTime() - m * 60_000);
      if (fire > now) {
        rows.push({ id: crypto.randomUUID(), eventId: e.id, fireAt: fire.toISOString(), title: e.title, body: reminderBody(base, m, e.allDay), url: `/agenda/${e.id}` });
      }
    }
  }
  return rows.sort((a, b) => a.fireAt.localeCompare(b.fireAt)).slice(0, OCCURRENCES * e.remindMinutesBefore.length);
}

/** Apaga os lembretes pendentes do evento e agenda de novo. */
export async function scheduleEvent(e: AgendaEvent) {
  const rows = buildReminders(e);
  await settings.set(localKey(e.id), rows);
  if (isSupabaseConfigured) await outbox.enqueue({ kind: 'reminders.replace', eventId: e.id, reminders: rows });
  const ids = rows.map((r) => r.id);
  if (ids.join() !== e.pushIds.join()) await eventRepo.update(e.id, { pushIds: ids });
  armLocalTimers();
}

export async function cancelEvent(eventId: string) {
  await settings.remove(localKey(eventId));
  if (isSupabaseConfigured) await outbox.enqueue({ kind: 'reminders.cancel', eventId });
  armLocalTimers();
}

/** "Adiar 10 min" vindo da URL /agenda/:id?adiar=10. */
export async function snoozeEvent(e: AgendaEvent, minutes = 10) {
  const row: ReminderRow = {
    id: crypto.randomUUID(),
    eventId: e.id,
    fireAt: new Date(Date.now() + minutes * 60_000).toISOString(),
    title: e.title,
    body: `Adiado ${minutes} min`,
    url: `/agenda/${e.id}`
  };
  const cur = await settings.get<ReminderRow[]>(localKey(e.id), []);
  await settings.set(localKey(e.id), [...cur, row]);
  if (isSupabaseConfigured) await outbox.enqueue({ kind: 'reminder.insert', reminder: row });
  armLocalTimers();
}

/** Lembrete semanal no início de um bloco da rotina (próximas 10 semanas). */
export async function scheduleRoutineBlock(b: RoutineBlock) {
  if (!b.remind || b.deletedAt) return cancelEvent(b.id);
  const now = new Date();
  const [h, m] = b.startTime.split(':').map(Number);
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
  first.setDate(first.getDate() + ((b.weekday - first.getDay() + 7) % 7));
  const rows: ReminderRow[] = nextOccurrences({ start: first.toISOString(), repeat: 'weekly' }, now, OCCURRENCES).map((at) => ({
    id: crypto.randomUUID(),
    eventId: b.id,
    fireAt: at.toISOString(),
    title: `${ROUTINE_LABEL[b.type]}${b.title ? `: ${b.title}` : ''}`,
    body: `Começa agora (${b.startTime}–${b.endTime})`,
    url: '/rotina'
  }));
  await settings.set(localKey(b.id), rows);
  if (isSupabaseConfigured) await outbox.enqueue({ kind: 'reminders.replace', eventId: b.id, reminders: rows });
  armLocalTimers();
}

// ids fixos (reminders.event_id é uuid): um "evento" para a água e outro para o treino do dia
export const WATER_REMINDER_ID = '00000000-0000-4000-8000-00000000a001';
export const WORKOUT_REMINDER_ID = '00000000-0000-4000-8000-00000000a002';
const REMINDER_DAYS = 3;

/** Horários de água: a cada `hours` h, de 08:00 a 22:00, nos próximos 3 dias. Puro, para teste. */
export function waterReminderTimes(hours: number, now = new Date(), days = REMINDER_DAYS): Date[] {
  const out: Date[] = [];
  if (!(hours >= 1 && hours <= 6)) return out;
  for (let d = 0; d < days; d++) {
    for (let h = 8; h <= 22; h += hours) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h, 0);
      if (at > now) out.push(at);
    }
  }
  return out;
}

async function replaceFixed(id: string, rows: ReminderRow[]) {
  await settings.set(localKey(id), rows);
  if (isSupabaseConfigured) await outbox.enqueue({ kind: 'reminders.replace', eventId: id, reminders: rows });
  armLocalTimers();
}

export async function scheduleWaterReminders(profile: Profile) {
  const hours = profile.settings.waterReminderHours;
  if (!hours) return cancelEvent(WATER_REMINDER_ID);
  const rows = waterReminderTimes(hours).map((at) => ({
    id: crypto.randomUUID(),
    eventId: WATER_REMINDER_ID,
    fireAt: at.toISOString(),
    title: 'Hora da água',
    body: 'Um copo agora ajuda a bater a meta.',
    url: '/'
  }));
  await replaceFixed(WATER_REMINDER_ID, rows);
}

/** Lembrete do treino do dia (só nos dias com ficha na rotina semanal), próximos 7 dias. */
export async function scheduleWorkoutReminder(profile: Profile, templates: Template[]) {
  const time = profile.settings.workoutReminderTime;
  if (!time) return cancelEvent(WORKOUT_REMINDER_ID);
  const [h, m] = time.split(':').map(Number);
  const now = new Date();
  const rows: ReminderRow[] = [];
  for (let d = 0; d < 7; d++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h, m);
    const t = plannedTemplate(profile, at.getDay(), templates);
    if (!t || at <= now) continue;
    rows.push({ id: crypto.randomUUID(), eventId: WORKOUT_REMINDER_ID, fireAt: at.toISOString(), title: `Treino de hoje: ${t.name}`, body: 'Toque para começar.', url: '/?start=treino' });
  }
  await replaceFixed(WORKOUT_REMINDER_ID, rows);
}

/** Ao abrir o app: renova lembretes repetidos que estão acabando (ex.: depois de 10 ocorrências). */
export async function refreshRecurringReminders() {
  const now = new Date().toISOString();
  for (const e of await eventRepo.all()) {
    if (e.done || e.repeat === 'none' || !e.remindMinutesBefore.length) continue;
    const rows = await settings.get<ReminderRow[]>(localKey(e.id), []);
    if (rows.filter((r) => r.fireAt > now).length < 3) await scheduleEvent(e);
  }
  for (const b of (await db.routine.toArray()).filter((x) => x.remind && !x.deletedAt)) {
    const rows = await settings.get<ReminderRow[]>(localKey(b.id), []);
    if (rows.filter((r) => r.fireAt > now).length < 3) await scheduleRoutineBlock(b);
  }
  const profile = await db.profile.get('me');
  if (profile && !profile.deletedAt) {
    const water = await settings.get<ReminderRow[]>(localKey(WATER_REMINDER_ID), []);
    if (profile.settings.waterReminderHours && water.filter((r) => r.fireAt > now).length < 4) await scheduleWaterReminders(profile);
    const wk = await settings.get<ReminderRow[]>(localKey(WORKOUT_REMINDER_ID), []);
    if (profile.settings.workoutReminderTime && wk.filter((r) => r.fireAt > now).length < 2) {
      await scheduleWorkoutReminder(profile, (await db.templates.toArray()).filter((t) => !t.deletedAt));
    }
  }
}

// ---------------------------------------------------------------------------
// Fallback com o app aberto: dispara localmente e marca acked para o servidor não repetir
// ---------------------------------------------------------------------------

const fired = new Set<string>();
let timer: ReturnType<typeof setInterval> | undefined;

async function checkDue() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const now = Date.now();
  const all = await db.settings.where('key').startsWith('reminders:').toArray();
  for (const s of all) {
    for (const r of s.value as ReminderRow[]) {
      const t = Date.parse(r.fireAt);
      if (t <= now && now - t < 90_000 && !fired.has(r.id)) {
        fired.add(r.id);
        const reg = await navigator.serviceWorker.ready;
        const options: NotificationOptions & { actions?: { action: string; title: string }[] } = {
          body: r.body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag: r.eventId,
          data: { url: r.url, eventId: r.eventId, title: r.title, body: r.body },
          actions: r.url.startsWith('/agenda/') ? [{ action: 'done', title: 'Concluir' }, { action: 'snooze', title: 'Adiar 10 min' }] : []
        };
        await reg.showNotification(r.title, options);
        if (isSupabaseConfigured) {
          await outbox.enqueue({ kind: 'reminder.ack', id: r.id });
          void engine.sync().catch(() => undefined);
        }
      }
    }
  }
}

export function armLocalTimers() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (timer) return;
  timer = setInterval(() => void checkDue().catch(() => undefined), 15_000);
  void checkDue().catch(() => undefined);
}
