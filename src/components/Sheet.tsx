import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackClose } from './backStack';
import styles from './Sheet.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Barra fixa no rodapé (ex.: botão Salvar). */
  footer?: ReactNode;
  /** Ação no cabeçalho, ao lado do X. */
  headerAction?: ReactNode;
  /** Ocupa quase a tela toda. */
  tall?: boolean;
}

const ANIM_MS = 220;

/** Bottom sheet: fecha arrastando para baixo, com Esc, no X ou no botão voltar do Android. */
export function Sheet({ open, onClose, title, children, footer, headerAction, tall }: Props) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);

  useBackClose(open, onClose);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
      document.body.style.overflow = 'hidden';
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    document.body.style.overflow = '';
    const t = setTimeout(() => setMounted(false), ANIM_MS);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => () => void (document.body.style.overflow = ''), []);

  if (!mounted) return null;

  const onPointerDown = (e: React.PointerEvent) => {
    startY.current = e.clientY;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (startY.current !== null) setDrag(Math.max(0, e.clientY - startY.current));
  };
  const onPointerUp = () => {
    if (drag > 100) onClose();
    startY.current = null;
    setDrag(0);
  };

  return createPortal(
    <div className={`${styles.overlay} ${visible ? styles.overlayIn : ''}`} onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`${styles.sheet} ${tall ? styles.tall : ''}`}
        style={{ transform: visible ? `translateY(${drag}px)` : 'translateY(100%)', transition: drag ? 'none' : undefined }}
        onClick={(e) => e.stopPropagation()}
      >
        <header
          className={styles.header}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span className={styles.handle} aria-hidden />
          <div className={styles.titleRow}>
            <h2 className="title-md">{title}</h2>
            <div className={styles.actions} onPointerDown={(e) => e.stopPropagation()}>
              {headerAction}
              <button className="icon-btn" aria-label="Fechar" onClick={onClose}>
                <X size={22} />
              </button>
            </div>
          </div>
        </header>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </section>
    </div>,
    document.body
  );
}
