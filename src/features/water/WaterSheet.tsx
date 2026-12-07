import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { GlassWater, Plus, Trash2, X } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { NumberInput, TimeInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { fmtNum } from '../../domain/dates';
import { DEFAULT_GLASSES } from '../../domain/water';
import { useProfile } from '../../hooks/useProfile';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { profileRepo } from '../../repos/profileRepo';
import { waterRepo } from '../../repos/waterRepo';

/** Histórico do dia (editar/excluir) e tamanhos de copo configuráveis. */
export function WaterSheet({ open, onClose, day }: { open: boolean; onClose: () => void; day: string }) {
  const entries = useLiveQuery(() => waterRepo.byDate(day), [day]) ?? [];
  const profile = useProfile();
  const undoDelete = useUndoDelete();
  const [newSize, setNewSize] = useState<number | null>(null);
  const glasses = profile?.settings?.glassSizes ?? DEFAULT_GLASSES;
  const total = entries.reduce((s, e) => s + e.ml, 0);

  const setGlasses = (sizes: number[]) =>
    profileRepo.save({ settings: { ...(profile?.settings ?? { glassSizes: [] }), glassSizes: [...new Set(sizes)].sort((a, b) => a - b) } });

  return (
    <Sheet open={open} onClose={onClose} title="Água" tall>
      <div className="form-stack">
        <div className="row-between">
          <span className="title-lg num">{fmtNum(total)} ml</span>
          <span className="label num">meta {fmtNum(profile?.waterGoalMl ?? 0)} ml</span>
        </div>

        <div className="row wrap">
          {glasses.map((ml) => (
            <button key={ml} className="btn-ghost" style={{ color: 'var(--water)' }} onClick={() => waterRepo.add(ml, day)}>
              <Plus size={16} /> {ml} ml
            </button>
          ))}
        </div>

        <section>
          <span className="label">Registros do dia</span>
          {entries.length === 0 ? (
            <EmptyState icon={GlassWater} text="Nenhum copo registrado." actionLabel="Registrar 250 ml" onAction={() => waterRepo.add(250, day)} />
          ) : (
            <div className="list">
              {entries.map((e) => (
                <div key={e.id} className="list-item">
                  <div style={{ width: 110 }}>
                    <TimeInput aria-label="Hora" value={e.time} onChange={(ev) => ev.target.value && waterRepo.update(e.id, { time: ev.target.value })} />
                  </div>
                  <div className="grow">
                    <NumberInput aria-label="Mililitros" integer value={e.ml} onChange={(v) => v && v > 0 && waterRepo.update(e.id, { ml: v })} />
                  </div>
                  <span className="label">ml</span>
                  <button className="icon-btn" aria-label="Excluir registro" onClick={() => undoDelete(waterRepo, e.id, 'Registro de água excluído')}>
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="stack" style={{ gap: 8 }}>
          <span className="label">Tamanhos de copo</span>
          <div className="row wrap">
            {glasses.map((ml) => (
              <span key={ml} className="pill" style={{ background: 'var(--surface-2)' }}>
                {ml} ml
                <button className="icon-btn" style={{ width: 28, height: 28 }} aria-label={`Remover copo de ${ml} ml`} disabled={glasses.length <= 1} onClick={() => setGlasses(glasses.filter((g) => g !== ml))}>
                  <X size={14} />
                </button>
              </span>
            ))}
          </div>
          <div className="row">
            <NumberInput integer aria-label="Novo tamanho de copo (ml)" placeholder="Ex.: 350" value={newSize} onChange={setNewSize} />
            <button
              className="btn-ghost"
              disabled={!newSize || newSize <= 0}
              onClick={() => {
                if (newSize) void setGlasses([...glasses, newSize]);
                setNewSize(null);
              }}
            >
              Adicionar
            </button>
          </div>
        </section>
      </div>
    </Sheet>
  );
}
