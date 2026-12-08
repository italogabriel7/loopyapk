// "O que eu como agora?": 3 sugestões montadas com os alimentos que o usuário costuma comer.
// O modelo escolhe alimentos (por id, da lista enviada) e gramas; kcal e proteína são
// calculadas aqui a partir dos valores por 100 g, não estimadas pelo modelo.
import { z } from 'npm:zod@3.25.76';
import { askJSON } from '../_shared/ai.ts';
import { requireUser } from '../_shared/auth.ts';
import { handler, HttpError, json } from '../_shared/http.ts';
import { nowText } from '../_shared/time.ts';
import { takeQuota } from '../_shared/usage.ts';

const Food = z.object({
  id: z.string().min(1).max(64),
  nome: z.string().min(1).max(120),
  kcal_100g: z.number().min(0).max(950),
  proteina_100g: z.number().min(0).max(100),
  carbo_100g: z.number().min(0).max(100),
  gordura_100g: z.number().min(0).max(100),
  porcao_usual_g: z.number().positive().max(2000)
});
const In = z.object({
  faltam: z.object({ kcal: z.number(), proteina: z.number(), carbo: z.number(), gordura: z.number() }),
  alimentos: z.array(Food).min(1).max(30)
});

const Out = z.object({
  sugestoes: z
    .array(z.object({ titulo: z.string().min(1), itens: z.array(z.object({ id: z.string(), gramas: z.number().positive().max(1500) })).min(1).max(4) }))
    .min(1)
    .max(3)
});
const outSchema = (ids: string[]) => ({
  type: 'object',
  additionalProperties: false,
  required: ['sugestoes'],
  properties: {
    sugestoes: {
      type: 'array',
      description: 'Exatamente 3 sugestões diferentes',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['titulo', 'itens'],
        properties: {
          titulo: { type: 'string', description: 'Nome curto da refeição, ex.: "Iogurte com aveia"' },
          itens: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'gramas'],
              properties: { id: { type: 'string', enum: ids }, gramas: { type: 'number' } }
            }
          }
        }
      }
    }
  }
});

Deno.serve(
  handler(async (req) => {
    const ctx = await requireUser(req);
    const parsed = In.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, 'Dados inválidos para sugerir.', 'entrada');
    const { faltam, alimentos } = parsed.data;
    if (faltam.kcal < 100) throw new HttpError(400, 'Você já está perto da meta de hoje.', 'entrada');

    await takeQuota(ctx.admin, ctx.userId, ctx.timezone);
    const byId = new Map(alimentos.map((a) => [a.id, a]));
    const out = await askJSON(Out, outSchema([...byId.keys()]), {
      effort: 'low',
      system: `Você sugere o que comer agora para um usuário de um app brasileiro de dieta.
Agora é ${nowText(new Date(), ctx.timezone)}: respeite o horário (nada de feijoada às 7h).
Monte 3 opções diferentes usando SÓ os alimentos da lista (pelo id), com gramas realistas perto da porção usual.
Cada opção deve caber no que falta de calorias (pode ficar abaixo) e priorizar proteína se ela estiver faltando.`,
      content: `Falta hoje: ${Math.round(faltam.kcal)} kcal, ${Math.round(faltam.proteina)} g de proteína, ${Math.round(faltam.carbo)} g de carboidrato, ${Math.round(faltam.gordura)} g de gordura.
Alimentos habituais (por 100 g):
${alimentos.map((a) => `- id=${a.id} | ${a.nome} | ${a.kcal_100g} kcal, P ${a.proteina_100g} g, C ${a.carbo_100g} g, G ${a.gordura_100g} g | porção usual ${a.porcao_usual_g} g`).join('\n')}`
    });

    const sugestoes = out.sugestoes.slice(0, 3).map((s) => {
      const itens = s.itens
        .filter((i) => byId.has(i.id))
        .map((i) => {
          const f = byId.get(i.id)!;
          const g = Math.round(i.gramas);
          return { id: f.id, nome: f.nome, gramas: g, kcal: Math.round((f.kcal_100g * g) / 100), proteina: Math.round((f.proteina_100g * g) / 10) / 10 };
        });
      return {
        nome: s.titulo,
        porcao: itens.map((i) => `${i.gramas} g ${i.nome.toLowerCase()}`).join(' + '),
        kcal: itens.reduce((k, i) => k + i.kcal, 0),
        proteina: Math.round(itens.reduce((p, i) => p + i.proteina, 0) * 10) / 10,
        itens
      };
    }).filter((s) => s.itens.length > 0);
    return json({ sugestoes });
  })
);
