import { useLiveQuery } from 'dexie-react-hooks';
import type { Profile } from '../db/types';
import { profileRepo } from '../repos/profileRepo';

/** undefined = carregando; null = não existe. */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => (await profileRepo.get()) ?? null, []);
}
