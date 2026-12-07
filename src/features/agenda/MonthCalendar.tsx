import { addDays, addMonths, isSameDay, isSameMonth, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { capitalize, fmtMonth } from '../../domain/dates';
import styles from './MonthCalendar.module.css';

interface Props {
  month: Date;
  onMonth: (d: Date) => void;
  selected: Date;
  onSelect: (d: Date) => void;
  hasEvents: (d: Date) => boolean;
}

const HEAD = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/** Calendário mensal (segunda primeiro) com pontinhos nos dias com compromisso. */
export function MonthCalendar({ month, onMonth, selected, onSelect, hasEvents }: Props) {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const now = new Date();
  return (
    <section className="card">
      <div className="row-between" style={{ marginBottom: 8 }}>
        <button className="icon-btn" aria-label="Mês anterior" onClick={() => onMonth(addMonths(month, -1))}>
          <ChevronLeft size={22} />
        </button>
        <span className="title-md">{capitalize(fmtMonth(month))}</span>
        <button className="icon-btn" aria-label="Próximo mês" onClick={() => onMonth(addMonths(month, 1))}>
          <ChevronRight size={22} />
        </button>
      </div>
      <div className={styles.grid}>
        {HEAD.map((h, i) => (
          <span key={i} className={`label ${styles.head}`}>{h}</span>
        ))}
        {days.map((d) => (
          <button
            key={d.toISOString()}
            className={`${styles.day} ${isSameMonth(d, month) ? '' : styles.out} ${isSameDay(d, selected) ? styles.sel : ''} ${isSameDay(d, now) ? styles.today : ''}`}
            onClick={() => onSelect(d)}
            aria-label={d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}
            aria-pressed={isSameDay(d, selected)}
          >
            {d.getDate()}
            {hasEvents(d) && <span className={styles.dot} />}
          </button>
        ))}
      </div>
    </section>
  );
}
