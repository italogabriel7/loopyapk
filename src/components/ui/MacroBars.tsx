import { fmtNum } from '../../domain/dates';
import { ProgressBar } from './ProgressBar';

export interface MacroValues {
  protein: number;
  carbs: number;
  fat: number;
}

interface Props extends MacroValues {
  goals: MacroValues;
  variant: 'bars' | 'compact';
}

const MACROS = [
  { key: 'protein', label: 'Proteína', short: 'Prot', color: 'var(--protein)' },
  { key: 'carbs', label: 'Carbo', short: 'Carb', color: 'var(--carbs)' },
  { key: 'fat', label: 'Gordura', short: 'Gord', color: 'var(--fat)' }
] as const;

/** Proteína, carbo e gordura em 3 colunas. Cores fixas por macro. */
export function MacroBars({ goals, variant, ...values }: Props) {
  if (variant === 'compact') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, fontSize: 11, whiteSpace: 'nowrap' }}>
        {MACROS.map((m) => (
          <div key={m.key} aria-label={`${m.label}: ${fmtNum(values[m.key])} de ${fmtNum(goals[m.key])} g`} className="num">
            <span aria-hidden style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: m.color, marginRight: 6 }} />
            <span className="muted">{m.short}</span> <b>{fmtNum(values[m.key])}</b>
            <span className="muted">/{fmtNum(goals[m.key])}g</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14, fontSize: 12 }}>
      {MACROS.map((m) => (
        <div key={m.key} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <span className="muted">{m.label}</span>
          <ProgressBar value={values[m.key]} max={goals[m.key]} color={m.color} label={m.label} />
          <span className="num" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
            {fmtNum(values[m.key])}
            <span className="muted" style={{ fontWeight: 400 }}> / {fmtNum(goals[m.key])} g</span>
          </span>
        </div>
      ))}
    </div>
  );
}
