import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { settings } from '../db/settings';
import type { Profile } from '../db/types';
import { today } from '../domain/dates';
import { invokeAI } from '../lib/ai';
import { isSupabaseConfigured } from '../lib/supabase';

export interface WaterBonus {
  date: string;
  tmax: number | null;
  bonus_ml: number;
  motivo: string | null;
}

const key = (d: string) => `waterBonus:${d}`;
const inflight = new Set<string>();

/** Bônus de água do dia (Open-Meteo via Edge Function), consultado no máximo 1x por dia. */
export function useWaterBonus(profile: Profile | null | undefined): WaterBonus | null {
  const d = today();
  const cached = useLiveQuery(() => settings.get<WaterBonus | null>(key(d), null), [d]);
  const hasLoc = profile?.lat != null && profile?.lon != null;

  useEffect(() => {
    if (!hasLoc || cached !== null || !isSupabaseConfigured || !navigator.onLine || inflight.has(d)) return;
    inflight.add(d);
    invokeAI<WaterBonus>('water-goal', {})
      .then((r) => settings.set(key(d), { ...r, date: d }))
      .catch(() => undefined); // sem clima: meta fixa
  }, [hasLoc, cached, d]);

  return hasLoc && cached ? cached : null;
}

/** Esquece o bônus de hoje (ex.: localização mudou). */
export const resetWaterBonus = () => settings.remove(key(today()));

/** Pede a localização (com consentimento) e arredonda para 2 casas (~1 km). */
export function askLocation(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Este aparelho não informa a localização.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 }),
      () => reject(new Error('Sem permissão de localização.')),
      { maximumAge: 3600_000, timeout: 15000 }
    );
  });
}
