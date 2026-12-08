import { useState } from 'react';
import { Mascot } from './Mascot';
import styles from './Mascot.module.css';

/*
 * RECORTES PROVISÓRIOS do mascote (gerados por `npm run icons` a partir de design/brand/).
 * Só podem aparecer nas boas-vindas e no cabeçalho do Início, dentro de um contêiner com o
 * mesmo fundo do recorte. Quando chegarem as artes finais (public/mascot/README.md), troque
 * estes componentes por <Mascot />.
 */

/** Rosto do mascote num círculo (cabeçalho do Início). Depois das 22h: sonolento. */
export function MascotPortrait({ sleepy, size = 72, label, animate = true }: { sleepy?: boolean; size?: number; label?: string; animate?: boolean }) {
  const [failed, setFailed] = useState(false);
  const alt = label ?? (sleepy ? 'Loopy com sono' : 'Loopy feliz');
  if (failed) return <Mascot state={sleepy ? 'sonolento' : 'feliz'} size={size} label={alt} animate={animate} priority />;
  return (
    <span className={`mascot ${styles.portrait} ${animate ? styles.animated : ''}`} style={{ width: size, height: size }} role="img" aria-label={alt}>
      <img
        src={`/mascot/provisorio/rosto-${sleepy ? 'sonolento' : 'feliz'}.webp`}
        width={size}
        height={size}
        alt=""
        decoding="async"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

/** Mascote grande das boas-vindas (o ícone 3D sobre o squircle roxo). */
export function MascotHero({ size = 220, animate = true }: { size?: number; animate?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Mascot state="feliz" size={size} animate={animate} priority />;
  return (
    <span className={`mascot ${styles.hero} ${animate ? styles.animated : ''}`} style={{ width: size, height: size }} role="img" aria-label="Loopy, o mascote, fazendo joinha">
      <img src="/mascot/provisorio/hero.webp" width={size} height={size} alt="" decoding="async" onError={() => setFailed(true)} />
    </span>
  );
}
