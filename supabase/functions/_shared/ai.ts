// Chamada ao Claude com saída JSON validada (structured outputs + zod) e 1 nova tentativa.
// Secrets: ANTHROPIC_API_KEY (obrigatória), AI_MODEL (opcional, padrão claude-opus-5-5).
import Anthropic from 'npm:@anthropic-ai/sdk@1.18.0';
import type { z } from 'npm:zod@3.25.76';
import { env, HttpError } from './http.ts';

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), maxRetries: 2 }));
export const model = () => env('AI_MODEL', 'claude-opus-5-5');

type Effort = 'low' | 'medium' | 'high';
export type UserContent = Anthropic.Beta.BetaContentBlockParam[] | string;

interface Ask {
  system: string;
  content: UserContent;
  effort?: Effort;
  maxTokens?: number;
}

/** Recusa do modelo, JSON inválido duas vezes ou erro da API viram mensagens amigáveis. */
function apiError(e: unknown): never {
  if (e instanceof HttpError) throw e;
  if (e instanceof Anthropic.RateLimitError) throw new HttpError(503, 'A IA está ocupada agora. Tente de novo em instantes.', 'ia_ocupada');
  if (e instanceof Anthropic.AuthenticationError) throw new HttpError(500, 'A chave da IA não está configurada no servidor.', 'ia_config');
  if (e instanceof Anthropic.BadRequestError) {
    console.error('Anthropic 400:', e.message);
    throw new HttpError(422, 'Não consegui processar este conteúdo.', 'ia_entrada');
  }
  if (e instanceof Anthropic.APIError) {
    console.error(`Anthropic ${e.status}:`, e.message);
    throw new HttpError(502, 'A IA não respondeu. Tente de novo.', 'ia_erro');
  }
  if (e instanceof Anthropic.APIConnectionError) throw new HttpError(502, 'Sem conexão com a IA. Tente de novo.', 'ia_erro');
  throw e;
}

async function call(a: Ask, format?: Record<string, unknown>) {
  try {
    return await anthropic().beta.messages.create({
      model: model(),
      max_tokens: a.maxTokens ?? 8000,
      // Se o classificador de segurança recusar, o servidor tenta o modelo de reserva recomendado.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: a.system,
      messages: [{ role: 'user', content: a.content }],
      output_config: { effort: a.effort ?? 'low', ...(format ? { format: { type: 'json_schema', schema: format } } : {}) }
    });
  } catch (e) {
    apiError(e);
  }
}

const textOf = (r: Anthropic.Beta.BetaMessage) =>
  r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();

/**
 * Resposta em JSON. `jsonSchema` vai para o structured outputs; `schema` (zod) valida de novo aqui.
 * JSON inválido ou cortado (max_tokens): tenta mais 1 vez; falhou de novo → 502.
 */
export async function askJSON<T>(schema: z.ZodType<T>, jsonSchema: Record<string, unknown>, a: Ask): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await call(a, jsonSchema);
    if (r.stop_reason === 'refusal') throw new HttpError(422, 'A IA não quis responder a isso.', 'ia_recusa');
    try {
      const parsed = schema.safeParse(JSON.parse(textOf(r)));
      if (parsed.success) return parsed.data;
      console.warn(`JSON fora do esquema (tentativa ${attempt + 1}):`, parsed.error.message);
    } catch {
      console.warn(`JSON inválido (tentativa ${attempt + 1}), stop_reason=${r.stop_reason}`);
    }
  }
  throw new HttpError(502, 'A IA respondeu num formato inesperado. Tente de novo.', 'ia_formato');
}

/** Resposta em texto livre (markdown curto). */
export async function askText(a: Ask): Promise<string> {
  const r = await call(a);
  if (r.stop_reason === 'refusal') throw new HttpError(422, 'A IA não quis responder a isso.', 'ia_recusa');
  const t = textOf(r);
  if (!t) throw new HttpError(502, 'A IA não respondeu. Tente de novo.', 'ia_erro');
  return t;
}
