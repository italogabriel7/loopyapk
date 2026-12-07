import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, X } from 'lucide-react';
import styles from './RestTimer.module.css';

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Contagem regressiva do descanso. Vibra ao terminar; ±15 s. */
export function RestTimer({ seconds, onClose }: { seconds: number; onClose: () => void }) {
  const [end, setEnd] = useState(() => Date.now() + seconds * 1000);
  const [left, setLeft] = useState(seconds);
  const buzzed = useRef(false);

  useEffect(() => {
    const tick = () => {
      const l = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(l);
      if (l === 0 && !buzzed.current) {
        buzzed.current = true;
        navigator.vibrate?.([300, 120, 300, 120, 300]);
      }
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [end]);

  const shift = (d: number) => {
    buzzed.current = false;
    setEnd((e) => Math.max(Date.now(), e + d * 1000));
  };

  return createPortal(
    <div className={styles.wrap} role="timer" aria-live="polite">
      <div className="row-between">
        <span className="label">{left === 0 ? 'Descanso terminado!' : 'Descanso'}</span>
        <button className="icon-btn" aria-label="Fechar cronômetro" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <div className="timer" style={{ textAlign: 'center', color: left === 0 ? 'var(--accent)' : undefined }}>
        {fmt(left)}
      </div>
      <div className="grid-3">
        <button className="btn-ghost" onClick={() => shift(-15)} aria-label="Menos 15 segundos">
          <Minus size={18} /> 15s
        </button>
        <button className="btn-ghost" onClick={onClose}>
          {left === 0 ? 'Continuar' : 'Pular'}
        </button>
        <button className="btn-ghost" onClick={() => shift(15)} aria-label="Mais 15 segundos">
          <Plus size={18} /> 15s
        </button>
      </div>
    </div>,
    document.body
  );
}
