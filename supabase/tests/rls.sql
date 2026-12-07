-- Teste de RLS (pgTAP). Rodar com: npx supabase test db   (precisa do Supabase local / Docker)
-- Garante que um usuário não lê nem altera dados de outro.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-4111-8111-111111111111', 'a@teste.local', 'authenticated', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'b@teste.local', 'authenticated', 'authenticated');

set local role authenticated;

-- ---- usuário A cria uma nota
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into public.notes (id, title, updated_at)
values ('aaaaaaaa-0000-4000-8000-000000000001', 'nota de A', now());
select is((select count(*)::int from public.notes), 1, 'A vê a própria nota');

-- ---- usuário B
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select is((select count(*)::int from public.notes), 0, 'B não vê a nota de A');

update public.notes set title = 'invadido', updated_at = now() + interval '1 day'
where id = 'aaaaaaaa-0000-4000-8000-000000000001';
delete from public.notes where id = 'aaaaaaaa-0000-4000-8000-000000000001';

select throws_ok(
  $$ insert into public.notes (id, user_id, title, updated_at)
     values (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', 'falsa', now()) $$,
  '42501', null, 'B não insere em nome de A');

select throws_ok(
  $$ insert into public.foods (id, user_id, name, updated_at)
     values (gen_random_uuid(), null, 'global falso', now()) $$,
  '42501', null, 'B não cria alimento global');

select ok((select count(*) from public.foods where user_id is null) >= 28,
          'B consegue ler o seed global de alimentos');

-- ---- volta para A: nada mudou
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select is((select title from public.notes where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
          'nota de A', 'B não alterou a nota de A');
select is((select count(*)::int from public.notes), 1, 'B não apagou a nota de A');

-- ---- last-write-wins: escrita mais antiga é ignorada
update public.notes set title = 'antiga', updated_at = now() - interval '1 day'
where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is((select title from public.notes where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
          'nota de A', 'update com updated_at mais antigo não sobrescreve');

select * from finish();
rollback;
