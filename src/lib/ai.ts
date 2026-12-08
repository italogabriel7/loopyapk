import { FunctionsHttpError } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';

/**
 * Cliente das Edge Functions de IA. A chave da IA fica só no servidor (supabase secrets);
 * aqui vai apenas o JWT do usuário, que o supabase-js anexa sozinho.
 */
export class AIError extends Error {
  constructor(
    message: string,
    /** 'limite' (429), 'offline', 'config', 'sessao' ou o código devolvido pela função */
    readonly code: string,
    readonly status?: number
  ) {
    super(message);
    this.name = 'AIError';
  }
}

export type AIFunction = 'analyze-food-photo' | 'voice-note' | 'ask-data' | 'suggest-food';

export async function invokeAI<T>(name: AIFunction, body: Record<string, unknown> | FormData): Promise<T> {
  if (!isSupabaseConfigured) throw new AIError('Os recursos de IA precisam da conta sincronizada (Supabase).', 'config');
  if (!navigator.onLine) throw new AIError('Sem internet. A IA precisa de conexão.', 'offline');
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) throw new AIError('Entre na sua conta para usar a IA.', 'sessao');

  const { data, error } = await supabase.functions.invoke<T>(name, { body });
  if (!error) return data as T;

  if (error instanceof FunctionsHttpError) {
    const res = error.context as Response;
    let payload: { error?: string; message?: string } = {};
    try {
      payload = await res.json();
    } catch {
      /* corpo não-JSON */
    }
    if (res.status === 429) {
      throw new AIError(payload.message ?? 'Você atingiu o limite de uso da IA de hoje. Amanhã tem mais.', 'limite', 429);
    }
    throw new AIError(payload.message ?? 'A IA não respondeu. Tente de novo.', payload.error ?? 'erro', res.status);
  }
  throw new AIError('Não consegui falar com o servidor. Tente de novo.', 'rede');
}

/** Mensagem pronta para toast/erro inline. */
export const aiMessage = (e: unknown) => (e instanceof AIError ? e.message : 'Algo deu errado. Tente de novo.');
