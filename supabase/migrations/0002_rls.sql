-- =====================================================================
-- Loopy · 0002 · Row Level Security
-- Cada usuário só vê e altera as próprias linhas.
-- foods e exercises: o select também libera o seed global (user_id is null),
-- mas ninguém consegue inserir/alterar/apagar linhas globais pelo app.
-- =====================================================================

-- Visitante sem login (anon) não acessa nada; usuário logado passa pelo RLS.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

do $$
declare
  t text;
  read_rule text;
begin
  foreach t in array array[
    'profiles', 'foods', 'meals', 'water_entries', 'exercises', 'workouts',
    'workout_templates', 'events', 'notes', 'routine_blocks', 'recipes',
    'shopping_items', 'measurements', 'push_subscriptions', 'reminders'
  ] loop
    execute format('alter table public.%I enable row level security', t);

    if t in ('foods', 'exercises') then
      read_rule := 'user_id = (select auth.uid()) or user_id is null';
    else
      read_rule := 'user_id = (select auth.uid())';
    end if;

    execute format(
      'create policy %I on public.%I for select to authenticated using (%s)',
      t || '_select_own', t, read_rule);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      t || '_delete_own', t);
  end loop;
end
$$;
