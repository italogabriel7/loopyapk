import { useId } from 'react';

const SIZES = {
  sm: { w: 28, h: 14, font: 18, gap: 6 },
  md: { w: 40, h: 20, font: 22, gap: 8 },
  lg: { w: 96, h: 48, font: 44, gap: 12 }
} as const;

/** Símbolo de infinito em degradê #8B5CF6 → #A78BFA. */
export function InfinityMark({ width, height, strokeWidth = 5.5 }: { width: number; height: number; strokeWidth?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="7 19 50 26" width={width} height={height} aria-hidden focusable="false" style={{ flex: 'none', overflow: 'visible' }}>
      <defs>
        <linearGradient id={`inf${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <path
        d="M32 32C28.5 26.5 25 23 20 23a9 9 0 0 0 0 18c5 0 8.5-3.5 12-9s7-9 12-9a9 9 0 0 1 0 18c-5 0-8.5-3.5-12-9Z"
        fill="none"
        stroke={`url(#inf${id})`}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Logo: símbolo de infinito + wordmark "Loopy" (Inter 800). */
export function LoopyLogo({ size = 'md', withWordmark = true }: { size?: keyof typeof SIZES; withWordmark?: boolean }) {
  const s = SIZES[size];
  return (
    <span role="img" aria-label="Loopy" style={{ display: 'inline-flex', alignItems: 'center', gap: s.gap, flex: 'none' }}>
      <InfinityMark width={s.w} height={s.h} />
      {withWordmark && (
        <span aria-hidden style={{ fontSize: s.font, fontWeight: 800, letterSpacing: '-0.5px', lineHeight: 1, color: 'var(--text)' }}>
          Loopy
        </span>
      )}
    </span>
  );
}
