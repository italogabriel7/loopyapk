import { fmtNum, fmtShort, parseDay } from '../domain/dates';

interface Props {
  points: { date: string; value: number }[];
  unit: string;
  height?: number;
  /** Segunda linha (ex.: média móvel), desenhada por cima; os pontos viram discretos. */
  trend?: { date: string; value: number }[];
  /** Texto do aria-label quando há tendência. */
  trendLabel?: string;
}

const W = 320;
const PAD = { l: 36, r: 12, t: 12, b: 24 };

/** Linha simples em SVG (traço --accent, pontos de 6 px, grade --divider). */
export function LineChart({ points, unit, height = 180, trend, trendLabel = 'média' }: Props) {
  const H = height;
  const pts = [...points].sort((a, b) => a.date.localeCompare(b.date));
  if (pts.length === 0) return null;

  const xs = pts.map((p) => parseDay(p.date).getTime());
  const tr = trend ? [...trend].sort((a, b) => a.date.localeCompare(b.date)) : [];
  const ys = [...pts.map((p) => p.value), ...tr.map((p) => p.value)];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (maxY - minY < 1) {
    minY -= 1;
    maxY += 1;
  }
  const padY = (maxY - minY) * 0.1;
  minY -= padY;
  maxY += padY;

  const sx = (x: number) => (maxX === minX ? (W - PAD.l - PAD.r) / 2 + PAD.l : PAD.l + ((x - minX) / (maxX - minX)) * (W - PAD.l - PAD.r));
  const sy = (y: number) => PAD.t + (1 - (y - minY) / (maxY - minY)) * (H - PAD.t - PAD.b);
  const grid = [0, 1, 2, 3].map((i) => minY + ((maxY - minY) * i) / 3);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)},${sy(p.value).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  const lastTrend = tr[tr.length - 1];
  const dTrend = tr.map((p, i) => `${i ? 'L' : 'M'}${sx(parseDay(p.date).getTime()).toFixed(1)},${sy(p.value).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={lastTrend ? `Gráfico: ${trendLabel} ${fmtNum(lastTrend.value, 1)} ${unit}, último valor ${fmtNum(last.value, 1)} ${unit}` : `Gráfico: último valor ${fmtNum(last.value, 1)} ${unit}`}>
      {grid.map((g, i) => (
        <g key={i}>
          <line x1={PAD.l} x2={W - PAD.r} y1={sy(g)} y2={sy(g)} stroke="var(--divider)" strokeWidth={1} />
          <text x={PAD.l - 6} y={sy(g) + 4} textAnchor="end" fontSize={10} fill="var(--text-2)">
            {fmtNum(g, 1)}
          </text>
        </g>
      ))}
      {tr.length ? (
        <>
          {pts.map((p, i) => (
            <circle key={p.date + i} cx={sx(xs[i])} cy={sy(p.value)} r={2.5} fill="var(--text-2)" opacity={0.7} />
          ))}
          <path d={dTrend} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {pts.map((p, i) => (
            <circle key={p.date + i} cx={sx(xs[i])} cy={sy(p.value)} r={3} fill="var(--accent)" />
          ))}
        </>
      )}
      <text x={PAD.l} y={H - 6} fontSize={10} fill="var(--text-2)">{fmtShort(new Date(minX))}</text>
      <text x={W - PAD.r} y={H - 6} fontSize={10} fill="var(--text-2)" textAnchor="end">{fmtShort(new Date(maxX))}</text>
    </svg>
  );
}
