import { db } from '../db/schema';
import type { Profile } from '../db/types';
import { kcalGoal } from '../domain/calories';
import { DEFAULT_GLASSES, waterGoal } from '../domain/water';
import { notifyLocalChange } from '../sync/changes';
import { alive, nowISO, type Patch } from './base';

/** Fuso do aparelho (IANA), com o de Fortaleza como reserva. */
export const deviceTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Fortaleza';
  } catch {
    return 'America/Fortaleza';
  }
};

export type ProfileInput = Patch<Profile>;

export const profileRepo = {
  async get(): Promise<Profile | undefined> {
    const p = await db.profile.get('me');
    return alive(p) ? p : undefined;
  },

  /** Cria ou atualiza o perfil (id fixo 'me'). */
  async save(data: ProfileInput): Promise<Profile> {
    const t = nowISO();
    const cur = await db.profile.get('me');
    const row: Profile = {
      ...(cur as Profile),
      settings: cur?.settings ?? { glassSizes: DEFAULT_GLASSES },
      timezone: cur?.timezone ?? deviceTimezone(),
      ...data,
      id: 'me',
      createdAt: cur?.createdAt ?? t,
      updatedAt: t,
      deletedAt: null,
      dirty: 1
    } as Profile;
    await db.profile.put(row);
    notifyLocalChange();
    return row;
  },

  /** Recalcula kcal e água a partir dos dados corporais atuais. */
  async recalcGoals(): Promise<Profile | undefined> {
    const p = await this.get();
    if (!p) return undefined;
    return this.save({ kcalGoal: kcalGoal(p), waterGoalMl: waterGoal(p.weightKg) });
  }
};
