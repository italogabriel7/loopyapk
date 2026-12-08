// Respostas JSON + CORS (as functions são chamadas do navegador via supabase.functions.invoke).

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** Erro com status HTTP e mensagem pronta para mostrar na UI (pt-BR). */
export class HttpError extends Error {
  constructor(public status: number, message: string, public code = 'erro') {
    super(message);
  }
}

export const env = (k: string, fallback?: string): string => {
  const v = Deno.env.get(k) ?? fallback;
  if (v === undefined || v === '') throw new Error(`Falta a variável ${k}`);
  return v;
};

/** Envolve o handler: CORS, só POST, e erros viram JSON { error, message }. */
export function handler(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'metodo', message: 'Use POST.' }, 405);
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code, message: e.message }, e.status);
      console.error(e);
      return json({ error: 'interno', message: 'Algo deu errado do nosso lado. Tente de novo.' }, 500);
    }
  };
}
