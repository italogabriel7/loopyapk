export type MascotMood = 'happy' | 'sleepy' | 'celebrate' | 'sad' | 'idle';

export interface MascotInputs {
  now: Date;
  /** Último recorde ou marco de sequência (ms epoch); null se nunca. */
  lastCelebrationAt: number | null;
  waterMl: number;
  waterGoal: number;
  anyGoalMet: boolean;
}

const CELEBRATE_MS = 2 * 3600_000;

/**
 * Regras, na ordem: comemoração nas últimas 2 h → noite (22:00–05:00) → pouca água depois das 15:00
 * → alguma meta batida → parado.
 */
export function mascotMood(i: MascotInputs): { mood: MascotMood; bubble: string | null } {
  const t = i.now.getTime();
  if (i.lastCelebrationAt != null && t - i.lastCelebrationAt >= 0 && t - i.lastCelebrationAt < CELEBRATE_MS) return { mood: 'celebrate', bubble: null };
  const h = i.now.getHours();
  if (h >= 22 || h < 5) return { mood: 'sleepy', bubble: null };
  if (h >= 15 && i.waterGoal > 0 && i.waterMl < i.waterGoal * 0.3) return { mood: 'sad', bubble: 'Bora beber água?' };
  if (i.anyGoalMet) return { mood: 'happy', bubble: null };
  return { mood: 'idle', bubble: null };
}
