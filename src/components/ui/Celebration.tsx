import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Trophy } from 'lucide-react';
import styles from './Celebration.module.css';

const COLORS = ['var(--accent)', 'var(--protein)', 'var(--fat)', 'var(--water)', 'var(--success)'];
const PIECES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i % 7) * 0.08,
  rot: (i * 53) % 360,
  color: COLORS[i % COLORS.length]
}));

/**
 * Comemoração de recorde: confete + cartão. Some sozinha em 2,8 s ou ao tocar.
 * `icon` troca o troféu (ex.: o mascote comemorando).
 */
export function Celebration({ title, detail, onDone, icon }: { title: string; detail?: string; onDone: () => void; icon?: ReactNode }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, [onDone]);

  return createPortal(
    <div className={styles.overlay} role="alert" onClick={onDone}>
      <div className={styles.confetti} aria-hidden>
        {PIECES.map((p, i) => (
          <span key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, background: p.color, transform: `rotate(${p.rot}deg)` }} />
        ))}
      </div>
      <div className={styles.card}>
        {icon ?? (
          <span className={styles.badge} aria-hidden>
            <Trophy size={40} />
          </span>
        )}
        <p className={styles.title}>{title}</p>
        {detail && <p className={styles.detail}>{detail}</p>}
      </div>
    </div>,
    document.body
  );
}
