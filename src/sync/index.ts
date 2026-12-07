import { db } from '../db/schema';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { onLocalChange } from './changes';
import { supabaseRemote } from './remote';
import { syncStatus } from './status';
import { createSyncEngine } from './syncEngine';

/** Instância única usada pelo app. */
export const engine = createSyncEngine({
  db,
  remote: isSupabaseConfigured ? supabaseRemote(supabase) : null
});

export const outbox = engine.outbox;
export const photoSync = engine.photos;

const safeSync = () => engine.sync().catch(() => undefined);

let started = false;
/** Liga os gatilhos: abrir o app, voltar a internet, a cada 60 s visível e 2 s depois de cada alteração. */
export function startSync() {
  if (started) return;
  started = true;
  syncStatus.set({ enabled: isSupabaseConfigured });

  let debounce: ReturnType<typeof setTimeout> | undefined;
  onLocalChange(() => {
    void engine.pendingCount().then((pending) => syncStatus.set({ pending }));
    clearTimeout(debounce);
    debounce = setTimeout(safeSync, 2000);
  });

  window.addEventListener('online', () => {
    syncStatus.set({ online: true });
    void safeSync();
  });
  window.addEventListener('offline', () => syncStatus.set({ online: false }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void safeSync();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') void safeSync();
  }, 60_000);

  void safeSync();
}

export { syncStatus };
