import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './Toast.module.css';

interface ToastOptions {
  /** Mostra o botão "Desfazer". */
  undo?: () => void | Promise<void>;
  duration?: number;
  /** Ícone/ilustração à esquerda (ex.: mascote hidratando). */
  icon?: ReactNode;
}
interface ToastState extends ToastOptions {
  id: number;
  message: string;
}
interface ToastApi {
  show: (message: string, opts?: ToastOptions) => void;
}

const Ctx = createContext<ToastApi>({ show: () => undefined });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const seq = useRef(0);

  const show = useCallback((message: string, opts: ToastOptions = {}) => {
    setToast({ id: ++seq.current, message, ...opts });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.duration ?? 5000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <Ctx.Provider value={{ show }}>
      {children}
      {toast && (
        <div key={toast.id} className={styles.toast} role="status" aria-live="polite">
          {toast.icon && <span className={styles.icon} aria-hidden>{toast.icon}</span>}
          <span className="body">{toast.message}</span>
          {toast.undo && (
            <button
              className={styles.undo}
              onClick={() => {
                void toast.undo?.();
                setToast(null);
              }}
            >
              Desfazer
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

/** useToast().show(msg, { undo }) */
export const useToast = () => useContext(Ctx);
