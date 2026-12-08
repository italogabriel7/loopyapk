import { useCallback } from 'react';
import { useToast } from '../Toast';

/**
 * Toast no rodapé, acima da nav, que some em 5 s e tem o botão "Desfazer".
 * Usa o ToastProvider já montado em App.tsx.
 */
export function useUndoToast() {
  const toast = useToast();
  const show = useCallback(
    (message: string, onUndo: () => void | Promise<void>) => toast.show(message, { undo: onUndo, duration: 5000 }),
    [toast]
  );
  return { show };
}
