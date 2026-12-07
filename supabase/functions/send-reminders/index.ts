// Supabase Edge Function (Deno): envia os lembretes vencidos por Web Push.
// Chamada pelo pg_cron a cada minuto (supabase/migrations/0004_cron.sql).
//
// Secrets (npx supabase secrets set ...):
//   VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT (mailto:...), CRON_SECRET
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem no ambiente das functions.
// A service role key só existe aqui, nunca no front.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const MAX_LATE_MS = 30 * 60_000; // atrasado mais de 30 min: marca como enviado sem mandar
const BATCH = 500;

const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`Falta a variável ${k}`);
  return v;
};

Deno.serve(async (req) => {
  // Só o cron (com o segredo do Vault) pode chamar.
  if (req.headers.get('Authorization') !== `Bearer ${env('CRON_SECRET')}`) {
    return new Response('unauthorized', { status: 401 });
  }

  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC'), env('VAPID_PRIVATE'));
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

  const { data: due, error } = await db
    .from('reminders')
    .select('id, user_id, event_id, fire_at, title, body, url')
    .lte('fire_at', new Date().toISOString())
    .eq('sent', false)
    .eq('acked', false)
    .is('deleted_at', null)
    .order('fire_at')
    .limit(BATCH);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!due?.length) return Response.json({ sent: 0 });

  const userIds = [...new Set(due.map((r) => r.user_id))];
  const { data: subs } = await db
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth')
    .in('user_id', userIds)
    .is('deleted_at', null);

  const now = Date.now();
  const done: string[] = [];
  const dead = new Set<string>();
  let sent = 0;

  for (const r of due) {
    done.push(r.id);
    if (now - Date.parse(r.fire_at) > MAX_LATE_MS) continue; // muito atrasado: não incomoda

    const payload = JSON.stringify({ title: r.title, body: r.body ?? '', url: r.url ?? '/', eventId: r.event_id });
    for (const s of (subs ?? []).filter((x) => x.user_id === r.user_id)) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: 'high' });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.add(s.id); // subscription expirada
        else console.error('push falhou', code, (e as Error).message);
      }
    }
  }

  await db.from('reminders').update({ sent: true }).in('id', done);
  if (dead.size) await db.from('push_subscriptions').delete().in('id', [...dead]);

  return Response.json({ due: due.length, sent, removedSubscriptions: dead.size });
});
