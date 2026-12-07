// Estado do sync observável pela UI (useSyncExternalStore).
export interface SyncStatus {
  online: boolean;
  syncing: boolean;
  pending: number;
  lastSyncAt: number | null;
  error: string | null;
  /** false quando o .env não tem Supabase: o app funciona só local */
  enabled: boolean;
}

let state: SyncStatus = {
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  syncing: false,
  pending: 0,
  lastSyncAt: null,
  error: null,
  enabled: true
};
const listeners = new Set<() => void>();

export const syncStatus = {
  get: () => state,
  set(patch: Partial<SyncStatus>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  }
};
