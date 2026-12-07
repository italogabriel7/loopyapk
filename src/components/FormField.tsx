import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import styles from './FormField.module.css';

/** Rótulo + campo. */
export function FormField({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`${styles.field} ${className ?? ''}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className={styles.hint}>{hint}</span>}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="input" {...props} />;
}

const toText = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? '' : String(v).replace('.', ','));
const parseNum = (s: string): number | null => {
  const t = s.replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

type NumberProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  /** Só inteiros (teclado numérico sem vírgula). */
  integer?: boolean;
};

/** Número aceitando vírgula decimal (pt-BR). */
export function NumberInput({ value, onChange, integer, ...rest }: NumberProps) {
  const [text, setText] = useState(toText(value));
  const last = useRef(value);

  useEffect(() => {
    // valor mudou de fora (não pela digitação)
    if (value !== last.current) {
      last.current = value;
      setText(toText(value));
    }
  }, [value]);

  return (
    <input
      className="input num"
      inputMode={integer ? 'numeric' : 'decimal'}
      {...rest}
      value={text}
      onChange={(e) => {
        const t = integer ? e.target.value.replace(/\D/g, '') : e.target.value.replace(/[^\d,.-]/g, '');
        setText(t);
        const n = parseNum(t);
        last.current = n;
        onChange(n);
      }}
    />
  );
}

type SelectProps<T extends string> = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
};

export function SelectInput<T extends string>({ value, onChange, options, ...rest }: SelectProps<T>) {
  return (
    <select className="input" {...rest} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function DateInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <input className="input" type="date" {...props} />;
}

export function TimeInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <input className="input" type="time" {...props} />;
}

/** Chips de escolha (única ou múltipla). */
export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  multiple
}: {
  options: { value: T; label: string; color?: string }[];
  value: T | T[];
  onChange: (v: T | T[]) => void;
  multiple?: boolean;
}) {
  const selected = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div className={styles.chips} role={multiple ? 'group' : 'radiogroup'}>
      {options.map((o) => (
        <button
          type="button"
          key={String(o.value)}
          role={multiple ? 'checkbox' : 'radio'}
          aria-checked={selected(o.value)}
          className={`${styles.chip} ${selected(o.value) ? styles.chipOn : ''}`}
          onClick={() => {
            if (!multiple) return onChange(o.value);
            const arr = Array.isArray(value) ? value : [];
            onChange(arr.includes(o.value) ? arr.filter((x) => x !== o.value) : [...arr, o.value]);
          }}
        >
          {o.color && <span className={styles.dot} style={{ background: o.color }} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Interruptor liga/desliga. */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={styles.switchRow} onClick={() => onChange(!checked)}>
      <span className="body-lg">{label}</span>
      <span className={`${styles.switch} ${checked ? styles.switchOn : ''}`} aria-hidden>
        <span />
      </span>
    </button>
  );
}
