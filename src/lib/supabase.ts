import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** false enquanto o .env não tiver URL e anon key: o app segue funcionando só com o Dexie. */
export const isSupabaseConfigured = Boolean(url && anonKey && !url.includes('SEU-PROJETO'));

// Só a anon/publishable key vai para o front. A chave secreta do servidor NUNCA entra aqui.
export const supabase = createClient(
  isSupabaseConfigured ? url : 'http://localhost:54321',
  isSupabaseConfigured ? anonKey : 'not-configured',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true, // link de "Esqueci a senha"
      storageKey: 'loopy-auth'
    }
  }
);

/** Nomes das tabelas no Supabase (snake_case), na ordem do sync. */
export const REMOTE_TABLES = [
  'profiles',
  'foods',
  'food_favorites',
  'exercises',
  'meals',
  'water_entries',
  'workouts',
  'workout_templates',
  'events',
  'notes',
  'routine_blocks',
  'recipes',
  'shopping_items',
  'measurements',
  'habits',
  'habit_logs',
  'checkins',
  'progress_photos'
] as const;
export type RemoteTable = (typeof REMOTE_TABLES)[number];
