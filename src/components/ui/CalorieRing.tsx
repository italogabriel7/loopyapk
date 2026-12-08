import { fmtNum } from '../../domain/dates';

interface Props {
  consumed: number;
  goal: number;
  /** kcal gastas em treino (somam à meta do dia) */
  burned: number;
}

const SIZE = 124;
const R = 52;
const STROKE = 12;
const C = 2 * Math.PI * R;

/** Anel de calorias: centro mostra as kcal restantes (meta − consumido + treino). */
export function CalorieRing({ consumed, goal, burned }: Props) {
  const budget = goal + burned;
  const remaining = budget - consumed;
  const over = remaining < 0;
  const p = budget > 0 ? Math.max(0, Math.min(1, consumed / budget)) : 0;
  return (
    <div
      role="img"
      aria-label={over ? `${fmtNum(-remaining)} kcal acima da meta` : `${fmtNum(remaining)} kcal restantes`}
      style={{ position: 'relative', width: SIZE, height: SIZE, flex: 'none' }}
    >
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--surface-2)" strokeWidth={STROKE} />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          fill="none"
          stroke={over ? 'var(--danger)' : 'var(--accent)'}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - p)}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          style={{ transition: 'stroke-dashoffset .4s ease' }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span className="num" style={{ fontSize: Math.abs(remaining) >= 10000 ? 22 : 26, fontWeight: 800, lineHeight: 1.1 }}>
          {fmtNum(Math.abs(remaining))}
        </span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{over ? 'acima' : 'restantes'}</span>
      </div>
    </div>
  );
}
