// Resumo de domingo: o pg_cron chama às 22:00 UTC (19:00 em Fortaleza), migração 0007.
// Para cada usuário com algum registro na semana: agrega (consultas fixas), pede ao modelo
// um resumo curto, salva em weekly_summaries e manda push. Não conta no limite diário de IA.
// Secrets: CRON_SECRET, ANTHROPIC_API_KEY; VAPID_* (opcional: sem eles, só salva).
import webpush from 'npm:web-push@3.6.7';
import { z } from 'npm:zod@3.25.76';
import { askJSON } from '../_shared/ai.ts';
import { runQueries } from '../_shared/aggregates.ts';
import { adminClient, validTimezone } from '../_shared/auth.ts';
import { env, HttpError, json } from '../_shared/http.ts';
import { localDate, weekStart } from '../_shared/time.ts';

const Out = z.object({ foi_bem: z.array(z.string()).max(3), caiu: z.array(z.string()).max(3), meta: z.string().min(1) });
const OUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['foi_bem', 'caiu', 'meta'],
  properties: {
    foi_bem: { type: 'array', items: { type: 'string' }, description: '1 a 3 frases curtas com números' },
    caiu: { type: 'array', items: { type: 'string' }, description: '0 a 3 frases curtas com números' },
    meta: { type: 'string', description: 'UMA meta concreta e medível para a próxima semana' }
  }
};

const toMarkdown = (o: z.infer<typeof Out>) =>
  [
    '**O que foi bem**',
    ...(o.foi_bem.length ? o.foi_bem.map((x) => `- ${x}`) : ['- Você registrou a semana. Já é um começo.']),
    ...(o.caiu.length ? ['', '**O que caiu**', ...o.caiu.map((x) => `- ${x}`)] : []),
    '',
    `**Meta da próxima semana:** ${o.meta}`
  ].join('\n');

Deno.serve(async (req) => {
  if (req.headers.get('Authorization') !== `Bearer ${env('CRON_SECRET')}`) return new Response('unauthorized', { status: 401 });

  const admin = adminClient();
  const vapid = Deno.env.get('VAPID_PRIVATE') && Deno.env.get('VAPID_PUBLIC') && Deno.env.get('VAPID_SUBJECT');
  if (vapid) webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC'), env('VAPID_PRIVATE'));

  const { data: profiles, error } = await admin.from('profiles').select('id, timezone').is('deleted_at', null);
  if (error) return json({ error: error.message }, 500);

  let saved = 0;
  let pushed = 0;
  const failures: string[] = [];
  for (const p of profiles ?? []) {
    try {
      const tz = validTimezone(p.timezone);
      const today = localDate(new Date(), tz);
      const from = weekStart(today);
      const dados = await runQueries(admin, p.id, { from, to: today }, ['nutricao', 'agua', 'treinos', 'recordes', 'peso']);
      const n = dados.nutricao as { dias_com_registro: number };
      const a = dados.agua as { dias_com_registro: number };
      const t = dados.treinos as { treinos: number };
      if (!n.dias_com_registro && !a.dias_com_registro && !t.treinos) continue; // semana vazia: não incomoda

      const out = await askJSON(Out, OUT_SCHEMA, {
        effort: 'medium',
        system: `Você escreve o resumo semanal de um app pessoal de rotina (comida, água, treino). Português do Brasil, tom de amigo, direto, sem emojis.
Use só os números dos dados (já somados). Números no formato brasileiro. Compare com as metas quando existirem.`,
        content: `Semana de ${from} a ${today}.\nDados (JSON):\n${JSON.stringify(dados)}`
      });
      const content_md = toMarkdown(out);
      const { error: upErr } = await admin
        .from('weekly_summaries')
        .upsert({ user_id: p.id, week_start: from, content_md, updated_at: new Date().toISOString() }, { onConflict: 'user_id,week_start' });
      if (upErr) throw new Error(upErr.message);
      saved++;

      if (vapid) {
        const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', p.id).is('deleted_at', null);
        const payload = JSON.stringify({ title: 'Seu resumo da semana', body: `Meta: ${out.meta}`.slice(0, 140), url: '/assistente' });
        for (const s of subs ?? []) {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600 });
            pushed++;
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id);
          }
        }
      }
    } catch (e) {
      failures.push(p.id);
      console.error('resumo falhou', p.id, e instanceof HttpError ? e.message : e);
    }
  }
  return json({ users: profiles?.length ?? 0, saved, pushed, failures: failures.length });
});
