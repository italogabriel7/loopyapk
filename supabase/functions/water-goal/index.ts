// Meta de água pelo clima: lê a localização salva no perfil (só existe com consentimento),
// consulta a máxima do dia na Open-Meteo (grátis, sem chave) e devolve o bônus.
// O app chama 1x por dia e guarda o resultado. Não conta no limite de IA.
import { requireUser } from '../_shared/auth.ts';
import { handler, HttpError, json } from '../_shared/http.ts';
import { localDate } from '../_shared/time.ts';

/** Igual a src/domain/water.ts (heatBonus). */
function heatBonus(tmax: number | null) {
  if (tmax == null || !Number.isFinite(tmax)) return { ml: 0, reason: null };
  if (tmax >= 35) return { ml: 750, reason: 'dia muito quente' };
  if (tmax >= 32) return { ml: 500, reason: 'dia quente' };
  return { ml: 0, reason: null };
}

Deno.serve(
  handler(async (req) => {
    const ctx = await requireUser(req);
    const { data: p } = await ctx.db.from('profiles').select('lat, lon').eq('id', ctx.userId).maybeSingle();
    const date = localDate(new Date(), ctx.timezone);
    if (p?.lat == null || p?.lon == null) return json({ date, tmax: null, bonus_ml: 0, motivo: null, sem_localizacao: true });

    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', String(p.lat));
    url.searchParams.set('longitude', String(p.lon));
    url.searchParams.set('daily', 'temperature_2m_max');
    url.searchParams.set('timezone', ctx.timezone);
    url.searchParams.set('forecast_days', '1');
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!r?.ok) throw new HttpError(502, 'Não consegui consultar o clima agora.', 'clima');
    const body = (await r.json()) as { daily?: { temperature_2m_max?: (number | null)[] } };
    const tmax = body.daily?.temperature_2m_max?.[0] ?? null;
    const b = heatBonus(tmax);
    return json({ date, tmax, bonus_ml: b.ml, motivo: b.reason });
  })
);
