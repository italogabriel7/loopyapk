import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from './backStack';
import styles from './ConfirmDialog.module.css';

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}
type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const Ctx = createContext<ConfirmFn>(async () => false);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<(v: boolean) => void>(() => undefined);

  const confirm = useCallback<ConfirmFn>(
    (o) =>
      new Promise<boolean>((resolve) => {
        resolver.current = resolve;
        setOpts(o);
      }),
    []
  );

  const finish = (v: boolean) => {
    resolver.current(v);
    setOpts(null);
  };

  return (
    <Ctx.Provider value={confirm}>
      {children}
      {opts && <Dialog opts={opts} onFinish={finish} />}
    </Ctx.Provider>
  );
}

function Dialog({ opts, onFinish }: { opts: ConfirmOptions; onFinish: (v: boolean) => void }) {
  useBackClose(true, () => onFinish(false));
  return createPortal(
    <div className={styles.overlay} onClick={() => onFinish(false)}>
      <div role="alertdialog" aria-modal="true" aria-label={opts.title} className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <h2 className="title-md">{opts.title}</h2>
        {opts.message && <p className="body" style={{ color: 'var(--text-2)' }}>{opts.message}</p>}
        <div className={styles.buttons}>
          <button className="btn-ghost" onClick={() => onFinish(false)}>
            {opts.cancelLabel ?? 'Cancelar'}
          </button>
          <button className={`btn-ghost ${opts.danger ? styles.danger : styles.primary}`} onClick={() => onFinish(true)} autoFocus>
            {opts.confirmLabel ?? 'Confirmar'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** const confirm = useConfirm(); if (await confirm({ title })) … */
export const useConfirm = () => useContext(Ctx);
