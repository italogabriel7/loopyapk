import { Plus, type LucideIcon } from 'lucide-react';
import styles from './Fab.module.css';

export function Fab({ onClick, label, icon: Icon = Plus }: { onClick: () => void; label: string; icon?: LucideIcon }) {
  return (
    <button className={styles.fab} onClick={onClick} aria-label={label} title={label}>
      <Icon size={26} strokeWidth={2.5} />
    </button>
  );
}
