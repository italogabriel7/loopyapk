import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { PhotoRef } from '../db/types';
import { useBackClose } from './backStack';
import { usePhotoURL } from './usePhotoURL';
import styles from './PhotoViewer.module.css';

interface Props {
  photos: PhotoRef[];
  startIndex: number;
  open: boolean;
  onClose: () => void;
}

/** Tela cheia: deslizar entre fotos, pinça para zoom, toque duplo para 2x. */
export function PhotoViewer({ photos, startIndex, open, onClose }: Props) {
  useBackClose(open, onClose);
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(startIndex);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!open || !track.current) return;
    setIndex(startIndex);
    track.current.scrollTo({ left: startIndex * track.current.clientWidth });
  }, [open, startIndex]);

  if (!open) return null;
  return createPortal(
    <div className={styles.viewer} role="dialog" aria-modal="true" aria-label="Foto">
      <div
        ref={track}
        className={styles.track}
        style={{ overflowX: zoomed ? 'hidden' : 'auto' }}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {photos.map((p) => (
          <div key={p.path} className={styles.slide}>
            <ZoomImage path={p.path} onZoomChange={setZoomed} />
          </div>
        ))}
      </div>
      <button className={`icon-btn ${styles.close}`} onClick={onClose} aria-label="Fechar">
        <X size={26} />
      </button>
      {photos.length > 1 && (
        <span className={styles.counter}>
          {index + 1}/{photos.length}
        </span>
      )}
    </div>,
    document.body
  );
}

function ZoomImage({ path, onZoomChange }: { path: string; onZoomChange: (z: boolean) => void }) {
  const url = usePhotoURL(path);
  const [t, setT] = useState({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; scale: number; x: number; y: number; px: number; py: number } | null>(null);
  const lastTap = useRef(0);

  const set = (n: { scale: number; x: number; y: number }) => {
    const scale = Math.min(5, Math.max(1, n.scale));
    const next = scale === 1 ? { scale: 1, x: 0, y: 0 } : { ...n, scale };
    setT(next);
    onZoomChange(scale > 1);
  };

  const dist = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  return (
    <div
      className={styles.zoom}
      style={{ touchAction: t.scale > 1 ? 'none' : 'pan-x' }}
      onPointerDown={(e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.current.size === 2) gesture.current = { dist: dist(), scale: t.scale, x: t.x, y: t.y, px: 0, py: 0 };
        else if (pointers.current.size === 1) {
          gesture.current = { dist: 0, scale: t.scale, x: t.x, y: t.y, px: e.clientX, py: e.clientY };
          const now = Date.now();
          if (now - lastTap.current < 300) set(t.scale > 1 ? { scale: 1, x: 0, y: 0 } : { scale: 2, x: 0, y: 0 });
          lastTap.current = now;
        }
      }}
      onPointerMove={(e) => {
        if (!pointers.current.has(e.pointerId) || !gesture.current) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const g = gesture.current;
        if (pointers.current.size === 2 && g.dist) set({ scale: (g.scale * dist()) / g.dist, x: g.x, y: g.y });
        else if (pointers.current.size === 1 && t.scale > 1) set({ scale: t.scale, x: g.x + e.clientX - g.px, y: g.y + e.clientY - g.py });
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        gesture.current = null;
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId);
        gesture.current = null;
      }}
    >
      {url && (
        <img
          src={url}
          alt=""
          draggable={false}
          style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.scale})` }}
        />
      )}
    </div>
  );
}
