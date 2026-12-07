import { useState } from 'react';
import { Camera, ImagePlus, Loader2, X } from 'lucide-react';
import type { PhotoRef } from '../db/types';
import { compress, pickImage } from '../services/media';
import { photoSync } from '../sync';
import { PhotoViewer } from './PhotoViewer';
import { useToast } from './Toast';
import { usePhotoURL } from './usePhotoURL';
import styles from './PhotoPicker.module.css';

interface Props {
  value: PhotoRef[];
  onChange: (v: PhotoRef[]) => void;
  /** Tabela e id do registro, para montar o caminho no Storage. */
  table: string;
  recordId: string;
  max?: number;
}

export function PhotoPicker({ value, onChange, table, recordId, max = 6 }: Props) {
  const [busy, setBusy] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const toast = useToast();

  const add = async (source: 'camera' | 'gallery') => {
    try {
      const raw = await pickImage(source);
      setBusy(true);
      const blob = await compress(raw);
      const ref = await photoSync.save(blob, table, recordId);
      onChange([...value, ref]);
    } catch (e) {
      if (e instanceof Error && e.message !== 'cancelado' && e.message !== 'Nenhuma foto escolhida') {
        toast.show('Não foi possível usar essa foto');
      }
    } finally {
      setBusy(false);
    }
  };

  const full = value.length >= max;

  return (
    <div className={styles.wrap}>
      {value.length > 0 && (
        <div className={styles.thumbs}>
          {value.map((p, i) => (
            <Thumb key={p.path} path={p.path} onOpen={() => setViewer(i)} onRemove={() => onChange(value.filter((x) => x.path !== p.path))} />
          ))}
        </div>
      )}
      {!full && (
        <div className={styles.buttons}>
          <button type="button" className="btn-ghost" onClick={() => add('camera')} disabled={busy}>
            {busy ? <Loader2 size={18} className={styles.spin} /> : <Camera size={18} />} Câmera
          </button>
          <button type="button" className="btn-ghost" onClick={() => add('gallery')} disabled={busy}>
            <ImagePlus size={18} /> Galeria
          </button>
        </div>
      )}
      <PhotoViewer photos={value} startIndex={viewer ?? 0} open={viewer !== null} onClose={() => setViewer(null)} />
    </div>
  );
}

function Thumb({ path, onOpen, onRemove }: { path: string; onOpen: () => void; onRemove: () => void }) {
  const url = usePhotoURL(path);
  return (
    <div className={styles.thumb}>
      <button type="button" className={styles.img} onClick={onOpen} aria-label="Ver foto">
        {url && <img src={url} alt="" />}
      </button>
      <button type="button" className={styles.remove} onClick={onRemove} aria-label="Remover foto">
        <X size={14} />
      </button>
    </div>
  );
}

/** Miniaturas só para exibir (em listas). */
export function PhotoStrip({ photos, size = 56 }: { photos: PhotoRef[]; size?: number }) {
  const [viewer, setViewer] = useState<number | null>(null);
  if (!photos.length) return null;
  return (
    <>
      <div className={styles.thumbs} onClick={(e) => e.stopPropagation()}>
        {photos.map((p, i) => (
          <MiniThumb key={p.path} path={p.path} size={size} onOpen={() => setViewer(i)} />
        ))}
      </div>
      <PhotoViewer photos={photos} startIndex={viewer ?? 0} open={viewer !== null} onClose={() => setViewer(null)} />
    </>
  );
}

function MiniThumb({ path, size, onOpen }: { path: string; size: number; onOpen: () => void }) {
  const url = usePhotoURL(path);
  return (
    <button type="button" className={styles.img} style={{ width: size, height: size }} onClick={onOpen} aria-label="Ver foto">
      {url && <img src={url} alt="" />}
    </button>
  );
}
