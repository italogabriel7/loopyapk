import type { ReactNode } from 'react';
import { Plus, type LucideIcon } from 'lucide-react';
import { Button } from './ui/Button';
import s from './ui/primitives.module.css';

interface Props {
  /** Ícone (quando não há ilustração do mascote). */
  icon?: LucideIcon;
  /** Ilustração no lugar do ícone (ex.: <Mascot />). */
  illustration?: ReactNode;
  title?: string;
  /** Texto de apoio. `text` é o nome antigo. */
  description?: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Sem fundo de card (quando já está dentro de um). */
  bare?: boolean;
}

/** Estado vazio: ilustração, título, texto e uma ação primária. */
export function EmptyState({ icon: Icon, illustration, title, description, text, actionLabel, onAction, bare }: Props) {
  const body = description ?? text;
  return (
    <div className={`${bare ? '' : 'card'} ${s.empty}`}>
      {illustration ?? (Icon && (
        <span className={s.emptyIcon} aria-hidden>
          <Icon size={28} />
        </span>
      ))}
      {title && <h2 className={s.emptyTitle}>{title}</h2>}
      {body && <p className={title ? s.emptyText : `${s.emptyText} body`}>{body}</p>}
      {actionLabel && onAction && (
        <Button variant="primary" icon={Plus} onClick={onAction} className={s.emptyAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
