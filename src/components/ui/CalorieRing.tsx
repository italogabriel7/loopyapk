import { fmtNum } from '../../domain/dates';
import { ProgressRing } from './ProgressRing';

interface Props {
  consumed: number;
  goal: number;
  /** kcal gastas em treino (somam à meta do dia) */
  burned: number;
  size?: number;
  /** Rótulo pequeno acima do número (ex.: "Calorias"). */
  caption?: string;
}

/** Anel de calorias: centro mostra as kcal restantes (meta − consumido + treino). */
export function CalorieRing({ consumed, goal, burned, size = 140, caption }: Props) {
  const budget = goal + burned;
  const remaining = budget - consumed;
  const over = remaining < 0;
  const big = Math.abs(remaining) >= 10000;
  return (
    <ProgressRing
      value={consumed}
      max={budget}
      size={size}
      stroke={Math.round(size * 0.085)}
      color={over ? 'var(--danger)' : 'var(--primary)'}
      label={over ? `${fmtNum(-remaining)} kcal acima da meta` : `${fmtNum(remaining)} kcal restantes`}
    >
      {caption && <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{caption}</span>}
      <span className="num" style={{ fontSize: big ? 22 : size >= 130 ? 28 : 24, fontWeight: 800, lineHeight: 1.1, letterSpacing: -0.5 }}>
        {fmtNum(Math.abs(remaining))}
      </span>
      <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{over ? 'kcal acima' : 'restantes'}</span>
    </ProgressRing>
  );
}
