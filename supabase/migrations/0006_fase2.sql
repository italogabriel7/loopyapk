-- =====================================================================
-- Loopy · 0006 · Fase 2: favoritos de alimentos e ficha usada no treino
--
-- As séries de cada exercício (peso, reps, hora) ficam em workouts.items (jsonb),
-- em items[].setLog; os recordes são calculados no aparelho a partir delas,
-- para funcionar offline. Por isso não há session_sets nem a view personal_records.
-- =====================================================================

-- Ficha usada na sessão. Sem FK: o push manda workouts antes de workout_templates,
-- e a ficha pode ter sido apagada depois.
alter table public.workouts add column if not exists template_id uuid;

-- ---------------------------------------------------------------------
-- Favoritos de alimentos (estrela na busca)
-- ---------------------------------------------------------------------
create table public.food_favorites (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  food_id        uuid not null,
  default_grams  numeric(7,1),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  synced_at      timestamptz not null default now()
);
create index food_favorites_user_synced_idx on public.food_favorites (user_id, synced_at);

create trigger food_favorites_before_write before insert or update on public.food_favorites
  for each row execute function public.loopy_before_write();

-- RLS: só o dono
alter table public.food_favorites enable row level security;
create policy food_favorites_select on public.food_favorites for select to authenticated
  using (user_id = (select auth.uid()));
create policy food_favorites_insert on public.food_favorites for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy food_favorites_update on public.food_favorites for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy food_favorites_delete on public.food_favorites for delete to authenticated
  using (user_id = (select auth.uid()));

-- Realtime (o app dispara um sync ao receber mudanças)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'food_favorites'
  ) then
    alter publication supabase_realtime add table public.food_favorites;
  end if;
end
$$;
