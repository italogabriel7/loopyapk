import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import s from './primitives.module.css';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  icon?: LucideIcon;
  size?: 'sm' | 'lg';
}

/** Pílula selecionável (32px) ou chip grande (48px) para grades de ações. */
export function Chip({ selected, icon: Icon, size = 'sm', className, children, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      aria-pressed={selected === undefined ? undefined : selected}
      className={[s.chip, size === 'lg' ? s.chipLg : '', selected ? s.chipOn : '', className ?? ''].join(' ')}
      {...rest}
    >
      {Icon && <Icon size={16} aria-hidden />}
      {children}
    </button>
  );
}
