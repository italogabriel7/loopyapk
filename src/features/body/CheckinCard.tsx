import { useLiveQuery } from 'dexie-react-hooks';
import { BatteryMedium, Moon } from 'lucide-react';
import { today } from '../../domain/dates';
import { checkinRepo } from '../../repos/checkinRepo';
import styles from './CheckinCard.module.css';

const SCALE = [1, 2, 3, 4, 5];

/** Check-in matinal: energia e sono de 1 a 5, um toque cada. */
export function CheckinCard() {
  const day = today();
  const c = useLiveQuery(() => checkinRepo.byDate(day), [day]);
  const row = (label: string, icon: React.ReactNode, field: 'energy' | 'sleep') => (
    <div className={styles.row} role="radiogroup" aria-label={label}>
      <span className={styles.label}>
        {icon} {label}
      </span>
      <div className={styles.scale}>
        {SCALE.map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={c?.[field] === n}
            aria-label={`${label} ${n} de 5`}
            className={styles.dot}
            onClick={() => void checkinRepo.set(day, { [field]: n })}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <section className="card stack" style={{ gap: 10 }} aria-label="Check-in de hoje">
      <span className="label">Como você acordou?</span>
      {row('Energia', <BatteryMedium size={16} aria-hidden />, 'energy')}
      {row('Sono', <Moon size={16} aria-hidden />, 'sleep')}
    </section>
  );
}
