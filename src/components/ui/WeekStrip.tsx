import { useRef } from 'react';
import { addWeeks, isSameDay, isSameMonth } from 'date-fns';
import { CalendarDays } from 'lucide-react';
import { capitalize, parseDay, toDay, WEEKDAY_SHORT, weekOf } from '../../domain/dates';
import styles from './WeekStrip.module.css';

interface Props {
  selected: Date;
  onSelect: (d: Date) => void;
  /** Dias (yyyy-MM-dd) com algum registro: ganham o pontinho. */
  daysWithData?: ReadonlySet<string>;
}

const SWIPE_PX = 50;
const monthShort = (d: Date) => capitalize(d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''));

/** Semana de segunda a domingo. Deslizar troca de semana; o calendário abre um seletor de data. */
export function WeekStrip({ selected, onSelect, daysWithData }: Props) {
  const days = weekOf(selected);
  const now = new Date();
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const picker = useRef<HTMLInputElement>(null);
  const crossesMonth = !isSameMonth(days[0], days[6]);
  const monthLabel = `${monthShort(days[0])} – ${monthShort(days[6])}`;

  const openPicker = () => {
    const el = picker.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };

  return (
    <div
      className={styles.wrap}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY };
        swiped.current = false;
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
          swiped.current = true;
          onSelect(addWeeks(selected, dx < 0 ? 1 : -1));
        }
      }}
      onPointerCancel={() => (start.current = null)}
      // o "click" que vem logo depois de um swipe não deve selecionar o dia sob o dedo
      onClickCapture={(e) => {
        if (swiped.current) {
          swiped.current = false;
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      <div className={styles.top}>
        {crossesMonth ? (
          <button type="button" className={styles.month} onClick={openPicker} aria-label={`${monthLabel}. Escolher data`}>
            {monthLabel}
          </button>
        ) : (
          <span />
        )}
        <div className={styles.actions}>
          {!isSameDay(selected, now) && (
            <button type="button" className={styles.today} onClick={() => onSelect(now)}>
              Hoje
            </button>
          )}
          <button type="button" className={styles.cal} onClick={openPicker} aria-label="Escolher data">
            <CalendarDays size={18} aria-hidden />
          </button>
          <input
            ref={picker}
            type="date"
            className={styles.picker}
            tabIndex={-1}
            aria-hidden
            value={toDay(selected)}
            onChange={(e) => e.target.value && onSelect(parseDay(e.target.value))}
          />
        </div>
      </div>
      <div className={styles.row} role="tablist" aria-label="Dias da semana">
        {days.map((d) => {
          const sel = isSameDay(d, selected);
          const has = daysWithData?.has(toDay(d)) ?? false;
          return (
            <button
              key={d.toISOString()}
              type="button"
              role="tab"
              aria-selected={sel}
              aria-label={`${d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}${has ? ', com registros' : ''}`}
              className={`${styles.day} ${sel ? styles.sel : ''} ${isSameDay(d, now) ? styles.isToday : ''}`}
              onClick={() => onSelect(d)}
            >
              <span className={styles.wd}>{WEEKDAY_SHORT[d.getDay()]}</span>
              <span className={styles.num}>{d.getDate()}</span>
              <span className={`${styles.dot} ${has ? styles.dotOn : ''}`} aria-hidden />
            </button>
          );
        })}
      </div>
    </div>
  );
}
