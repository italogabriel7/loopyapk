import { db } from '../../db/schema';
import type { Exercise, SetLog, Template, Workout, WorkoutItem } from '../../db/types';
import { exerciseKcal } from '../../domain/calories';
import { toDay, toTime } from '../../domain/dates';
import { alive, type NewRow } from '../../repos/base';

export const DEFAULT_REST_SEC = 90;
const KEY = 'activeSession';

export interface SessionSet {
  weightKg: number | null;
  reps: number | null;
  done: boolean;
  doneAt?: string;
}

export interface SessionExercise {
  exerciseId: string;
  name: string;
  restSec: number;
  sets: SessionSet[];
}

/** Sessão em andamento. Fica só no aparelho (db.settings) até "Finalizar", para sobreviver a recarregar/fechar o app. */
export interface ActiveSession {
  templateId: string;
  templateName: string;
  startedAt: number;
  exercises: SessionExercise[];
  /** fim do descanso atual (ms) */
  restEndsAt: number | null;
}

export async function getActiveSession(): Promise<ActiveSession | null> {
  return ((await db.settings.get(KEY))?.value as ActiveSession | undefined) ?? null;
}
export const saveActiveSession = (s: ActiveSession) => db.settings.put({ key: KEY, value: s });
export const clearActiveSession = () => db.settings.delete(KEY);

/** Séries da última vez que o exercício foi feito (setLog), ou o peso/reps de um registro antigo. */
export async function lastSetsFor(exerciseId: string): Promise<{ weightKg: number | null; reps: number | null }[]> {
  const workouts = (await db.workouts.toArray())
    .filter(alive)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  for (const w of workouts) {
    const it = w.items.find((i) => i.exerciseId === exerciseId);
    if (!it) continue;
    if (it.setLog?.length) return it.setLog.map((s) => ({ weightKg: s.weightKg, reps: s.reps }));
    if (it.weightKg || it.reps) return Array.from({ length: it.sets || 1 }, () => ({ weightKg: it.weightKg ?? null, reps: it.reps ?? null }));
  }
  return [];
}

/** Nova sessão a partir da ficha, com peso e reps da última vez. */
export async function createSession(template: Template, now = Date.now()): Promise<ActiveSession> {
  const exercises: SessionExercise[] = [];
  for (const ex of template.exercises) {
    const last = await lastSetsFor(ex.exerciseId);
    exercises.push({
      exerciseId: ex.exerciseId,
      name: ex.name,
      restSec: ex.restSec || DEFAULT_REST_SEC,
      sets: Array.from({ length: Math.max(1, ex.sets) }, (_, i) => {
        const prev = last[i] ?? last[last.length - 1];
        return { weightKg: prev?.weightKg ?? ex.weightKg ?? null, reps: prev?.reps ?? ex.reps ?? null, done: false };
      })
    });
  }
  return { templateId: template.id, templateName: template.name, startedAt: now, exercises, restEndsAt: null };
}

export interface SessionSummary {
  minutes: number;
  /** Σ peso × reps das séries feitas (kg) */
  volume: number;
  kcal: number;
  sets: number;
}

/** Converte a sessão no registro de treino (só exercícios com séries feitas). */
export function sessionToWorkout(
  s: ActiveSession,
  exercises: Map<string, Exercise>,
  bodyWeightKg: number,
  now = Date.now()
): { workout: NewRow<Workout>; summary: SessionSummary } {
  const minutes = Math.max(1, Math.round((now - s.startedAt) / 60000));
  const doneTotal = s.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0);
  let volume = 0;
  const items: WorkoutItem[] = [];
  for (const e of s.exercises) {
    const done = e.sets.filter((x) => x.done);
    if (!done.length) continue;
    const share = Math.max(1, Math.round((minutes * done.length) / Math.max(doneTotal, 1)));
    const setLog: SetLog[] = done.map((x) => ({ weightKg: x.weightKg, reps: x.reps, doneAt: x.doneAt ?? new Date(now).toISOString() }));
    for (const x of done) volume += (x.weightKg ?? 0) * (x.reps ?? 0);
    const maxW = Math.max(0, ...done.map((x) => x.weightKg ?? 0));
    items.push({
      exerciseId: e.exerciseId,
      name: e.name,
      minutes: share,
      sets: done.length,
      reps: done[done.length - 1].reps,
      weightKg: maxW || null,
      kcal: exerciseKcal(exercises.get(e.exerciseId)?.met ?? 5, bodyWeightKg, share),
      setLog
    });
  }
  const start = new Date(s.startedAt);
  return {
    workout: { date: toDay(start), time: toTime(start), templateId: s.templateId, items, photos: [], note: s.templateName },
    summary: { minutes, volume: Math.round(volume), kcal: items.reduce((k, i) => k + i.kcal, 0), sets: doneTotal }
  };
}
