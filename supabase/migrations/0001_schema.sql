-- =====================================================================
-- Loopy · 0001 · Schema
-- Uma tabela por store do Dexie (snake_case). Listas ficam em jsonb.
--
-- Colunas comuns:
--   id          uuid pk (gerado no cliente com crypto.randomUUID())
--   user_id     dono da linha (default auth.uid())
--   created_at  quando a linha nasceu no servidor
--   updated_at  definido pelo CLIENTE a cada alteração → last-write-wins
--   deleted_at  soft delete
--   synced_at   definido pelo SERVIDOR (trigger) a cada escrita → usado no pull.
--               Assim o pull não depende do relógio do aparelho estar certo.
-- =====================================================================

-- Trigger comum: last-write-wins + carimbo do servidor + user_id imutável.
create or replace function public.loopy_before_write()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    -- Escrita mais antiga que a do servidor é ignorada (não sobrescreve a mais nova).
    if new.updated_at < old.updated_at then
      return null;
    end if;
    new.user_id    := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end
$$;

-- ---------------------------------------------------------------------
-- Perfil (1 por usuário; id = user_id. No Dexie a linha local tem id 'me')
-- ---------------------------------------------------------------------
create table public.profiles (
  id             uuid primary key default auth.uid(),
  user_id        uuid not null unique default auth.uid() references auth.users on delete cascade,
  name           text not null default '',
  sex            text check (sex in ('M', 'F')),
  birth_date     date,
  height_cm      numeric(5,1),
  weight_kg      numeric(5,1),
  activity       text check (activity in ('sedentario', 'leve', 'moderado', 'intenso', 'muito_intenso')),
  goal           text check (goal in ('perder', 'manter', 'ganhar')),
  kcal_goal      integer,
  water_goal_ml  integer,
  photo_path     text,
  settings       jsonb not null default '{}'::jsonb,   -- copos de água, preferências etc.
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  synced_at      timestamptz not null default now(),
  constraint profiles_id_is_user check (id = user_id)
);

-- ---------------------------------------------------------------------
-- Alimentos (user_id null = seed global, só leitura)
-- ---------------------------------------------------------------------
create table public.foods (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid default auth.uid() references auth.users on delete cascade,
  name            text not null,
  kcal_per_100    numeric(7,2) not null default 0,
  protein_per_100 numeric(7,2) not null default 0,
  carb_per_100    numeric(7,2) not null default 0,
  fat_per_100     numeric(7,2) not null default 0,
  portion_name    text,
  portion_grams   numeric(7,1),
  barcode         text,
  is_custom       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  synced_at       timestamptz not null default now()
);
create index foods_barcode_idx on public.foods (barcode) where barcode is not null;

-- ---------------------------------------------------------------------
-- Refeições. items: [{foodId, grams, kcal, protein, carb, fat}] (valores congelados)
-- ---------------------------------------------------------------------
create table public.meals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  date        date not null,
  time        text not null check (time ~ '^\d{2}:\d{2}$'),
  type        text not null check (type in ('cafe', 'almoco', 'lanche', 'jantar', 'ceia')),
  items       jsonb not null default '[]'::jsonb,
  photo_paths text[] not null default '{}',
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);
create index meals_user_date_idx on public.meals (user_id, date);

-- ---------------------------------------------------------------------
-- Água
-- ---------------------------------------------------------------------
create table public.water_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  date        date not null,
  time        text not null check (time ~ '^\d{2}:\d{2}$'),
  ml          integer not null check (ml > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);
create index water_entries_user_date_idx on public.water_entries (user_id, date);

