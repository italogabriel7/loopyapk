-- =====================================================================
-- Loopy · 0004 · pg_cron chamando a Edge Function send-reminders a cada minuto
--
-- ANTES de rodar, crie os dois segredos no Vault (uma vez só), no SQL Editor:
--   select vault.create_secret('https://SEU-REF.supabase.co', 'project_url');
--   select vault.create_secret('UM-SEGREDO-LONGO-ALEATORIO', 'cron_secret');
-- e o mesmo cron_secret como secret da function:
--   npx supabase secrets set CRON_SECRET=UM-SEGREDO-LONGO-ALEATORIO
-- O segredo fica no Vault, nunca no código.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- reagenda sem duplicar se a migration rodar de novo
select cron.unschedule(jobid) from cron.job where jobname = 'send-reminders';

select cron.schedule(
  'send-reminders',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- Limpeza diária: lembretes enviados há mais de 30 dias.
select cron.unschedule(jobid) from cron.job where jobname = 'cleanup-reminders';
select cron.schedule(
  'cleanup-reminders',
  '17 3 * * *',
  $$ delete from public.reminders where sent and fire_at < now() - interval '30 days' $$
);
