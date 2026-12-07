interface Props {
  values: number[];
  labels: string[];
  highlightIndex: number;
  color?: string;
  /** Valor máximo da escala (padrão: maior valor). */
  max?: number;
  onSelect?: (i: number) => void;
}

const BAR_W = 14;
const MAX_H = 56;
const GAP = 6;

/** Barras da semana (7 dias). O dia destacado usa a cor de destaque. */
export function WeekBarChart({ values, labels, highlightIndex, color = 'var(--accent)', max, onSelect }: Props) {
  const top = Math.max(max ?? 0, ...values, 1);
  const slot = BAR_W + GAP * 2 + 10;
  const width = slot * values.length;
  return (
    <svg
      viewBox={`0 0 ${width} ${MAX_H + 22}`}
      width="100%"
      height={MAX_H + 22}
      role="img"
      aria-label={labels.map((l, i) => `${l}: ${Math.round(values[i])}`).join(', ')}
    >
      {values.map((v, i) => {
        const h = Math.max(v > 0 ? 4 : 2, (v / top) * MAX_H);
        const x = i * slot + (slot - BAR_W) / 2;
        return (
          <g key={i} onClick={onSelect ? () => onSelect(i) : undefined} style={{ cursor: onSelect ? 'pointer' : undefined }}>
            <rect x={i * slot} y={0} width={slot} height={MAX_H + 22} fill="transparent" />
            <rect x={x} y={MAX_H - h} width={BAR_W} height={h} rx={4} fill={i === highlightIndex ? color : 'var(--surface-2)'} />
            <text
              x={x + BAR_W / 2}
              y={MAX_H + 16}
              textAnchor="middle"
              fontSize={12}
              fill={i === highlightIndex ? 'var(--text)' : 'var(--text-2)'}
            >
              {labels[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
