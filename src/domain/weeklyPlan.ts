import type { Profile, Template } from '../db/types';
import { profileRepo } from '../repos/profileRepo';

/** Ficha planejada para o dia da semana (0 = domingo). undefined = descanso ou ficha apagada. */
export function plannedTemplate(profile: Profile, weekday: number, templates: Template[]): Template | undefined {
  const id = profile.settings.weeklyPlan?.[String(weekday)];
  return id ? templates.find((t) => t.id === id) : undefined;
}

export const hasWeeklyPlan = (profile: Profile) => Object.values(profile.settings.weeklyPlan ?? {}).some(Boolean);

/** Lê o perfil atual do banco (não o da tela) para duas mudanças seguidas não se sobrescreverem. */
export async function setPlannedTemplate(weekday: number, templateId: string | null) {
  const cur = await profileRepo.get();
  if (!cur) return;
  const weeklyPlan = { ...(cur.settings.weeklyPlan ?? {}), [String(weekday)]: templateId };
  await profileRepo.save({ settings: { ...cur.settings, weeklyPlan } });
}

/** Duração estimada: séries × (≈45 s de execução + descanso). */
export function estimateMinutes(t: Template): number {
  const sec = t.exercises.reduce((s, e) => s + e.sets * (45 + e.restSec), 0);
  return Math.max(5, Math.round(sec / 60 / 5) * 5);
}
