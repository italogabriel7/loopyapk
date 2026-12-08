import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Flashlight, Keyboard, X } from 'lucide-react';
import { useBackClose } from '../../components/backStack';
import { scan, type ScanSession } from '../../services/barcode';
import styles from './BarcodeScanner.module.css';

/** Câmera em tela cheia lendo EAN/UPC. Também permite digitar o código. */
export function BarcodeScanner({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (code: string) => void }) {
  useBackClose(open, onClose);
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<ScanSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [manual, setManual] = useState('');
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    if (!open || !video.current) return;
    let cancelled = false;
    setError(null);
    scan(video.current)
      .then((s) => {
        if (cancelled) return s.stop();
        session.current = s;
        setHasTorch(!!s.torch);
        return s.result.then((code) => {
          s.stop();
          navigator.vibrate?.(80);
          if (!cancelled) onCodeRef.current(code);
        });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const m = e instanceof Error ? e.name : '';
        setError(
          m === 'NotAllowedError'
            ? 'Sem permissão para usar a câmera. Libere nas configurações do navegador ou digite o código.'
            : m === 'cancelado'
              ? null
              : 'Não foi possível abrir a câmera. Digite o código abaixo.'
        );
      });
    return () => {
      cancelled = true;
      session.current?.stop();
      session.current = null;
      setTorchOn(false);
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className={styles.wrap} role="dialog" aria-modal="true" aria-label="Escanear código de barras">
      <video ref={video} className={styles.video} playsInline muted />
      <div className={styles.frame} aria-hidden />
      <header className={styles.top}>
        <button className="icon-btn" aria-label="Fechar" onClick={onClose}>
          <X size={26} />
        </button>
        <span className="body-lg">Aponte para o código de barras</span>
        {hasTorch ? (
          <button
            className="icon-btn"
            aria-label={torchOn ? 'Desligar lanterna' : 'Ligar lanterna'}
            aria-pressed={torchOn}
            onClick={async () => {
              await session.current?.torch?.(!torchOn);
              setTorchOn(!torchOn);
            }}
            style={{ color: torchOn ? 'var(--accent)' : undefined }}
          >
            <Flashlight size={24} />
          </button>
        ) : (
          <span style={{ width: 44 }} />
        )}
      </header>
      <form
        className={styles.bottom}
        onSubmit={(e) => {
          e.preventDefault();
          if (manual.trim()) onCode(manual.trim());
        }}
      >
        {error && <p className="body" style={{ color: 'var(--danger)' }}>{error}</p>}
        <div className="row">
          <Keyboard size={20} aria-hidden />
          <input className="input" inputMode="numeric" placeholder="Ou digite o código" value={manual} onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))} />
          <button className="btn-ghost" disabled={!manual} style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}>
            OK
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
