import { useRef } from 'react';
import { addWeeks, isSameDay } from 'date-fns';
import { capitalize, fmtMonth, WEEKDAY_SHORT, weekOf } from '../domain/dates';
import styles from './DayStrip.module.css';

interface Props {
  selected: Date;
  onSelect: (d: Date) => void;
  /** Dias com marcação (pontinho). */
  marked?: (d: Date) => boolean;
}

/** Semana de segunda a domingo. Deslizar troca de semana. */
export function DayStrip({ selected, onSelect, marked }: Props) {
  const days = weekOf(selected);
  const now = new Date();
  const startX = useRef<number | null>(null);
  const isThisWeek = days.some((d) => isSameDay(d, now));

  return (
    <div
      className={styles.wrap}
      onPointerDown={(e) => (startX.current = e.clientX)}
      onPointerUp={(e) => {
        if (startX.current === null) return;
        const dx = e.clientX - startX.current;
        startX.current = null;
        if (Math.abs(dx) > 50) onSelect(addWeeks(selected, dx < 0 ? 1 : -1));
      }}
    >
      <div className={styles.top}>
        <span className="label">{capitalize(fmtMonth(selected))}</span>
        {!isSameDay(selected, now) && (
          <button className={styles.today} onClick={() => onSelect(now)}>
            {isThisWeek ? 'Hoje' : 'Voltar para hoje'}
          </button>
        )}
      </div>
      <div className={styles.row} role="tablist" aria-label="Dias da semana">
        {days.map((d) => {
          const sel = isSameDay(d, selected);
          return (
            <button
              key={d.toISOString()}
              role="tab"
              aria-selected={sel}
              aria-label={d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
              className={`${styles.chip} ${sel ? styles.sel : ''} ${isSameDay(d, now) ? styles.isToday : ''}`}
              onClick={() => onSelect(d)}
            >
              <span className={styles.wd}>{WEEKDAY_SHORT[d.getDay()]}</span>
              <span className={styles.num}>{d.getDate()}</span>
              {marked?.(d) && <span className={styles.dot} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
