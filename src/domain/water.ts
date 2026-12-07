/** Meta de água: 35 ml por kg, arredondada para múltiplos de 50 ml. */
export function waterGoal(weightKg: number): number {
  return Math.round((35 * weightKg) / 50) * 50;
}

export const DEFAULT_GLASSES = [200, 250, 500];
