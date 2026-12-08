import { fmtNum } from '../../domain/dates';
import { MacroBars, type MacroValues } from './MacroBars';

const MACROS = [
  { key: 'protein', label: 'Proteína', color: 'var(--protein)' },
  { key: 'carbs', label: 'Carbo', color: 'var(--carbs)' },
  { key: 'fat', label: 'Gordura', color: 'var(--fat)' }
] as const;

interface Props extends MacroValues {
  goals: MacroValues;
  layout?: 'list' | 'bars';
}

/** Macros do dia. `list`: bolinha + nome + "0 / 236 g" (lado do anel). `bars`: 3 colunas com barra. */
export function MacroList({ goals, layout = 'list', ...values }: Props) {
  if (layout === 'bars') return <MacroBars variant="bars" goals={goals} {...values} />;
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minWidth: 0 }}>
      {MACROS.map((m) => (
        <li key={m.key} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }} aria-label={`${m.label}: ${fmtNum(values[m.key])} de ${fmtNum(goals[m.key])} g`}>
          <span aria-hidden style={{ flex: 'none', width: 8, height: 8, marginTop: 5, borderRadius: '50%', background: m.color }} />
          <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }} aria-hidden>
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{m.label}</span>
            <span className="num" style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>
              {fmtNum(values[m.key])}
              <span style={{ color: 'var(--text-2)', fontWeight: 400 }}> / {fmtNum(goals[m.key])} g</span>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
