interface Props {
  value: number;
  max: number;
  color: string;
  /** px; padrão --bar-h (6px) */
  height?: number;
  label?: string;
}

/** Barra horizontal com trilho --surface-3. */
export function ProgressBar({ value, max, color, height, label }: Props) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(max, 1)) * 100));
  const h = height ?? 6;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      style={{ height: height ? h : 'var(--bar-h)', borderRadius: h / 2, background: 'var(--surface-3)', overflow: 'hidden' }}
    >
      <span style={{ display: 'block', height: '100%', width: `${pct}%`, borderRadius: h / 2, background: color, transition: 'width var(--dur-slow) var(--ease-out)' }} />
    </div>
  );
}
