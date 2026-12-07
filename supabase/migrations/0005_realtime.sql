-- =====================================================================
-- Loopy · 0005 · Realtime
-- O app escuta mudanças nas tabelas do usuário e dispara um sync na hora,
-- para o PC e o celular se atualizarem sem esperar os 60 s. O Realtime respeita o RLS.
-- =====================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'foods', 'meals', 'water_entries', 'exercises', 'workouts',
    'workout_templates', 'events', 'notes', 'routine_blocks', 'recipes',
    'shopping_items', 'measurements'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;
