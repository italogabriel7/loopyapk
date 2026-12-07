import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useConfirm } from '../../components/ConfirmDialog';
import { DateInput, FormField, NumberInput } from '../../components/FormField';
import { PhotoPicker } from '../../components/PhotoPicker';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import type { Measurement, PhotoRef } from '../../db/types';
import { fmtNum, today } from '../../domain/dates';
import { useProfile } from '../../hooks/useProfile';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { newId } from '../../repos/base';
import { profileRepo } from '../../repos/profileRepo';
import { MEASURE_FIELDS, progressRepo, type MeasureKey } from '../../repos/progressRepo';

type Values = Record<MeasureKey, number | null>;
const emptyValues = (): Values => Object.fromEntries(MEASURE_FIELDS.map((f) => [f.key, null])) as Values;

export function MeasurementSheet({ open, onClose, measurement }: { open: boolean; onClose: () => void; measurement?: Measurement | null }) {
  const profile = useProfile();
  const confirm = useConfirm();
  const toast = useToast();
  const undoDelete = useUndoDelete();
  const [id, setId] = useState(newId());
  const [date, setDate] = useState(today());
  const [values, setValues] = useState<Values>(emptyValues());
  const [photos, setPhotos] = useState<PhotoRef[]>([]);

  useEffect(() => {
    if (!open) return;
    setId(measurement?.id ?? newId());
    setDate(measurement?.date ?? today());
    setValues(measurement ? (Object.fromEntries(MEASURE_FIELDS.map((f) => [f.key, measurement[f.key] ?? null])) as Values) : emptyValues());
    setPhotos(measurement?.photos ?? []);
  }, [open, measurement]);

  const hasAny = Object.values(values).some((v) => v != null) || photos.length > 0;

  const save = async () => {
    const data = { date, ...values, photos };
    if (measurement) await progressRepo.update(measurement.id, data);
    else await progressRepo.create({ id, ...data });
    onClose();

    // peso novo e é o registro mais recente → perguntar se atualiza o perfil
    const w = values.weightKg;
    const latest = (await progressRepo.list()).filter((m) => m.weightKg != null).pop();
    if (profile && w && latest?.id === (measurement?.id ?? id) && Math.abs(w - profile.weightKg) >= 0.1) {
      const ok = await confirm({
        title: 'Atualizar o peso do perfil?',
        message: `Mudar de ${fmtNum(profile.weightKg, 1)} kg para ${fmtNum(w, 1)} kg e recalcular as metas de calorias e água.`,
        confirmLabel: 'Atualizar'
      });
      if (ok) {
        await profileRepo.save({ weightKg: w });
        const p = await profileRepo.recalcGoals();
        toast.show(`Metas: ${fmtNum(p?.kcalGoal ?? 0)} kcal · ${fmtNum(p?.waterGoalMl ?? 0)} ml`);
      }
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={measurement ? 'Editar medição' : 'Nova medição'}
      tall
      footer={
        <>
          {measurement && (
            <button className="btn-ghost text-danger" aria-label="Excluir medição" onClick={async () => { onClose(); await undoDelete(progressRepo, measurement.id, 'Medição excluída'); }}>
              <Trash2 size={18} />
            </button>
          )}
          <button className="btn-primary" disabled={!hasAny || !date} onClick={save}>
            Salvar
          </button>
        </>
      }
    >
      <div className="form-stack">
        <FormField label="Data">
          <DateInput value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </FormField>
        <div className="grid-2">
          {MEASURE_FIELDS.map((f) => (
            <FormField key={f.key} label={`${f.label} (${f.unit})`}>
              <NumberInput value={values[f.key]} onChange={(v) => setValues({ ...values, [f.key]: v })} />
            </FormField>
          ))}
        </div>
        <FormField label="Fotos de progresso">
          <PhotoPicker value={photos} onChange={setPhotos} table="measurements" recordId={id} />
        </FormField>
      </div>
    </Sheet>
  );
}
