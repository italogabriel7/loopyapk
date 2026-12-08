import type { ButtonHTMLAttributes } from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import s from './primitives.module.css';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  icon?: LucideIcon;
  loading?: boolean;
  fullWidth?: boolean;
}

/** Botão padrão. `loading` mostra um spinner e desabilita. */
export function Button({ variant = 'primary', size = 'md', icon: Icon, loading, fullWidth, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={[s.btn, s[variant], s[size], fullWidth ? s.full : '', className ?? ''].join(' ')}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 size={18} className={s.spinner} aria-hidden /> : Icon && <Icon size={18} aria-hidden />}
      {children}
    </button>
  );
}
