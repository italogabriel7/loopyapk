import { db } from '../db/schema';
import type { Exercise, ExerciseCategory, ISODate, Template, Workout } from '../db/types';
import { matches } from '../domain/text';
import { alive, makeRepo } from './base';

const workouts = makeRepo<Workout>(db.workouts);

export const workoutRepo = {
  ...workouts,

  async byDate(date: ISODate): Promise<Workout[]> {
    return (await db.workouts.where('date').equals(date).toArray()).filter(alive).sort((a, b) => a.time.localeCompare(b.time));
  },

  async between(from: ISODate, to: ISODate): Promise<Workout[]> {
    return (await db.workouts.where('date').between(from, to, true, true).toArray()).filter(alive);
  }
};

export const workoutTotals = (w: Pick<Workout, 'items'>) => ({
  minutes: w.items.reduce((s, i) => s + i.minutes, 0),
  kcal: w.items.reduce((s, i) => s + i.kcal, 0)
});

export const CATEGORY_LABEL: Record<ExerciseCategory, string> = {
  cardio: 'Cardio',
  forca: 'Força',
  esporte: 'Esporte',
  outro: 'Outro'
};

const exercises = makeRepo<Exercise>(db.exercises);

export const exerciseRepo = {
  ...exercises,

  async search(query: string, category?: ExerciseCategory): Promise<Exercise[]> {
    const all = await exercises.all();
    return all
      .filter((e) => (!category || e.category === category) && (!query.trim() || matches(e.name, query)))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  },

  async map(): Promise<Map<string, Exercise>> {
    return new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
  }
};

const templates = makeRepo<Template>(db.templates);

export const templateRepo = {
  ...templates,
  async list(): Promise<Template[]> {
    return (await templates.all()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }
};
