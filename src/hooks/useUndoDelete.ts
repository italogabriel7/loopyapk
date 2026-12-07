import { useCallback } from 'react';
import { useToast } from '../components/Toast';

interface Removable {
  remove(id: string): Promise<void>;
  restore(id: string): Promise<void>;
}

/** Exclui (soft delete) e mostra o Toast com "Desfazer" por 5 s. */
export function useUndoDelete() {
  const toast = useToast();
  return useCallback(
    async (repo: Removable, id: string, message: string, hooks?: { onRemove?: () => unknown; onRestore?: () => unknown }) => {
      await repo.remove(id);
      await hooks?.onRemove?.();
      toast.show(message, {
        undo: async () => {
          await repo.restore(id);
          await hooks?.onRestore?.();
        }
      });
    },
    [toast]
  );
}
