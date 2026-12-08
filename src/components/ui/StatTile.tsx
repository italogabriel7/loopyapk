import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ProgressBar } from './ProgressBar';
import s from './primitives.module.css';

interface Props {
  icon: LucideIcon;
  label: string;
  /** Ex.: "0 / 4,55 L" */
  value: ReactNode;
  color: string;
  /** Fundo do ícone (ex.: var(--water-soft)). */
  softColor?: string;
  /** Progresso opcional (barra fina). */
  progress?: { value: number; max: number };
  onClick?: () => void;
  ariaLabel?: string;
}

/** Tile clicável dos atalhos do Início (Água / Comida / Treino). */
export function StatTile({ icon: Icon, label, value, color, softColor, progress, onClick, ariaLabel }: Props) {
  return (
    <button type="button" className={s.tile} onClick={onClick} aria-label={ariaLabel}>
      <span className={s.tileIcon} style={{ color, background: softColor ?? 'var(--surface-2)' }} aria-hidden>
        <Icon size={18} strokeWidth={2.2} />
      </span>
      <span className={s.tileLabel}>{label}</span>
      <span className={s.tileValue}>{value}</span>
      {progress && (
        <span className={s.tileBar} aria-hidden>
          <ProgressBar value={progress.value} max={progress.max} color={progress.value >= progress.max && progress.max > 0 ? 'var(--success)' : color} height={4} />
        </span>
      )}
    </button>
  );
}
