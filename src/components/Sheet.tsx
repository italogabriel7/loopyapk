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
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Altura do teclado virtual (visualViewport), para a folha subir junto. */
function useKeyboardInset(active: boolean) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      setInset(0);
    };
  }, [active]);
  return inset > 80 ? inset : 0;
}

/** Bottom sheet: fecha arrastando para baixo, com Esc, no X ou no botão voltar do Android. */
export function Sheet({ open, onClose, title, children, footer, headerAction, tall }: Props) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);
  const ref = useRef<HTMLElement>(null);
  const kb = useKeyboardInset(open);

  useBackClose(open, onClose);

  // foco: entra na folha ao abrir, fica preso nela (Tab) e volta ao elemento de origem ao fechar
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const el = ref.current;
      if (!el || el.contains(document.activeElement)) return;
      (el.querySelector<HTMLElement>('[autofocus]') ?? el).focus({ preventScroll: true });
    }, 60);
    return () => {
      clearTimeout(t);
      if (prev && document.contains(prev)) prev.focus({ preventScroll: true });
    };
  }, [open]);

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

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return;
    const f = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className={`${styles.overlay} ${visible ? styles.overlayIn : ''}`} style={kb ? { paddingBottom: kb } : undefined} onClick={onClose}>
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`${styles.sheet} ${tall ? styles.tall : ''}`}
        style={{
          transform: visible ? `translateY(${drag}px)` : 'translateY(100%)',
          transition: drag ? 'none' : undefined,
          maxHeight: kb ? `calc(100dvh - ${kb}px - var(--safe-top) - 16px)` : undefined
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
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
