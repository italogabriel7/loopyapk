import type { MascotMood } from '../../lib/mascot/rules';
import styles from './Mascot.module.css';

export type { MascotMood };
export type MascotStage = 0 | 1 | 2 | 3;

export interface MascotProps {
  /** Mesmos nomes dos inputs da state machine do Rive (troca futura por @rive-app/react-canvas). */
  state: MascotMood;
  size?: number;
  /** Evolução pela sequência: 0 · 1 (≥7 dias) · 2 (≥30) · 3 (≥100) */
  stage?: MascotStage;
  /** false: desenha parado (configuração "animações" desligada). */
  animate?: boolean;
  /** Texto para leitores de tela; vazio = decorativo. */
  label?: string;
}

const MOOD_LABEL: Record<MascotMood, string> = {
  happy: 'feliz',
  sleepy: 'com sono',
  celebrate: 'comemorando',
  sad: 'chateado',
  idle: 'tranquilo'
};

/**
 * Loopy: bolinha limão com antena em laço. SVG + CSS (sem libs).
 * As animações respeitam prefers-reduced-motion (ver Mascot.module.css).
 */
export function Mascot({ state, size = 64, stage = 0, animate = true, label }: MascotProps) {
  const a11y = label === '' ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': label ?? `Loopy ${MOOD_LABEL[state]}` };
  const eyes =
    state === 'sleepy' ? (
      <g stroke="var(--accent-ink)" strokeWidth={3} strokeLinecap="round" fill="none">
        <path d="M34 62 q5 4 10 0" />
        <path d="M56 62 q5 4 10 0" />
      </g>
    ) : state === 'celebrate' || state === 'happy' ? (
      <g stroke="var(--accent-ink)" strokeWidth={3.2} strokeLinecap="round" fill="none">
        <path d="M34 63 q5 -6 10 0" />
        <path d="M56 63 q5 -6 10 0" />
      </g>
    ) : (
      <g fill="var(--accent-ink)">
        <ellipse cx={39} cy={61} rx={3.6} ry={state === 'sad' ? 3.2 : 4.4} />
        <ellipse cx={61} cy={61} rx={3.6} ry={state === 'sad' ? 3.2 : 4.4} />
      </g>
    );
  const mouth =
    state === 'sad' ? (
      <path d="M43 77 q7 -6 14 0" stroke="var(--accent-ink)" strokeWidth={3} strokeLinecap="round" fill="none" />
    ) : state === 'celebrate' ? (
      <path d="M41 72 q9 12 18 0 z" fill="var(--accent-ink)" />
    ) : state === 'sleepy' ? (
      <ellipse cx={50} cy={76} rx={3} ry={2.4} fill="var(--accent-ink)" />
    ) : (
      <path d="M42 72 q8 8 16 0" stroke="var(--accent-ink)" strokeWidth={3} strokeLinecap="round" fill="none" />
    );
  const loop = stage >= 1 ? 'M50 34 C50 20 36 8 30 16 C24 24 40 30 50 22 C60 14 74 6 72 18 C70 28 56 26 50 34' : 'M50 34 C50 24 40 16 36 22 C32 28 44 30 50 24 C56 18 66 14 64 22 C62 28 54 28 50 34';

  return (
    <span className={`mascot ${styles.wrap} ${animate ? `${styles.animated} ${styles[state]}` : ''}`} style={{ width: size, height: size }} {...a11y}>
      <svg viewBox="0 0 100 100" width={size} height={size} className={styles.body}>
        {/* antena em laço */}
        <path d={loop} fill="none" stroke="var(--accent)" strokeWidth={4} strokeLinecap="round" />
        {stage >= 2 && <circle cx={stage >= 1 ? 72 : 64} cy={14} r={4} fill="#fff" className={styles.spark} />}
        {stage >= 3 && (
          <g fill="var(--success)">
            <ellipse cx={34} cy={40} rx={7} ry={3.5} transform="rotate(-30 34 40)" />
            <ellipse cx={66} cy={40} rx={7} ry={3.5} transform="rotate(30 66 40)" />
            <ellipse cx={50} cy={35} rx={6} ry={3.2} />
          </g>
        )}
        {/* corpo */}
        <circle cx={50} cy={66} r={30} fill="var(--accent)" />
        <ellipse cx={40} cy={52} rx={8} ry={5} fill="#fff" opacity={0.35} />
        {eyes}
        {mouth}
        {(state === 'happy' || state === 'celebrate') && (
          <g fill="var(--fat)" opacity={0.5}>
            <circle cx={31} cy={71} r={4} />
            <circle cx={69} cy={71} r={4} />
          </g>
        )}
        {state === 'sleepy' && (
          <text x={74} y={44} fontSize={14} fontWeight={800} fill="var(--text-muted)">z</text>
        )}
        {state === 'sad' && <path d="M70 52 q3 6 0 9 q-3 -3 0 -9" fill="var(--water)" />}
      </svg>
    </span>
  );
}
