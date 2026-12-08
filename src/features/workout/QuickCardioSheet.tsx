import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FormField, NumberInput, TextInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { useUndoToast } from '../../components/ui/UndoToast';
import { exerciseKcal } from '../../domain/calories';
import { fmtNum, nowTime } from '../../domain/dates';
import { CARDIO, type CardioKind } from '../../domain/cardio';
import { useProfile } from '../../hooks/useProfile';
import { exerciseRepo, workoutRepo } from '../../repos/workoutRepo';

/** Registro rápido de cardio: só minutos; as kcal saem do MET × peso. */
export function QuickCardioSheet({ kind, onClose, date }: { kind: CardioKind | null; onClose: () => void; date: string }) {
  const profile = useProfile();
  const undoToast = useUndoToast();
  const [minutes, setMinutes] = useState<number | null>(30);
  const [name, setName] = useState('');
  const cfg = kind ? CARDIO[kind] : null;
  const exercise = useLiveQuery(
    async () => (cfg?.exercise ? (await exerciseRepo.all()).find((e) => e.name === cfg.exercise) ?? null : null),
    [cfg?.exercise]
  );

  useEffect(() => {
    if (kind) {
      setMinutes(30);
      setName('');
    }
  }, [kind]);

  const met = exercise?.met ?? cfg?.met ?? 5;
  const kcal = exerciseKcal(met, profile?.weightKg ?? 70, minutes ?? 0);
  const title = kind === 'outro' ? name.trim() || 'Outra atividade' : cfg?.label ?? '';

  const save = async () => {
    if (!cfg || !minutes) return;
    const w = await workoutRepo.create({
      date,
      time: nowTime(),
      items: [{ exerciseId: exercise?.id ?? '', name: kind === 'outro' ? title : exercise?.name ?? cfg.label, minutes, kcal }],
      photos: [],
      note: null
    });
    onClose();
    undoToast.show(`${title}: ${fmtNum(minutes)} min registrados`, () => workoutRepo.remove(w.id));
  };

  return (
    <Sheet
      open={!!kind}
      onClose={onClose}
      title={kind === 'outro' ? 'Outra atividade' : cfg?.label ?? ''}
      footer={
        <button className="btn-primary" disabled={!minutes} onClick={save}>
          Salvar · {fmtNum(kcal)} kcal
        </button>
      }
    >
      <div className="form-stack">
        {kind === 'outro' && (
          <FormField label="Atividade">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: futebol, natação" />
          </FormField>
        )}
        <FormField label="Minutos" hint={`Estimativa: ${fmtNum(kcal)} kcal (MET ${fmtNum(met, 1)} × seu peso)`}>
          <NumberInput integer value={minutes} onChange={setMinutes} autoFocus={kind !== 'outro'} />
        </FormField>
      </div>
    </Sheet>
  );
}
