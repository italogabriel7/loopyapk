// Tipos de todas as tabelas locais (Dexie). Os nomes de campo viram snake_case no Supabase.

/** yyyy-MM-dd (dia local) */
export type ISODate = string;
/** ISO completo em UTC (Date.toISOString()) */
export type ISODateTime = string;
/** HH:mm */
export type HHmm = string;

/** Campos de sincronização presentes em todas as tabelas sincronizadas. */
export interface SyncFields {
  /** null = dado global (seed); undefined = ainda não veio do servidor */
  userId?: string | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  /** soft delete: some da UI; a linha só é apagada de verdade depois que o servidor confirma */
  deletedAt?: ISODateTime | null;
  /** 1 = alteração local ainda não enviada */
  dirty: 0 | 1;
}

/** Referência de foto. O Blob fica em db.photoCache (chave = path). */
export interface PhotoRef {
  path: string;
}

export type Sex = 'M' | 'F';
export type Activity = 'sedentario' | 'leve' | 'moderado' | 'intenso' | 'muito_intenso';
export type Goal = 'perder' | 'manter' | 'ganhar';

export interface ProfileSettings {
  glassSizes: number[];
  /**
   * Rotina semanal de treino: dia da semana ('0' = domingo … '6' = sábado) → id da ficha.
   * Ausente ou null = descanso. Fica no jsonb `profiles.settings`, então sincroniza sem migração.
   */
  weeklyPlan?: Record<string, string | null>;
  /** Lembrete de água a cada N horas (08:00–22:00); null/ausente = desligado. */
  waterReminderHours?: number | null;
  /** Lembrete do treino do dia (HH:mm); null/ausente = desligado. */
  workoutReminderTime?: HHmm | null;
  /** Agendas .ics assinadas (URLs https/webcal). */
  icsUrls?: string[];
}

export interface Profile extends SyncFields {
  id: 'me';
  name: string;
  sex: Sex;
  birthDate: ISODate;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: Goal;
  kcalGoal: number;
  waterGoalMl: number;
  photo?: PhotoRef | null;
  /** Fuso IANA usado pelas funções de IA (datas de compromissos, limite diário). */
  timezone?: string | null;
  /** Localização aproximada (2 casas) para a meta de água pelo clima. Só com consentimento. */
  lat?: number | null;
  lon?: number | null;
  /** Mascote e animações (padrão: ligados). */
  mascotEnabled?: boolean | null;
  animationsEnabled?: boolean | null;
  settings: ProfileSettings;
}

export interface Food extends SyncFields {
  id: string;
  name: string;
  kcalPer100: number;
  proteinPer100: number;
  carbPer100: number;
  fatPer100: number;
  portionName?: string | null;
  portionGrams?: number | null;
  barcode?: string | null;
  isCustom: boolean;
}

/** Alimento favorito (estrela na busca). */
export interface FoodFavorite extends SyncFields {
  id: string;
  foodId: string;
  defaultGrams?: number | null;
}

export type MealType = 'cafe' | 'almoco' | 'lanche' | 'jantar' | 'ceia';

/** Valores congelados no momento do registro. */
export interface MealItem {
  foodId: string;
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
  /** Origem dos valores quando não vêm de um alimento local: 'taco' ou 'ai_estimate' (foto com IA). */
  source?: 'taco' | 'ai_estimate' | null;
}

export interface Meal extends SyncFields {
  id: string;
  date: ISODate;
  time: HHmm;
  type: MealType;
  items: MealItem[];
  photos: PhotoRef[];
  note?: string | null;
}

export interface WaterEntry extends SyncFields {
  id: string;
  date: ISODate;
  time: HHmm;
  ml: number;
}

export type ExerciseCategory = 'cardio' | 'forca' | 'esporte' | 'outro';

export interface Exercise extends SyncFields {
  id: string;
  name: string;
  category: ExerciseCategory;
  met: number;
}

/** Uma série feita na sessão de treino. */
export interface SetLog {
  weightKg: number | null;
  reps: number | null;
  doneAt: ISODateTime;
}

export interface WorkoutItem {
  exerciseId: string;
  name: string;
  minutes: number;
  sets?: number | null;
  reps?: number | null;
  weightKg?: number | null;
  kcal: number;
  /** Séries feitas, na ordem (só nos treinos registrados pela sessão). Fica no jsonb `items`. */
  setLog?: SetLog[] | null;
}

