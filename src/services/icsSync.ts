import { settings } from '../db/settings';
import { feedKey, parseIcs } from '../lib/agenda/importIcs';
import { invokeAI } from '../lib/ai';
import { isSupabaseConfigured } from '../lib/supabase';
import { eventRepo } from '../repos/eventRepo';
import { profileRepo } from '../repos/profileRepo';

const EVERY_MS = 6 * 3600_000;
const lastKey = (url: string) => `icsSync:${feedKey(url)}`;

/** Importa um arquivo .ics escolhido pela pessoa (sem apagar nada). */
export async function importIcsFile(file: File) {
  const text = await file.text();
  return eventRepo.importIcs(parseIcs(text, feedKey(`arquivo:${file.name}`)), feedKey(`arquivo:${file.name}`));
}

/** Baixa (pela Edge Function) e aplica uma agenda assinada. */
export async function syncIcsUrl(url: string) {
  const { ics } = await invokeAI<{ ics: string }>('ics-sync', { url });
  const feed = feedKey(url);
  const r = await eventRepo.importIcs(parseIcs(ics, feed), feed, true);
  await settings.set(lastKey(url), Date.now());
  return r;
}

/** Ao abrir o app e de hora em hora: sincroniza as assinaturas com mais de 6 h. */
export async function syncDueIcs() {
  if (!isSupabaseConfigured || !navigator.onLine) return;
  const urls = (await profileRepo.get())?.settings.icsUrls ?? [];
  for (const url of urls) {
    if (Date.now() - (await settings.get<number>(lastKey(url), 0)) < EVERY_MS) continue;
    await syncIcsUrl(url).catch(() => undefined);
  }
}

let timer: ReturnType<typeof setInterval> | undefined;
export function startIcsScheduler() {
  if (timer) return;
  void syncDueIcs();
  timer = setInterval(() => void syncDueIcs(), 3600_000);
}
