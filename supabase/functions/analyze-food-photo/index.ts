// Foto do prato → itens com gramas. O modelo só IDENTIFICA e estima a PORÇÃO;
// calorias e macros vêm da Tabela TACO (taco_search). Sem match na TACO, usa a
// estimativa do modelo, marcada como source = 'ai_estimate'. A foto não é guardada.
import { z } from 'npm:zod@3.25.76';
import { askJSON } from '../_shared/ai.ts';
import { requireUser } from '../_shared/auth.ts';
import { handler, HttpError, json } from '../_shared/http.ts';
import { takeQuota } from '../_shared/usage.ts';

const MEALS = ['cafe', 'almoco', 'lanche', 'jantar', 'ceia'] as const;
const MAX_B64 = 2_800_000; // ~2 MB de imagem (o app manda ≤ 1024 px, JPEG 0,8)
const MIN_SCORE = 0.3; // similaridade mínima para aceitar o match da TACO

const Item = z.object({
  nome: z.string().min(1),
  gramas: z.number().positive().max(3000),
  confianca: z.number().min(0).max(1),
  taco_hint: z.string(),
  kcal_100g: z.number().min(0).max(950),
  proteina_100g: z.number().min(0).max(100),
  carbo_100g: z.number().min(0).max(100),
  gordura_100g: z.number().min(0).max(100)
});
const Out = z.object({ items: z.array(Item).max(12) });

const num = { type: 'number' };
const OUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['nome', 'gramas', 'confianca', 'taco_hint', 'kcal_100g', 'proteina_100g', 'carbo_100g', 'gordura_100g'],
        properties: {
          nome: { type: 'string', description: 'Nome curto em português, ex.: "arroz branco cozido"' },
          gramas: { ...num, description: 'Peso estimado da porção no prato, em gramas' },
          confianca: { ...num, description: 'De 0 a 1: quão certo você está do alimento e da porção' },
          taco_hint: { type: 'string', description: 'Descrição no estilo da Tabela TACO, ex.: "Arroz, tipo 1, cozido"' },
          kcal_100g: { ...num, description: 'Estimativa de kcal por 100 g (usada só se a TACO não tiver o alimento)' },
          proteina_100g: num,
          carbo_100g: num,
          gordura_100g: num
        }
      }
    }
  }
};

const SYSTEM = `Você analisa fotos de refeições para um app brasileiro de dieta.
Liste cada alimento visível separadamente (arroz, feijão, carne, salada...), com o peso estimado em gramas da porção que aparece.
Use referências do prato e talheres para estimar o tamanho. Molhos e óleos visíveis contam como item próprio só se forem relevantes.
Em taco_hint, escreva como o alimento costuma aparecer na Tabela TACO (nome genérico, preparo: cru, cozido, frito, grelhado).
Se a foto não tiver comida, devolva items vazio.`;

Deno.serve(
  handler(async (req) => {
    const ctx = await requireUser(req);
    const body = await req.json().catch(() => null) as { image_base64?: unknown; media_type?: unknown; meal_type?: unknown } | null;
    const image = typeof body?.image_base64 === 'string' ? body.image_base64.replace(/^data:[^,]+,/, '') : '';
    const mediaType = body?.media_type === 'image/png' || body?.media_type === 'image/webp' ? body.media_type : 'image/jpeg';
    const mealType = MEALS.includes(body?.meal_type as (typeof MEALS)[number]) ? (body!.meal_type as string) : null;
    if (!image) throw new HttpError(400, 'Envie a foto.', 'entrada');
    if (image.length > MAX_B64) throw new HttpError(413, 'A foto é grande demais.', 'entrada');

    await takeQuota(ctx.admin, ctx.userId, ctx.timezone);

    const out = await askJSON(Out, OUT_SCHEMA, {
      system: SYSTEM,
      effort: 'low',
      content: [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
        { type: 'text', text: `Refeição: ${mealType ?? 'não informada'}. Identifique os alimentos e as porções.` }
      ]
    });

    const items = [];
    for (const it of out.items) {
      let match: { id: number; name: string; kcal_100g: number; protein_100g: number; carbs_100g: number; fat_100g: number; score: number } | null = null;
      for (const q of [it.taco_hint, it.nome]) {
        if (!q.trim()) continue;
        const { data } = await ctx.db.rpc('taco_search', { q, lim: 1 });
        const top = data?.[0];
        if (top && top.score >= MIN_SCORE) {
          match = top;
          break;
        }
      }
      items.push({
        nome: it.nome,
        gramas: Math.round(it.gramas),
        confianca: it.confianca,
        source: match ? 'taco' : 'ai_estimate',
        taco_id: match?.id ?? null,
        taco_nome: match?.name ?? null,
        por_100g: match
          ? { kcal: Number(match.kcal_100g), proteina: Number(match.protein_100g), carbo: Number(match.carbs_100g), gordura: Number(match.fat_100g) }
          : { kcal: it.kcal_100g, proteina: it.proteina_100g, carbo: it.carbo_100g, gordura: it.gordura_100g }
      });
    }
    return json({ meal_type: mealType, items });
  })
);
