import { Check } from 'lucide-react';
import s from './primitives.module.css';

interface Props {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Texto para leitores de tela. */
  label: string;
  disabled?: boolean;
}

/** Caixa de 22px com área de toque de 44px; marcada fica verde. */
export function Checkbox({ checked, onChange, label, disabled }: Props) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={s.checkHit}
      onClick={() => onChange(!checked)}
    >
      <span className={`${s.checkBox} ${checked ? s.checkOn : ''}`} aria-hidden>
        {checked && <Check size={14} strokeWidth={3.2} />}
      </span>
    </button>
  );
}
