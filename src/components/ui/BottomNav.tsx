import { NavLink } from 'react-router-dom';
import { CalendarDays, Dumbbell, Home, StickyNote, Utensils, type LucideIcon } from 'lucide-react';
import styles from './BottomNav.module.css';

const ITEMS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Início', icon: Home },
  { to: '/comida', label: 'Comida', icon: Utensils },
  { to: '/treino', label: 'Treino', icon: Dumbbell },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/notas', label: 'Notas', icon: StickyNote }
];

/** As 5 abas. O NavLink ativo já recebe aria-current="page". */
export function BottomNav() {
  return (
    <nav className={styles.nav} aria-label="Navegação principal">
      {ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `${styles.item} ${isActive ? styles.active : ''}`}>
          <span className={styles.pill} aria-hidden>
            <Icon size={22} strokeWidth={2} />
          </span>
          <span className={styles.label}>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
