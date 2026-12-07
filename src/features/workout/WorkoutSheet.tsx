import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2, X } from 'lucide-react';
import { FormField, NumberInput, TimeInput } from '../../components/FormField';
import { PhotoPicker } from '../../components/PhotoPicker';
import { Sheet } from '../../components/Sheet';
import type { PhotoRef, Workout, WorkoutItem } from '../../db/types';
import { exerciseKcal } from '../../domain/calories';
import { fmtNum, nowTime } from '../../domain/dates';
import { useProfile } from '../../hooks/useProfile';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { newId } from '../../repos/base';
import { exerciseRepo, workoutRepo, workoutTotals } from '../../repos/workoutRepo';
import { ExercisePicker } from './ExercisePicker';

interface Props {
  open: boolean;
  onClose: () => void;
  date: string;
  workout?: Workout | null;
}

export function WorkoutSheet({ open, onClose, date, workout }: Props) {
  const profile = useProfile();
  const exercises = useLiveQuery(() => exerciseRepo.map(), []);
  const undoDelete = useUndoDelete();
  const [id, setId] = useState(workout?.id ?? newId());
  const [time, setTime] = useState(workout?.time ?? nowTime());
  const [items, setItems] = useState<WorkoutItem[]>(workout?.items ?? []);
  const [photos, setPhotos] = useState<PhotoRef[]>(workout?.photos ?? []);
  const [note, setNote] = useState(workout?.note ?? '');
  const [picking, setPicking] = useState(false);
  const weight = profile?.weightKg ?? 70;

  useEffect(() => {
    if (!open) return;
    setId(workout?.id ?? newId());
    setTime(workout?.time ?? nowTime());
    setItems(workout?.items ?? []);
    setPhotos(workout?.photos ?? []);
    setNote(workout?.note ?? '');
    if (!workout) setPicking(true);
  }, [open, workout]);

  const kcalFor = (it: WorkoutItem, minutes: number) => {
    const met = exercises?.get(it.exerciseId)?.met;
    return met ? exerciseKcal(met, weight, minutes) : it.minutes ? Math.round((it.kcal / it.minutes) * minutes) : 0;
  };

  const patch = (i: number, p: Partial<WorkoutItem>) =>
    setItems(items.map((x, j) => (j === i ? { ...x, ...p, kcal: p.minutes !== undefined ? kcalFor(x, p.minutes) : x.kcal } : x)));

  const totals = workoutTotals({ items });

  const save = async () => {
    const data = { date: workout?.date ?? date, time, items, photos, note: note.trim() || null };
    if (workout) await workoutRepo.update(workout.id, data);
    else await workoutRepo.create({ id, ...data });
    onClose();
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={workout ? 'Editar treino' : 'Novo treino'}
        tall
        footer={
          <>
            {workout && (
              <button className="btn-ghost text-danger" aria-label="Excluir treino" onClick={async () => { onClose(); await undoDelete(workoutRepo, workout.id, 'Treino excluído'); }}>
                <Trash2 size={18} />
              </button>
            )}
            <button className="btn-primary" disabled={!items.length || items.some((i) => !i.minutes)} onClick={save}>
              Salvar · {fmtNum(totals.kcal)} kcal
            </button>
          </>
        }
      >
        <div className="form-stack">
          <FormField label="Hora">
            <TimeInput value={time} onChange={(e) => setTime(e.target.value)} />
          </FormField>
          <div className="card" style={{ background: 'var(--surface-2)' }}>
            <span className="title-lg num">{fmtNum(totals.minutes)} min · <span style={{ color: 'var(--burned)' }}>{fmtNum(totals.kcal)} kcal</span></span>
            <p className="label">Calculado por MET × {fmtNum(weight, 1)} kg × minutos</p>
          </div>

          {items.map((it, i) => (
            <div key={`${it.exerciseId}-${i}`} className="card stack" style={{ background: 'var(--surface-2)', gap: 8 }}>
              <div className="row-between">
                <span className="body-lg ellipsis">{it.name}</span>
                <button className="icon-btn" aria-label={`Remover ${it.name}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
                  <X size={18} />
                </button>
              </div>
              <div className="grid-2">
                <FormField label="Minutos">
                  <NumberInput integer value={it.minutes || null} onChange={(v) => patch(i, { minutes: v ?? 0 })} />
                </FormField>
                <FormField label="kcal">
                  <NumberInput integer value={it.kcal} onChange={(v) => setItems(items.map((x, j) => (j === i ? { ...x, kcal: v ?? 0 } : x)))} />
                </FormField>
                <FormField label="Séries">
                  <NumberInput integer value={it.sets} onChange={(v) => patch(i, { sets: v })} />
                </FormField>
                <FormField label="Repetições">
                  <NumberInput integer value={it.reps} onChange={(v) => patch(i, { reps: v })} />
                </FormField>
                <FormField label="Carga (kg)">
                  <NumberInput value={it.weightKg} onChange={(v) => patch(i, { weightKg: v })} />
                </FormField>
              </div>
            </div>
          ))}
          <button className="btn-ghost" onClick={() => setPicking(true)}>
            <Plus size={18} /> Adicionar exercício
          </button>

          <FormField label="Fotos">
            <PhotoPicker value={photos} onChange={setPhotos} table="workouts" recordId={id} />
          </FormField>
          <FormField label="Observação">
            <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" />
          </FormField>
        </div>
      </Sheet>
      <ExercisePicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(e) => setItems((cur) => [...cur, { exerciseId: e.id, name: e.name, minutes: 30, sets: null, reps: null, weightKg: null, kcal: exerciseKcal(e.met, weight, 30) }])}
      />
    </>
  );
}
