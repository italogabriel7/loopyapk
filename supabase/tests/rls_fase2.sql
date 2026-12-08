-- RLS da Fase 2 (pgTAP). Rodar com: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-4111-8111-111111111111', 'a@teste.local', 'authenticated', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'b@teste.local', 'authenticated', 'authenticated');

set local role authenticated;

-- A favorita um alimento
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into public.food_favorites (id, food_id, default_grams, updated_at)
values ('aaaaaaaa-0000-4000-8000-0000000000f1', '00000000-0000-4000-a000-000000000001', 150, now());
select is((select count(*)::int from public.food_favorites), 1, 'A vê o próprio favorito');

-- B não vê, não altera, não apaga e não insere em nome de A
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select is((select count(*)::int from public.food_favorites), 0, 'B não vê o favorito de A');
update public.food_favorites set default_grams = 1, updated_at = now() + interval '1 day'
where id = 'aaaaaaaa-0000-4000-8000-0000000000f1';
delete from public.food_favorites where id = 'aaaaaaaa-0000-4000-8000-0000000000f1';
select throws_ok(
  $$ insert into public.food_favorites (id, user_id, food_id, updated_at)
     values (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', '00000000-0000-4000-a000-000000000001', now()) $$,
  '42501', null, 'B não insere em nome de A');

-- de volta em A: o favorito continua intacto
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select is((select default_grams from public.food_favorites where id = 'aaaaaaaa-0000-4000-8000-0000000000f1'), 150.0, 'update/delete de B não afetou A');

select * from finish();
rollback;
