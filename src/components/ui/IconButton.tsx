import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import s from './primitives.module.css';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  icon: LucideIcon;
  /** Obrigatório: vira o aria-label. */
  label: string;
  variant?: 'plain' | 'surface' | 'soft' | 'primary';
  iconSize?: number;
}

/** Botão só de ícone, 44×44. */
export function IconButton({ icon: Icon, label, variant = 'plain', iconSize = 22, className, type = 'button', ...rest }: IconButtonProps) {
  const v = { plain: s.iconPlain, surface: s.iconSurface, soft: s.iconSoft, primary: s.iconPrimary }[variant];
  return (
    <button type={type} aria-label={label} title={label} className={`${s.iconBtn} ${v} ${className ?? ''}`} {...rest}>
      <Icon size={iconSize} strokeWidth={2} aria-hidden />
    </button>
  );
}
