import { useSyncExternalStore } from 'react';
import { syncStatus, type SyncStatus } from './status';

/** online, sincronizando, pendentes, último sync e erro. */
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(syncStatus.subscribe, syncStatus.get);
}
