import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { localDate } from './time.ts';
import { env, HttpError } from './http.ts';

/**
 * Reserva 1 uso de IA do dia (no fuso do usuário). Passou do limite → 429.
 * A reserva vem ANTES da chamada ao modelo: uma falha também conta (evita abuso por retry).
 */
export async function takeQuota(admin: SupabaseClient, userId: string, timezone: string) {
  const limit = Number(env('AI_DAILY_LIMIT', '30'));
  const { data, error } = await admin.rpc('ai_usage_take', { p_user: userId, p_date: localDate(new Date(), timezone), p_limit: limit });
  if (error) throw new Error(`ai_usage_take: ${error.message}`);
  if (data === -1) {
    throw new HttpError(429, `Você usou as ${limit} análises de IA de hoje. Amanhã tem mais.`, 'limite');
  }
}