export interface Workout extends SyncFields {
  id: string;
  date: ISODate;
  time: HHmm;
  /** Ficha usada (sessão de treino); null = registro manual ou cardio. */
  templateId?: string | null;
  items: WorkoutItem[];
  photos: PhotoRef[];
  note?: string | null;
}

export interface TemplateExercise {
  exerciseId: string;
  name: string;
  sets: number;
  reps: number;
  weightKg?: number | null;
  restSec: number;
}

export interface Template extends SyncFields {
  id: string;
  name: string;
  exercises: TemplateExercise[];
}

export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly';

/** "Event" no spec; renomeado para não colidir com o Event do DOM. */
export interface AgendaEvent extends SyncFields {
  id: string;
  title: string;
  description?: string | null;
  start: ISODateTime;
  end?: ISODateTime | null;
  allDay: boolean;
  remindMinutesBefore: number[];
  repeat: Repeat;
  color?: string | null;
  done: boolean;
  /** ids das linhas de reminders agendadas no servidor */
  pushIds: string[];
  /** 'manual' | 'voice' | 'ics' (ausente = manual) */
  source?: EventSource | null;
  /** UID do VEVENT importado (+ data da ocorrência, se expandida): evita duplicar na reimportação. */
  icsUid?: string | null;
}

export type EventSource = 'manual' | 'voice' | 'ics';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export type NoteColor = 'default' | 'lime' | 'orange' | 'blue' | 'purple' | 'green';

export interface Note extends SyncFields {
  id: string;
  title: string;
  body: string;
  checklist: ChecklistItem[];
  color: NoteColor;
  pinned: boolean;
  photos: PhotoRef[];
}

export type RoutineType = 'FACULDADE' | 'ACADEMIA' | 'TRABALHO' | 'REFEICAO' | 'ESTUDO' | 'SONO' | 'OUTRO';

export interface RoutineBlock extends SyncFields {
  id: string;
  /** 0 = domingo … 6 = sábado (Date.getDay()) */
  weekday: number;
  startTime: HHmm;
  endTime: HHmm;
  type: RoutineType;
  title: string;
  remind: boolean;
}

export interface RecipeItem {
  foodId: string;
  name: string;
  grams: number;
}

export interface Recipe extends SyncFields {
  id: string;
  name: string;
  servings: number;
  items: RecipeItem[];
  steps?: string | null;
  photos: PhotoRef[];
}

export interface ShoppingItem extends SyncFields {
  id: string;
  name: string;
  qty?: number | null;
  unit?: string | null;
  checked: boolean;
  fromRecipeId?: string | null;
}

export interface Measurement extends SyncFields {
  id: string;
  date: ISODate;
  weightKg?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
  chestCm?: number | null;
  armCm?: number | null;
  thighCm?: number | null;
  bodyFatPct?: number | null;
  photos: PhotoRef[];
}

/** Hábito personalizado ("Creatina", "Ler"). */
export interface Habit extends SyncFields {
  id: string;
  name: string;
  color: string;
  archived: boolean;
}

/** Check de um hábito num dia (no máximo um por hábito/dia). */
export interface HabitLog extends SyncFields {
  id: string;
  habitId: string;
  date: ISODate;
}

/** Check-in matinal: energia e sono de 1 a 5. */
export interface Checkin extends SyncFields {
  id: string;
  date: ISODate;
  energy: number;
  sleep: number;
}

/** Foto de progresso (bucket privado progress-photos). */
export interface ProgressPhoto extends SyncFields {
  id: string;
  takenOn: ISODate;
  photos: PhotoRef[];
}

// ---- tabelas só locais ----

/** Preferências e metadados do aparelho (não sincroniza). */
export interface Setting {
  key: string;
  value: unknown;
}

/** Cache de fotos. pending = 1 enquanto não subiu para o Storage (nunca é removida pelo limite). */
export interface CachedPhoto {
  path: string;
  blob: Blob;
  size: number;
  lastAccess: number;
  pending: 0 | 1;
}

export type OutboxOp =
  | { seq?: number; kind: 'reminders.replace'; eventId: string; reminders: ReminderRow[]; createdAt: string }
  | { seq?: number; kind: 'reminders.cancel'; eventId: string; createdAt: string }
  | { seq?: number; kind: 'reminder.insert'; reminder: ReminderRow; createdAt: string }
  | { seq?: number; kind: 'reminder.ack'; id: string; createdAt: string };

/** Linha da tabela reminders (formato do cliente). */
export interface ReminderRow {
  id: string;
  eventId: string;
  fireAt: ISODateTime;
  title: string;
  body: string;
  url: string;
}
