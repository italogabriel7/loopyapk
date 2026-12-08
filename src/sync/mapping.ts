import type { SyncStore } from '../db/schema';

export const STORE_TO_REMOTE: Record<SyncStore, string> = {
  profile: 'profiles',
  foods: 'foods',
  favorites: 'food_favorites',
  exercises: 'exercises',
  meals: 'meals',
  water: 'water_entries',
  workouts: 'workouts',
  templates: 'workout_templates',
  events: 'events',
  notes: 'notes',
  routine: 'routine_blocks',
  recipes: 'recipes',
  shopping: 'shopping_items',
  measurements: 'measurements',
  habits: 'habits',
  habitLogs: 'habit_logs',
  checkins: 'checkins',
  progressPhotos: 'progress_photos'
};

export type RemoteRow = Record<string, unknown>;
type LocalRow = Record<string, unknown>;

/** kcalPer100 → kcal_per_100, bodyFatPct → body_fat_pct */
export const toSnake = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1_$2').replace(/([a-zA-Z])(\d)/g, '$1_$2').toLowerCase();
/** kcal_per_100 → kcalPer100 */
export const toCamel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());

const TIMESTAMP_FIELDS = new Set(['createdAt', 'updatedAt', 'deletedAt', 'start', 'end']);
const LOCAL_ONLY = new Set(['dirty', 'userId', 'syncedAt']);

/** Linha do Dexie → linha do Supabase. Listas (jsonb) mantêm as chaves internas em camelCase. */
export function toRemote(store: SyncStore, row: LocalRow, userId: string): RemoteRow {
  const out: RemoteRow = {};
  for (const [k, v] of Object.entries(row)) {
    if (LOCAL_ONLY.has(k)) continue;
    if (k === 'photos') {
      out.photo_paths = ((v as { path: string }[] | undefined) ?? []).map((p) => p.path);
      continue;
    }
    if (store === 'profile' && k === 'photo') {
      out.photo_path = (v as { path: string } | null | undefined)?.path ?? null;
      continue;
    }
    out[toSnake(k)] = v === undefined ? null : v;
  }
  if (store === 'profile') out.id = userId;
  return out;
}

/** Linha do Supabase → linha do Dexie (dirty = 0). */
export function fromRemote(store: SyncStore, r: RemoteRow): LocalRow {
  const out: LocalRow = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === 'synced_at') continue;
    if (k === 'photo_paths') {
      out.photos = ((v as string[] | null) ?? []).map((path) => ({ path }));
      continue;
    }
    if (store === 'profile' && k === 'photo_path') {
      out.photo = v ? { path: v as string } : null;
      continue;
    }
    const key = toCamel(k);
    out[key] = TIMESTAMP_FIELDS.has(key) && typeof v === 'string' ? new Date(v).toISOString() : v;
  }
  if (store === 'profile') out.id = 'me';
  out.dirty = 0;
  return out;
}