-- ---------------------------------------------------------------------
-- Exercícios (user_id null = seed global)
-- ---------------------------------------------------------------------
create table public.exercises (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid default auth.uid() references auth.users on delete cascade,
  name        text not null,
  category    text not null check (category in ('cardio', 'forca', 'esporte', 'outro')),
  met         numeric(4,1) not null check (met > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Treinos. items: [{exerciseId, minutes, sets?, reps?, weightKg?, kcal}]
-- ---------------------------------------------------------------------
create table public.workouts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  date        date not null,
  time        text not null check (time ~ '^\d{2}:\d{2}$'),
  items       jsonb not null default '[]'::jsonb,
  photo_paths text[] not null default '{}',
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);
create index workouts_user_date_idx on public.workouts (user_id, date);

-- ---------------------------------------------------------------------
-- Fichas. exercises: [{exerciseId, sets, reps, weightKg?, restSec}]
-- ---------------------------------------------------------------------
create table public.workout_templates (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null,
  exercises   jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Compromissos ("end" é palavra reservada: sempre entre aspas no SQL)
-- ---------------------------------------------------------------------
create table public.events (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references auth.users on delete cascade,
  title                  text not null,
  description            text,
  "start"                timestamptz not null,
  "end"                  timestamptz,
  all_day                boolean not null default false,
  remind_minutes_before  integer[] not null default '{}',
  repeat                 text not null default 'none' check (repeat in ('none', 'daily', 'weekly', 'monthly')),
  color                  text,
  done                   boolean not null default false,
  push_ids               text[] not null default '{}',
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  deleted_at             timestamptz,
  synced_at              timestamptz not null default now()
);
create index events_user_start_idx on public.events (user_id, "start");

-- ---------------------------------------------------------------------
-- Notas. checklist: [{id, text, done}]
-- ---------------------------------------------------------------------
create table public.notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  title       text not null default '',
  body        text not null default '',
  checklist   jsonb not null default '[]'::jsonb,
  color       text not null default 'default',
  pinned      boolean not null default false,
  photo_paths text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Rotina semanal (weekday 0 = domingo … 6 = sábado, como Date.getDay())
-- ---------------------------------------------------------------------
create table public.routine_blocks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  start_time  text not null check (start_time ~ '^\d{2}:\d{2}$'),
  end_time    text not null check (end_time ~ '^\d{2}:\d{2}$'),
  type        text not null check (type in ('FACULDADE', 'ACADEMIA', 'TRABALHO', 'REFEICAO', 'ESTUDO', 'SONO', 'OUTRO')),
  title       text not null default '',
  remind      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Receitas / marmitas. items: [{foodId, grams}]
-- ---------------------------------------------------------------------
create table public.recipes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null,
  servings    numeric(5,1) not null default 1 check (servings > 0),
  items       jsonb not null default '[]'::jsonb,
  steps       text,
  photo_paths text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Lista de compras (sem FK para recipes: o sync pode chegar fora de ordem)
-- ---------------------------------------------------------------------
create table public.shopping_items (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  name            text not null,
  qty             numeric(9,2),
  unit            text,
  checked         boolean not null default false,
  from_recipe_id  uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  synced_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Medidas corporais
-- ---------------------------------------------------------------------
create table public.measurements (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  date          date not null,
  weight_kg     numeric(5,1),
  waist_cm      numeric(5,1),
  hip_cm        numeric(5,1),
  chest_cm      numeric(5,1),
  arm_cm        numeric(5,1),
  thigh_cm      numeric(5,1),
  body_fat_pct  numeric(4,1),
  photo_paths   text[] not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  synced_at     timestamptz not null default now()
);
create index measurements_user_date_idx on public.measurements (user_id, date);

-- ---------------------------------------------------------------------
-- Web Push: uma subscription por aparelho
-- ---------------------------------------------------------------------
create table public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  device_label  text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  synced_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Lembretes agendados (lidos pela Edge Function send-reminders)
-- event_id aponta para events.id ou routine_blocks.id (sem FK de propósito)
-- ---------------------------------------------------------------------
create table public.reminders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  event_id    uuid,
  fire_at     timestamptz not null,
  title       text not null,
  body        text,
  url         text,
  sent        boolean not null default false,
  acked       boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);
create index reminders_fire_at_pending_idx on public.reminders (fire_at) where sent = false;
create index reminders_event_idx on public.reminders (event_id);

-- ---------------------------------------------------------------------
-- Trigger + índices comuns em todas as tabelas
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'foods', 'meals', 'water_entries', 'exercises', 'workouts',
    'workout_templates', 'events', 'notes', 'routine_blocks', 'recipes',
    'shopping_items', 'measurements', 'push_subscriptions', 'reminders'
  ] loop
    execute format(
      'create trigger %I before insert or update on public.%I
         for each row execute function public.loopy_before_write()',
      t || '_before_write', t);
    execute format('create index %I on public.%I (user_id, updated_at)', t || '_user_updated_idx', t);
    execute format('create index %I on public.%I (user_id, synced_at)',  t || '_user_synced_idx',  t);
  end loop;
end
$$;
