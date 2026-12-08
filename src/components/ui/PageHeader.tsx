import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import s from './primitives.module.css';

/** Cabeçalho das abas: título 26/800 à esquerda, ações (IconButton) à direita. */
export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className={s.header}>
      <div className={s.headerText}>
        <h1 className={`${s.headerTitle} ellipsis`}>{title}</h1>
        {subtitle && <p className={s.headerSub}>{subtitle}</p>}
      </div>
      {actions && <div className={s.headerActions}>{actions}</div>}
    </header>
  );
}

/** Título de seção com link opcional à direita ("Ver agenda →"). */
export function SectionHeader({ title, linkLabel, onLink, aside }: { title: ReactNode; linkLabel?: string; onLink?: () => void; aside?: ReactNode }) {
  return (
    <div className={s.sectionHead}>
      <h2 className={s.sectionTitle}>{title}</h2>
      {aside}
      {linkLabel && onLink && (
        <button type="button" className={s.sectionLink} onClick={onLink}>
          {linkLabel} <ChevronRight size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}
