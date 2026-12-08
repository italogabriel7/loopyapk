import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import s from './primitives.module.css';

interface Props {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Fica fora do botão principal (pode conter outro botão, ex.: Checkbox). */
  trailing?: ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

/** Linha base para refeições, exercícios, compromissos e notas (altura mínima 56). */
export function ListRow({ leading, title, subtitle, trailing, onClick, ariaLabel, className }: Props) {
  const body = (
    <>
      {leading}
      <span className={s.rowText}>
        <span className={s.rowTitle}>{title}</span>
        {subtitle != null && subtitle !== '' && <span className={s.rowSub}>{subtitle}</span>}
      </span>
    </>
  );
  return (
    <div className={`${s.row} ${className ?? ''}`}>
      {onClick ? (
        <button type="button" className={s.rowMain} onClick={onClick} aria-label={ariaLabel}>
          {body}
        </button>
      ) : (
        <div className={s.rowMain}>{body}</div>
      )}
      {trailing != null && <div className={s.rowTrailing}>{trailing}</div>}
    </div>
  );
}

/** Ícone num quadrado arredondado (ou círculo) com fundo suave. */
export function IconBadge({ icon: Icon, size = 36, color = 'var(--lilac)', bg = 'var(--primary-soft)', round }: { icon: LucideIcon; size?: number; color?: string; bg?: string; round?: boolean }) {
  return (
    <span className={s.badge} style={{ width: size, height: size, color, background: bg, borderRadius: round ? '50%' : undefined }} aria-hidden>
      <Icon size={Math.round(size * 0.5)} strokeWidth={2} />
    </span>
  );
}
