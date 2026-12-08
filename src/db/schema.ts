import Dexie, { type Table } from 'dexie';
import type {
  AgendaEvent, CachedPhoto, Checkin, Exercise, Food, FoodFavorite, Habit, HabitLog, Meal, Measurement, Note, OutboxOp,
  Profile, ProgressPhoto, Recipe, RoutineBlock, Setting, ShoppingItem, Template, WaterEntry, Workout
} from './types';
import { seedInto } from './seed';

export class LoopyDB extends Dexie {
  profile!: Table<Profile, string>;
  foods!: Table<Food, string>;
  favorites!: Table<FoodFavorite, string>;
  meals!: Table<Meal, string>;
  water!: Table<WaterEntry, string>;
  exercises!: Table<Exercise, string>;
  workouts!: Table<Workout, string>;
  templates!: Table<Template, string>;
  events!: Table<AgendaEvent, string>;
  notes!: Table<Note, string>;
  routine!: Table<RoutineBlock, string>;
  recipes!: Table<Recipe, string>;
  shopping!: Table<ShoppingItem, string>;
  measurements!: Table<Measurement, string>;
  habits!: Table<Habit, string>;
  habitLogs!: Table<HabitLog, string>;
  checkins!: Table<Checkin, string>;
  progressPhotos!: Table<ProgressPhoto, string>;
  settings!: Table<Setting, string>;
  photoCache!: Table<CachedPhoto, string>;
  outbox!: Table<OutboxOp, number>;

  constructor(name = 'loopy') {
    super(name);
    // Booleanos não são indexáveis no IndexedDB: dirty é 0|1 e os filtros de pinned/done/checked são em memória.
    this.version(1).stores({
      profile: 'id, dirty',
      foods: 'id, name, barcode, dirty',
      meals: 'id, date, type, dirty',
      water: 'id, date, dirty',
      exercises: 'id, name, category, dirty',
      workouts: 'id, date, dirty',
      templates: 'id, name, dirty',
      events: 'id, start, dirty',
      notes: 'id, updatedAt, dirty',
      routine: 'id, weekday, dirty',
      recipes: 'id, name, dirty',
      shopping: 'id, dirty',
      measurements: 'id, date, dirty',
      settings: 'key',
      photoCache: 'path, lastAccess, pending',
      outbox: '++seq, kind'
    });
    // Fase 2: favoritos de alimentos
    this.version(2).stores({ favorites: 'id, foodId, dirty' });
    // Fase 4: hábitos, check-in matinal, fotos de progresso; eventos importados (.ics) por icsUid
    this.version(3).stores({
      habits: 'id, dirty',
      habitLogs: 'id, habitId, date, [habitId+date], dirty',
      checkins: 'id, date, dirty',
      progressPhotos: 'id, takenOn, dirty',
      events: 'id, start, icsUid, dirty'
    });
    this.on('populate', (tx) => seedInto(tx));
  }
}

export const db = new LoopyDB();

/** Stores sincronizadas com o Supabase (na ordem do push/pull). */
export const SYNC_STORES = [
  'profile', 'foods', 'favorites', 'exercises', 'meals', 'water', 'workouts', 'templates',
  'events', 'notes', 'routine', 'recipes', 'shopping', 'measurements', 'habits', 'habitLogs', 'checkins', 'progressPhotos'
] as const;
export type SyncStore = (typeof SYNC_STORES)[number];
