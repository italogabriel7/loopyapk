import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { resizeForAI } from '../../lib/image';

/**
 * Botão que abre a câmera (ou a galeria) e entrega a foto já reduzida (≤1024 px, JPEG 0.8).
 * Usa <input type=file capture>: funciona em iOS/Android sem pedir permissão de câmera ao app.
 */
export function PhotoCapture({
  onPhoto, children, className, style, ariaLabel
}: {
  onPhoto: (p: { base64: string; dataUrl: string }) => void;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  return (
    <>
      <button type="button" className={className} style={style} aria-label={ariaLabel} disabled={busy} onClick={() => input.current?.click()}>
        {busy && <Loader2 size={18} className="spin" aria-hidden />}
        {/* botão só com ícone: o spinner ocupa o lugar do ícone */}
        {!(busy && ariaLabel) && children}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setBusy(true);
          try {
            onPhoto(await resizeForAI(file));
          } catch {
            toast.show('Não consegui abrir esta foto.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
