-- RLS da Fase 4 (pgTAP). Rodar com: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-4111-8111-111111111111', 'a@teste.local', 'authenticated', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'b@teste.local', 'authenticated', 'authenticated'),
  ('33333333-3333-4333-8333-333333333333', 'c@teste.local', 'authenticated', 'authenticated');

set local role authenticated;

-- A: hábito, check, check-in, foto de progresso e um desafio
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into public.habits (id, name, updated_at) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'Ler', now());
insert into public.habit_logs (habit_id, date, updated_at) values ('aaaaaaaa-0000-4000-8000-0000000000a1', current_date, now());
insert into public.checkins (date, energy, sleep, updated_at) values (current_date, 4, 3, now());
insert into public.progress_photos (taken_on, photo_paths, updated_at) values (current_date, array['11111111-1111-4111-8111-111111111111/progress_photos/x/y.webp'], now());
insert into public.challenges (id, name, goal_type, goal_value, starts_on, ends_on, invite_code)
values ('cccccccc-0000-4000-8000-0000000000c1', 'Dezembro', 'treinos', 12, current_date, current_date + 30, 'convite123');
insert into public.challenge_members (challenge_id, display_name) values ('cccccccc-0000-4000-8000-0000000000c1', 'Ana');
select is((select count(*)::int from public.habits) + (select count(*)::int from public.habit_logs) + (select count(*)::int from public.checkins) + (select count(*)::int from public.progress_photos), 4, 'A vê os próprios dados');

-- B: não vê nada de A
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select is((select count(*)::int from public.habits), 0, 'B não vê hábitos de A');
select is((select count(*)::int from public.habit_logs), 0, 'B não vê checks de A');
select is((select count(*)::int from public.checkins), 0, 'B não vê check-ins de A');
select is((select count(*)::int from public.progress_photos), 0, 'B não vê fotos de progresso de A');
select is((select count(*)::int from public.challenges), 0, 'B não vê desafio em que não está');
select throws_ok(
  $$ insert into public.challenge_members (challenge_id, display_name) values ('cccccccc-0000-4000-8000-0000000000c1', 'Intruso') $$,
  '42501', null, 'B não entra no desafio sem o convite');

-- B entra pelo convite: passa a ver o desafio e os membros, mas só altera a própria linha
select is(public.join_challenge('convite123', 'Bia'), 'cccccccc-0000-4000-8000-0000000000c1'::uuid, 'convite válido');
select is((select count(*)::int from public.challenge_members), 2, 'membro vê todos os membros');
update public.challenge_members set progress = 99 where display_name = 'Ana';
update public.challenges set goal_value = 1 where id = 'cccccccc-0000-4000-8000-0000000000c1';

-- C (fora do desafio) não vê nada
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
select is((select count(*)::int from public.challenge_members), 0, 'quem não participa não vê membros');

-- A: progresso e meta intactos
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select is((select progress from public.challenge_members where display_name = 'Ana'), 0, 'B não altera o progresso de A');
select is((select goal_value from public.challenges where id = 'cccccccc-0000-4000-8000-0000000000c1'), 12, 'só o dono altera o desafio');

select * from finish();
rollback;
