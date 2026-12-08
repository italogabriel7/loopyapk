-- =====================================================================
-- Loopy · 0008 · Fase 4: hábitos, check-in, fotos de progresso, desafios, clima, .ics
--
-- Adaptações ao que já existia (sem duplicar tabelas):
--   · peso: continua em measurements.weight_kg (não há body_weight);
--   · água: water_entries (não há water_logs);
--   · preferências de mascote/animações e localização: colunas em profiles.
-- Tabelas pessoais seguem o padrão do sync (soft delete + synced_at + loopy_before_write)
-- e RLS do dono. Desafios são compartilhados: membro só vê os desafios de que participa.
-- =====================================================================

-- ---------------------------------------------------------------------
-- profiles e events
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists lat                numeric(5,2) check (lat between -90 and 90),
  add column if not exists lon                numeric(5,2) check (lon between -180 and 180),
  add column if not exists mascot_enabled     boolean default true,
  add column if not exists animations_enabled boolean default true;

alter table public.events
  add column if not exists source  text check (source in ('manual', 'voice', 'ics')),
  add column if not exists ics_uid text;
create index if not exists events_user_ics_uid_idx on public.events (user_id, ics_uid) where ics_uid is not null;

-- ---------------------------------------------------------------------
-- Tabelas pessoais sincronizadas
-- ---------------------------------------------------------------------
create table public.habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null check (length(name) between 1 and 80),
  color       text not null default '#E5FF1F',
  archived    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);

-- Sem unique (habit_id, date): o app reaproveita a linha do dia (desmarcar = soft delete),
-- e dois aparelhos offline não podem travar o sync com um conflito.
create table public.habit_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  habit_id    uuid not null,
  date        date not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);
create index habit_logs_user_date_idx on public.habit_logs (user_id, date);

create table public.checkins (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  date        date not null,
  energy      smallint not null check (energy between 1 and 5),
  sleep       smallint not null check (sleep between 1 and 5),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz not null default now()
);

create table public.progress_photos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  taken_on     date not null,
  photo_paths  text[] not null default '{}',   -- no bucket privado progress-photos
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  synced_at    timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['habits', 'habit_logs', 'checkins', 'progress_photos'] loop
    execute format('create index %I on public.%I (user_id, synced_at)', t || '_user_synced_idx', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.loopy_before_write()', t || '_before_write', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || '_delete', t);
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;

-- ---------------------------------------------------------------------
-- Bucket privado das fotos de progresso. Caminho: {user_id}/progress_photos/{id}/{uuid}.webp
-- Sem URL pública: o app baixa com o JWT do dono (download / signed URL curta).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "progress_photos_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "progress_photos_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "progress_photos_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "progress_photos_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- Desafios compartilhados (online, fora do sync offline)
--   challenges.user_id = dono. Progresso de cada um fica na própria linha de challenge_members,
--   que o app atualiza; os outros membros recebem pelo Realtime.
-- ---------------------------------------------------------------------
create table public.challenges (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  name         text not null check (length(name) between 1 and 80),
  goal_type    text not null check (goal_type in ('treinos', 'agua_dias', 'dias_meta')),
  goal_value   integer not null check (goal_value between 1 and 366),
  starts_on    date not null,
  ends_on      date not null,
  invite_code  text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 366)
);

create table public.challenge_members (
  id            uuid primary key default gen_random_uuid(),
  challenge_id  uuid not null references public.challenges on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  display_name  text not null default '' check (length(display_name) <= 40),
  progress      integer not null default 0 check (progress >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (challenge_id, user_id)
);
create index challenge_members_user_idx on public.challenge_members (user_id);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end
$$;
create trigger challenges_touch before update on public.challenges for each row execute function public.touch_updated_at();
create trigger challenge_members_touch before update on public.challenge_members for each row execute function public.touch_updated_at();

-- Evita recursão de RLS (a política de members consultaria members).
create or replace function public.is_challenge_member(p_challenge uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.challenge_members m
    where m.challenge_id = p_challenge and m.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_challenge_member(uuid) from public, anon;
grant execute on function public.is_challenge_member(uuid) to authenticated;

alter table public.challenges enable row level security;
create policy challenges_select on public.challenges for select to authenticated
  using (user_id = (select auth.uid()) or public.is_challenge_member(id));
create policy challenges_insert on public.challenges for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy challenges_update on public.challenges for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy challenges_delete on public.challenges for delete to authenticated
  using (user_id = (select auth.uid()));

alter table public.challenge_members enable row level security;
create policy challenge_members_select on public.challenge_members for select to authenticated
  using (public.is_challenge_member(challenge_id));
-- Entrar direto só no desafio que a pessoa criou; nos outros, pelo convite (join_challenge).
create policy challenge_members_insert on public.challenge_members for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.challenges c where c.id = challenge_id and c.user_id = (select auth.uid()))
  );
create policy challenge_members_update on public.challenge_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy challenge_members_delete on public.challenge_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- Ver o desafio antes de aceitar o convite (só com o código).
create or replace function public.challenge_preview(p_code text)
returns table (id uuid, name text, goal_type text, goal_value integer, starts_on date, ends_on date, members bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.goal_type, c.goal_value, c.starts_on, c.ends_on,
         (select count(*) from public.challenge_members m where m.challenge_id = c.id)
  from public.challenges c
  where c.invite_code = p_code;
$$;
revoke all on function public.challenge_preview(text) from public, anon;
grant execute on function public.challenge_preview(text) to authenticated;

-- Aceitar o convite. Devolve o id do desafio (ou null se o código não existe).
create or replace function public.join_challenge(p_code text, p_name text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'não autenticado';
  end if;
  select c.id into cid from public.challenges c where c.invite_code = p_code;
  if cid is null then
    return null;
  end if;
  insert into public.challenge_members (challenge_id, user_id, display_name)
  values (cid, (select auth.uid()), left(coalesce(p_name, ''), 40))
  on conflict (challenge_id, user_id) do nothing;
  return cid;
end
$$;
revoke all on function public.join_challenge(text, text) from public, anon;
grant execute on function public.join_challenge(text, text) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'challenge_members') then
    alter publication supabase_realtime add table public.challenge_members;
  end if;
end
$$;
