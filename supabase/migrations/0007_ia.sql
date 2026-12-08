-- =====================================================================
-- Loopy · 0007 · Fase 3: recursos com IA
--   profiles.timezone · ai_usage (limite diário) · taco_foods (busca sem acento)
--   weekly_summaries · pg_cron do resumo de domingo
--
-- Chaves (ANTHROPIC_API_KEY etc.) ficam só em `supabase secrets` e são lidas
-- dentro das Edge Functions. Nada disso vai para o front.
-- =====================================================================

-- Fuso do usuário (o app preenche com o do aparelho; padrão Fortaleza).
alter table public.profiles add column if not exists timezone text default 'America/Fortaleza';

-- ---------------------------------------------------------------------
-- Uso de IA por dia. O usuário só LÊ o próprio contador: incrementar é
-- exclusivo das Edge Functions (service role), senão daria para zerar o limite.
-- ---------------------------------------------------------------------
create table public.ai_usage (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade,
  date        date not null,
  count       integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, date)
);
alter table public.ai_usage enable row level security;
create policy ai_usage_select on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));

-- Reserva 1 chamada se ainda houver saldo. Devolve o novo total, ou -1 se o limite acabou.
-- Atômico: duas chamadas simultâneas não passam do limite.
create or replace function public.ai_usage_take(p_user uuid, p_date date, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  insert into public.ai_usage as u (user_id, date, count)
  values (p_user, p_date, 1)
  on conflict (user_id, date) do update
    set count = u.count + 1, updated_at = now()
    where u.count < p_limit
  returning u.count into n;
  return coalesce(n, -1);
end
$$;
revoke all on function public.ai_usage_take(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.ai_usage_take(uuid, date, integer) to service_role;

-- ---------------------------------------------------------------------
-- Tabela TACO (4ª edição). Dado público: sem user_id, leitura para todos.
-- Carga: npm run seed:taco (gera supabase/seed/taco.sql a partir de supabase/seed/taco.csv).
-- ---------------------------------------------------------------------
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- unaccent não é IMMUTABLE; o wrapper permite usar em índice.
create or replace function public.f_unaccent(text)
returns text
language sql
immutable parallel safe strict
set search_path = public, extensions
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

create table public.taco_foods (
  id            integer primary key,
  name          text not null,
  kcal_100g     numeric(7,2) not null default 0,
  protein_100g  numeric(7,2) not null default 0,
  carbs_100g    numeric(7,2) not null default 0,
  fat_100g      numeric(7,2) not null default 0
);
create index taco_foods_name_trgm_idx on public.taco_foods
  using gin (lower(public.f_unaccent(name)) extensions.gin_trgm_ops);

alter table public.taco_foods enable row level security;
create policy taco_foods_read on public.taco_foods for select to anon, authenticated using (true);

-- Busca sem acento e tolerante a erro: contém o texto OU é parecido (trigram). Mais parecido primeiro.
create or replace function public.taco_search(q text, lim integer default 5)
returns table (id integer, name text, kcal_100g numeric, protein_100g numeric, carbs_100g numeric, fat_100g numeric, score real)
language sql
stable
set search_path = public, extensions
as $$
  with norm as (select lower(public.f_unaccent(q)) as t)
  select f.id, f.name, f.kcal_100g, f.protein_100g, f.carbs_100g, f.fat_100g,
         extensions.similarity(lower(public.f_unaccent(f.name)), norm.t) as score
  from public.taco_foods f, norm
  where lower(public.f_unaccent(f.name)) like '%' || norm.t || '%'
     or lower(public.f_unaccent(f.name)) operator(extensions.%) norm.t
  order by score desc, length(f.name)
  limit least(greatest(lim, 1), 20)
$$;
grant execute on function public.taco_search(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Resumos de domingo (gerados pela Edge Function weekly-summary)
-- ---------------------------------------------------------------------
create table public.weekly_summaries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  week_start  date not null,
  content_md  text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, week_start)
);
alter table public.weekly_summaries enable row level security;
create policy weekly_summaries_select on public.weekly_summaries for select to authenticated
  using (user_id = (select auth.uid()));
create policy weekly_summaries_insert on public.weekly_summaries for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy weekly_summaries_update on public.weekly_summaries for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy weekly_summaries_delete on public.weekly_summaries for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Domingo 19:00 em America/Fortaleza (UTC−3, sem horário de verão) = 22:00 UTC.
-- Usa os mesmos segredos do Vault da 0004 (project_url, cron_secret).
-- ---------------------------------------------------------------------
select cron.unschedule(jobid) from cron.job where jobname = 'weekly-summary';
select cron.schedule(
  'weekly-summary',
  '0 22 * * 0',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/weekly-summary',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);
