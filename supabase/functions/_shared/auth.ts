import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { env, HttpError } from './http.ts';

export interface Ctx {
  userId: string;
  /** Cliente com o JWT do usuário: o RLS vale em todas as leituras. */
  db: SupabaseClient;
  /** Service role: só para o contador de uso (ai_usage). */
  admin: SupabaseClient;
  timezone: string;
}

export const adminClient = () =>
  createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

/** Valida o JWT da requisição e devolve os clientes + o fuso do perfil. */
export async function requireUser(req: Request): Promise<Ctx> {
  const authorization = req.headers.get('Authorization');
  if (!authorization) throw new HttpError(401, 'Entre na sua conta para usar a IA.', 'auth');
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false },
    global: { headers: { Authorization: authorization } }
  });
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new HttpError(401, 'Sessão expirada. Entre de novo.', 'auth');
  const { data: profile } = await db.from('profiles').select('timezone').eq('id', data.user.id).maybeSingle();
  return { userId: data.user.id, db, admin: adminClient(), timezone: validTimezone(profile?.timezone) };
}

export function validTimezone(tz: unknown): string {
  if (typeof tz === 'string' && tz) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return tz;
    } catch {
      /* fuso inválido: usa o padrão */
    }
  }
  return 'America/Fortaleza';
}
