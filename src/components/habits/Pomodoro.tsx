import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { SelectInput } from '../FormField';
import styles from './Pomodoro.module.css';

const FOCUS = 25 * 60;
const BREAK = 5 * 60;

type Phase = 'foco' | 'pausa';

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/**
 * Pomodoro 25/5. Conta pelo relógio (não por ticks), então não atrasa com a aba em segundo plano.
 * Ao fim de cada foco chama onFocusDone(habitId) para marcar o hábito vinculado.
 */
export function Pomodoro({ habits, onFocusDone }: { habits: { id: string; name: string }[]; onFocusDone: (habitId: string | null) => void }) {
  const [phase, setPhase] = useState<Phase>('foco');
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(FOCUS);
  const [habitId, setHabitId] = useState<string>('');
  const done = useRef(onFocusDone);
  done.current = onFocusDone;

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      const s = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setLeft(s);
      if (s > 0) return;
      if (phase === 'foco') {
        done.current(habitId || null);
        setPhase('pausa');
        setEndsAt(Date.now() + BREAK * 1000);
        setLeft(BREAK);
      } else {
        setPhase('foco');
        setEndsAt(null);
        setLeft(FOCUS);
      }
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [endsAt, phase, habitId]);

  const running = endsAt !== null;
  const total = phase === 'foco' ? FOCUS : BREAK;

  return (
    <section className="card stack" aria-label="Pomodoro">
      <div className="row-between">
        <h2 className="title-md">Pomodoro</h2>
        <span className="label">{phase === 'foco' ? 'Foco 25 min' : 'Pausa 5 min'}</span>
      </div>
      <div className={styles.clock} role="timer" aria-live="off" aria-label={`${phase === 'foco' ? 'Foco' : 'Pausa'}: ${mmss(left)}`}>
        <span className={styles.time}>{mmss(left)}</span>
        <span className={styles.bar} aria-hidden>
          <span style={{ width: `${(1 - left / total) * 100}%`, background: phase === 'foco' ? 'var(--accent)' : 'var(--water)' }} />
        </span>
      </div>
      {habits.length > 0 && (
        <label className="stack" style={{ gap: 6 }}>
          <span className="label">Ao terminar o foco, marcar:</span>
          <SelectInput value={habitId} onChange={setHabitId} options={[{ value: '', label: 'Nenhum hábito' }, ...habits.map((h) => ({ value: h.id, label: h.name }))]} />
        </label>
      )}
      <div className="row">
        <button
          className="btn-primary"
          style={{ flex: 1 }}
          onClick={() => {
            if (running) {
              setEndsAt(null); // pausa mantendo o tempo restante
            } else {
              setEndsAt(Date.now() + left * 1000);
            }
          }}
        >
          {running ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />} {running ? 'Pausar' : left < total ? 'Continuar' : 'Começar'}
        </button>
        <button
          className="icon-btn"
          aria-label="Recomeçar"
          onClick={() => {
            setEndsAt(null);
            setPhase('foco');
            setLeft(FOCUS);
          }}
        >
          <RotateCcw size={20} aria-hidden />
        </button>
      </div>
    </section>
  );
}
