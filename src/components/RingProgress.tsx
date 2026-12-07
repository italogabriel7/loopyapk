import type { ReactNode } from 'react';

interface Props {
  /** 0..n (1 = 100%) */
  progress: number;
  color: string;
  size: 'sm' | 'lg';
  /** Cor acima de 100% (padrão --danger; água usa --success). */
  overColor?: string;
  label?: ReactNode;
  ariaLabel?: string;
}

const DIM = { sm: { px: 44, stroke: 5 }, lg: { px: 120, stroke: 10 } };

export function RingProgress({ progress, color, size, overColor = 'var(--danger)', label, ariaLabel }: Props) {
  const { px, stroke } = DIM[size];
  const r = (px - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const over = progress > 1;
  return (
    <div
      role="img"
      aria-label={ariaLabel ?? `${Math.round(progress * 100)}%`}
      style={{ position: 'relative', width: px, height: px, flex: 'none' }}
    >
      <svg width={px} height={px} viewBox={`0 0 ${px} ${px}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={px / 2} cy={px / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          fill="none"
          stroke={over ? overColor : color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p)}
          style={{ transition: 'stroke-dashoffset 400ms ease' }}
        />
      </svg>
      {label && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>{label}</div>
      )}
    </div>
  );
}
