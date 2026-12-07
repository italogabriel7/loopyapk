import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Droplet } from 'lucide-react';
import { RingProgress } from '../../components/RingProgress';
import { useToast } from '../../components/Toast';
import { fmtNum } from '../../domain/dates';
import { waterRepo } from '../../repos/waterRepo';
import { WaterSheet } from './WaterSheet';

/** Card do Início: anel + botões +250 / +500. Tocar abre o histórico. */
export function WaterCard({ day, goal }: { day: string; goal: number }) {
  const total = useLiveQuery(() => waterRepo.totalByDate(day), [day]) ?? 0;
  const [open, setOpen] = useState(false);
  const toast = useToast();

  const add = async (ml: number) => {
    const e = await waterRepo.add(ml, day);
    toast.show(`+${ml} ml de água`, { undo: () => waterRepo.remove(e.id) });
  };

  return (
    <section className="card stack" style={{ gap: 12 }}>
      <button className="row" style={{ color: 'var(--text)', textAlign: 'left' }} onClick={() => setOpen(true)} aria-label="Abrir histórico de água">
        <RingProgress progress={goal ? total / goal : 0} color="var(--water)" overColor="var(--success)" size="sm" />
        <div className="grow">
          <div className="row label">
            <Droplet size={14} color="var(--water)" /> Água
          </div>
          <div className="title-md num">
            {fmtNum(total)} <span className="label">/ {fmtNum(goal)} ml</span>
          </div>
        </div>
      </button>
      <div className="grid-2">
        <button className="btn-ghost" style={{ color: 'var(--water)' }} onClick={() => add(250)}>
          +250 ml
        </button>
        <button className="btn-ghost" style={{ color: 'var(--water)' }} onClick={() => add(500)}>
          +500 ml
        </button>
      </div>
      <WaterSheet open={open} onClose={() => setOpen(false)} day={day} />
    </section>
  );
}
