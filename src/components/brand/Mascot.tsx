import { useState } from 'react';
import { InfinityMark } from './LoopyLogo';
import { AVAILABLE_MASCOTS, MASCOT_LABEL, type MascotState } from './mascotAssets';
import styles from './Mascot.module.css';

export type { MascotState };

export interface MascotProps {
  state: MascotState;
  /** px (largura = altura). */
  size?: number;
  /** true: imagem decorativa (alt=""). */
  decorative?: boolean;
  /** Texto alternativo; padrão: "Loopy feliz", "Loopy comemorando"… */
  label?: string;
  /** false: sem a flutuação (configuração "animações" desligada). */
  animate?: boolean;
  /** Carrega já (acima da dobra); o padrão é lazy. */
  priority?: boolean;
}

const has = (s: MascotState) => AVAILABLE_MASCOTS.includes(s);

/**
 * Mascote do Loopy. Usa /mascot/{estado}.webp; sem esse arquivo, cai para "feliz";
 * sem nenhum, mostra o símbolo de infinito num círculo roxo. Nunca quebra a tela.
 */
export function Mascot({ state, size = 120, decorative, label, animate = true, priority }: MascotProps) {
  const initial: MascotState | null = has(state) ? state : has('feliz') ? 'feliz' : null;
  const [src, setSrc] = useState<MascotState | null>(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setSrc(initial);
  }
  const alt = decorative ? '' : (label ?? MASCOT_LABEL[state]);
  const a11y = decorative ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': alt };
  const cls = `mascot ${styles.wrap} ${animate ? styles.animated : ''}`;

  if (!src) {
    return (
      <span className={`${cls} ${styles.fallback}`} style={{ width: size, height: size }} data-state={state} {...a11y}>
        <InfinityMark width={size * 0.56} height={size * 0.28} strokeWidth={6} />
      </span>
    );
  }
  return (
    <span className={cls} style={{ width: size, height: size }} data-state={state} {...a11y}>
      <img
        src={`/mascot/${src}.webp`}
        srcSet={`/mascot/${src}.webp 1x, /mascot/${src}@2x.webp 2x`}
        width={size}
        height={size}
        alt=""
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className={styles.img}
        onError={() => setSrc(src !== 'feliz' && has('feliz') ? 'feliz' : null)}
      />
    </span>
  );
}
