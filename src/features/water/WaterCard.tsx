import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Droplet, History } from 'lucide-react';
import { Mascot } from '../../components/brand/Mascot';
import { useToast } from '../../components/Toast';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { fmtNum } from '../../domain/dates';
import { waterRepo } from '../../repos/waterRepo';
import { WaterSheet } from './WaterSheet';
import styles from './WaterCard.module.css';

interface Props {
  day: string;
  goal: number;
  bonus?: { ml: number; reason: string | null } | null;
  /** null = mascote desligado; boolean = animação ligada/desligada. */
  mascot?: boolean | null;
}

/** Card de água do Início: total / meta, barra azul e +250 / +500 com "Desfazer". */
export function WaterCard({ day, goal, bonus, mascot = null }: Props) {
  const total = useLiveQuery(() => waterRepo.totalByDate(day), [day]) ?? 0;
  const [open, setOpen] = useState(false);
  const toast = useToast();

  const add = async (ml: number) => {
    const before = await waterRepo.totalByDate(day);
    const e = await waterRepo.add(ml, day);
    const reached = goal > 0 && before < goal && before + ml >= goal;
    toast.show(reached ? `Meta de água batida! +${fmtNum(ml)} ml` : `+${fmtNum(ml)} ml de água`, {
      undo: () => waterRepo.remove(e.id),
      duration: 5000,
      icon: reached && mascot !== null ? <Mascot state="hidratando" size={48} animate={mascot} decorative /> : undefined
    });
  };

  const done = goal > 0 && total >= goal;

  return (
    <section className="card stack" style={{ gap: 12 }} aria-label="Água">
      <div className="row-between">
        <span className="row" style={{ gap: 10 }}>
          <span className={styles.icon} aria-hidden>
            <Droplet size={18} />
          </span>
          <span>
            <span className={styles.title}>Água</span>
            <span className="num" style={{ display: 'block', fontSize: 13 }}>
              <b>{fmtNum(total)}</b>
              <span className="muted"> / {fmtNum(goal)} ml</span>
            </span>
          </span>
        </span>
        <button className="icon-btn" onClick={() => setOpen(true)} aria-label={`Água: ${fmtNum(total)} de ${fmtNum(goal)} ml. Abrir histórico`}>
          <History size={20} color="var(--text-2)" aria-hidden />
        </button>
      </div>
      {bonus && bonus.ml > 0 && (
        <span className="label" style={{ marginTop: -6 }}>
          Meta de hoje +{fmtNum(bonus.ml)} ml{bonus.reason ? ` (${bonus.reason})` : ''}
        </span>
      )}
      <ProgressBar value={total} max={goal} color={done ? 'var(--success)' : 'var(--water)'} height={8} label="Progresso da água" />
      <div className="row" style={{ gap: 8 }}>
        <button className={styles.add} onClick={() => add(250)}>+250 ml</button>
        <button className={styles.add} onClick={() => add(500)}>+500 ml</button>
      </div>
      <WaterSheet open={open} onClose={() => setOpen(false)} day={day} />
    </section>
  );
}
