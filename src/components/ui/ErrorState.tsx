import type { ReactNode } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { Button } from './Button';
import s from './primitives.module.css';

/** Erro de rede/Supabase com "Tentar de novo". */
export function ErrorState({ onRetry, message, illustration }: { onRetry: () => void; message?: string; illustration?: ReactNode }) {
  return (
    <div className={`card ${s.empty}`} role="alert">
      {illustration ?? (
        <span className={s.emptyIcon} aria-hidden>
          <WifiOff size={28} />
        </span>
      )}
      <h2 className={s.emptyTitle}>Não deu para carregar</h2>
      <p className={s.emptyText}>{message ?? 'Confira sua conexão e tente de novo.'}</p>
      <Button variant="secondary" icon={RefreshCw} onClick={onRetry} className={s.emptyAction}>
        Tentar de novo
      </Button>
    </div>
  );
}
