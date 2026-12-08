import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import type { Profile } from '../../db/types';
import { shiftDay, today } from '../../domain/dates';
import { currentStreak, mascotStage, type DayFacts, anyGoalMet } from '../../domain/streak';
import { dayFacts } from '../../repos/streakRepo';
import { mascotMood, type MascotMood } from './rules';

export interface MascotState {
  enabled: boolean;
  animate: boolean;
  mood: MascotMood;
  bubble: string | null;
  stage: 0 | 1 | 2 | 3;
  streak: number;
  todayFacts: DayFacts;
}

/** Estado do mascote para agora (reavalia a cada minuto e a cada mudança nos dados). */
export function useMascotState(profile: Profile | null | undefined, waterGoalMl?: number): MascotState | undefined {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const day = today();
  const goal = waterGoalMl ?? profile?.waterGoalMl ?? 0;

  const data = useLiveQuery(async () => {
    const facts = await dayFacts(shiftDay(day, -400), day, goal);
    const met = new Set([...facts].filter(([, f]) => anyGoalMet(f)).map(([d]) => d));
    const last = (await db.settings.get('lastCelebrationAt'))?.value as number | undefined;
    return { facts, met, last: last ?? null };
  }, [day, goal]);

  if (!profile || !data) return undefined;
  const todayFacts = data.facts.get(day) ?? { waterMl: 0, waterGoal: goal, workouts: 0, habitsDone: 0 };
  const streak = currentStreak(data.met, day);
  const { mood, bubble } = mascotMood({
    now,
    lastCelebrationAt: data.last,
    waterMl: todayFacts.waterMl,
    waterGoal: goal,
    anyGoalMet: anyGoalMet(todayFacts)
  });
  return {
    enabled: profile.mascotEnabled !== false,
    animate: profile.animationsEnabled !== false,
    mood,
    bubble,
    stage: mascotStage(streak),
    streak,
    todayFacts
  };
}
