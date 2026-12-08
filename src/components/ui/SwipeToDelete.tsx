import { useRef, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import styles from './SwipeToDelete.module.css';

const REVEAL = 88; // largura do botão "Excluir"
const DELETE_AT = 120; // arrastar além disso exclui direto

interface Props {
  children: ReactNode;
  onDelete: () => void;
  /** Nome do item, para o aria-label do botão. */
  label: string;
}

/**
 * Linha que exclui ao deslizar para a esquerda. O botão "Excluir" atrás dela também
 * aparece ao receber foco (teclado / leitor de tela), então o gesto nunca é o único caminho.
 */
export function SwipeToDelete({ children, onDelete, label }: Props) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number } | null>(null);
  const suppressClick = useRef(false);

  const end = () => {
    if (!dragging) {
      start.current = null;
      return;
    }
    setDragging(false);
    start.current = null;
    suppressClick.current = true;
    if (dx <= -DELETE_AT) {
      setDx(0);
      onDelete();
    } else setDx(dx < -REVEAL / 2 ? -REVEAL : 0);
  };

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={styles.delete}
        aria-label={`Excluir ${label}`}
        tabIndex={0}
        onFocus={() => setDx(-REVEAL)}
        onBlur={() => setDx(0)}
        onClick={() => {
          setDx(0);
          onDelete();
        }}
      >
        <Trash2 size={18} aria-hidden />
        <span>Excluir</span>
      </button>
      <div
        className={styles.content}
        style={{ transform: `translateX(${dx}px)`, transition: dragging ? 'none' : 'transform .2s ease' }}
        onPointerDown={(e) => {
          start.current = { x: e.clientX, y: e.clientY, base: dx };
          suppressClick.current = false;
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const mx = e.clientX - s.x;
          if (!dragging) {
            if (Math.abs(mx) < 8 || Math.abs(mx) < Math.abs(e.clientY - s.y)) return;
            setDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setDx(Math.min(0, s.base + mx));
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onClickCapture={(e) => {
          if (suppressClick.current || dx !== 0) {
            suppressClick.current = false;
            e.stopPropagation();
            e.preventDefault();
            setDx(0);
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
