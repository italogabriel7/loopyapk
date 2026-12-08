/** Meta de água: 35 ml por kg, arredondada para múltiplos de 50 ml. */
export function waterGoal(weightKg: number): number {
  return Math.round((35 * weightKg) / 50) * 50;
}

export const DEFAULT_GLASSES = [200, 250, 500];

/** Meta extra pelo calor: máxima ≥ 35 °C → +750 ml; ≥ 32 °C → +500 ml. */
export function heatBonus(tmaxC: number | null | undefined): { ml: number; reason: string | null } {
  if (tmaxC == null || !Number.isFinite(tmaxC)) return { ml: 0, reason: null };
  if (tmaxC >= 35) return { ml: 750, reason: 'dia muito quente' };
  if (tmaxC >= 32) return { ml: 500, reason: 'dia quente' };
  return { ml: 0, reason: null };
}
