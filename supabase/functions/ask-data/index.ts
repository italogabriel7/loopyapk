// "Pergunte para os seus dados". O modelo NUNCA escreve SQL: ele só escolhe o período e
// quais consultas fixas rodar (aggregates.ts); depois responde olhando os resultados agregados.
import { z } from 'npm:zod@3.25.76';
import { askJSON, askText } from '../_shared/ai.ts';
import { QUERIES, runQueries } from '../_shared/aggregates.ts';
import { requireUser } from '../_shared/auth.ts';
import { handler, HttpError, json } from '../_shared/http.ts';
import { addDays, localDate, nowText } from '../_shared/time.ts';
import { takeQuota } from '../_shared/usage.ts';

const MAX_DAYS = 400;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Plan = z.object({ de: day, ate: day, consultas: z.array(z.enum(QUERIES)).min(1) });
const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['de', 'ate', 'consultas'],
  properties: {
    de: { type: 'string', description: 'yyyy-MM-dd, início do período (inclusive)' },
    ate: { type: 'string', description: 'yyyy-MM-dd, fim do período (inclusive)' },
    consultas: { type: 'array', items: { type: 'string', enum: [...QUERIES] } }
  }
};

const PLAN_SYSTEM = (now: string, today: string) => `Você escolhe quais dados buscar para responder a pergunta de um usuário sobre a própria rotina.
Agora é ${now}. Hoje é ${today}.
Consultas disponíveis:
- nutricao: calorias, proteína, carboidrato e gordura por dia e totais; alimentos mais registrados
- agua: água por dia, total e dias com a meta batida
- treinos: treinos, minutos, kcal gastas e volume (kg) por semana; exercícios mais feitos
- recordes: maior peso e 1RM estimado por exercício; recordes batidos no período
- peso: registros de peso corporal, média e variação
Período: "essa semana" = de segunda-feira desta semana até hoje (semanas começam na segunda); "semana passada" = segunda a domingo anteriores;
"este mês" = do dia 1 até hoje; "hoje"/"ontem" = um dia. Sem período na pergunta: últimos 30 dias (de ${addDays(today, -29)} até ${today}).
Nunca passe de hoje. Escolha só as consultas necessárias.`;

const ANSWER_SYSTEM = `Você é o assistente do Loopy, um app pessoal de rotina. Responda em português do Brasil, curto e direto (até ~6 linhas).
Use SOMENTE os números dos dados fornecidos; já vêm somados e com médias calculadas, então não refaça contas que já estão prontas.
Números no formato brasileiro (1.234,5). Diga o período considerado. Se faltar dado para responder, diga isso em vez de chutar.
Sem emojis.`;

Deno.serve(
  handler(async (req) => {
    const ctx = await requireUser(req);
    const body = (await req.json().catch(() => null)) as { pergunta?: unknown } | null;
    const pergunta = typeof body?.pergunta === 'string' ? body.pergunta.trim().slice(0, 500) : '';
    if (!pergunta) throw new HttpError(400, 'Escreva uma pergunta.', 'entrada');

    await takeQuota(ctx.admin, ctx.userId, ctx.timezone);
    const now = new Date();
    const today = localDate(now, ctx.timezone);

    const plan = await askJSON(Plan, PLAN_SCHEMA, { system: PLAN_SYSTEM(nowText(now, ctx.timezone), today), content: pergunta, effort: 'low' });
    // limites de segurança no período
    const to = plan.ate > today ? today : plan.ate;
    let from = plan.de > to ? to : plan.de;
    if (from < addDays(to, -MAX_DAYS)) from = addDays(to, -MAX_DAYS);

    const dados = await runQueries(ctx.db, ctx.userId, { from, to }, [...new Set(plan.consultas)]);
    const resposta = await askText({
      system: ANSWER_SYSTEM,
      effort: 'medium',
      maxTokens: 4000,
      content: `Hoje: ${today}.\nPergunta: ${pergunta}\n\nDados (JSON):\n${JSON.stringify(dados)}`
    });
    return json({ resposta, periodo: { de: from, ate: to }, consultas: plan.consultas });
  })
);
