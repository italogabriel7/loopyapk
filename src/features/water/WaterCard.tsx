import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Droplet } from 'lucide-react';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useUndoToast } from '../../components/ui/UndoToast';
import { fmtNum } from '../../domain/dates';
import { waterRepo } from '../../repos/waterRepo';
import { WaterSheet } from './WaterSheet';

/** Card compacto do Início: total / meta, barra e +250 / +500. Tocar no título abre o histórico. */
export function WaterCard({ day, goal, bonus }: { day: string; goal: number; bonus?: { ml: number; reason: string | null } | null }) {
  const total = useLiveQuery(() => waterRepo.totalByDate(day), [day]) ?? 0;
  const [open, setOpen] = useState(false);
  const undoToast = useUndoToast();

  const add = async (ml: number) => {
    const e = await waterRepo.add(ml, day);
    undoToast.show(`+${fmtNum(ml)} ml de água`, () => waterRepo.remove(e.id));
  };

  const btn = {
    flex: 1, height: 44, borderRadius: 12, background: 'var(--surface-2)', color: 'var(--water)', fontSize: 14, fontWeight: 600
  } as const;

  return (
    <section className="card stack" style={{ gap: 12 }} aria-label="Água">
      <button
        className="row-between"
        style={{ minHeight: 32, color: 'var(--text)', textAlign: 'left' }}
        onClick={() => setOpen(true)}
        aria-label={`Água: ${fmtNum(total)} de ${fmtNum(goal)} ml. Abrir histórico`}
      >
        <span className="row" style={{ gap: 8, fontSize: 15, fontWeight: 600 }}>
          <Droplet size={18} color="var(--water)" aria-hidden /> Água
        </span>
        <span className="num" style={{ fontSize: 14 }}>
          <b>{fmtNum(total)}</b>
          <span className="muted"> / {fmtNum(goal)} ml</span>
        </span>
      </button>
      {bonus && bonus.ml > 0 && (
        <span className="label" style={{ marginTop: -6 }}>
          Meta de hoje +{fmtNum(bonus.ml)} ml{bonus.reason ? ` (${bonus.reason})` : ''}
        </span>
      )}
      <ProgressBar value={total} max={goal} color={total >= goal ? 'var(--success)' : 'var(--water)'} height={8} label="Progresso da água" />
      <div className="row" style={{ gap: 8 }}>
        <button style={btn} onClick={() => add(250)}>+250 ml</button>
        <button style={btn} onClick={() => add(500)}>+500 ml</button>
      </div>
      <WaterSheet open={open} onClose={() => setOpen(false)} day={day} />
    </section>
  );
}
