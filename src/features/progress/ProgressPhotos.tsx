import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, ImagePlus, Loader2 } from 'lucide-react';
import { SelectInput } from '../../components/FormField';
import { useToast } from '../../components/Toast';
import { usePhotoURL } from '../../components/usePhotoURL';
import { newId } from '../../repos/base';
import { fmtMonth, today } from '../../domain/dates';
import { progressPhotoRepo } from '../../repos/progressPhotoRepo';
import { compress, pickImage } from '../../services/media';
import { photoSync } from '../../sync';

const monthLabel = (m: string) => fmtMonth(new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1));

/**
 * Fotos de progresso (bucket privado progress-photos, sem URL pública) e comparação lado a lado por mês.
 */
export function ProgressPhotos() {
  const toast = useToast();
  const months = useLiveQuery(() => progressPhotoRepo.byMonth(), []);
  const keys = useMemo(() => [...(months?.keys() ?? [])], [months]);
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const left = a ?? keys[0] ?? '';
  const right = b ?? keys[keys.length - 1] ?? '';

  const add = async (source: 'camera' | 'gallery') => {
    try {
      const raw = await pickImage(source);
      setBusy(true);
      const id = newId();
      const ref = await photoSync.save(await compress(raw), 'progress_photos', id);
      await progressPhotoRepo.create({ id, takenOn: today(), photos: [ref] });
      toast.show('Foto de progresso salva');
    } catch (e) {
      if (e instanceof Error && e.message !== 'cancelado' && e.message !== 'Nenhuma foto escolhida') toast.show('Não foi possível usar essa foto');
    } finally {
      setBusy(false);
    }
  };

  const first = (m: string) => months?.get(m)?.[0]?.photos[0]?.path;
  const options = keys.map((k) => ({ value: k, label: monthLabel(k) }));

  return (
    <section className="card stack" aria-label="Fotos de progresso">
      <div className="row-between">
        <h2 className="title-md">Fotos de progresso</h2>
        <span className="label">Só você vê</span>
      </div>
      {keys.length >= 2 && (
        <>
          <div className="grid-2">
            <SelectInput aria-label="Mês da esquerda" value={left} onChange={setA} options={options} />
            <SelectInput aria-label="Mês da direita" value={right} onChange={setB} options={options} />
          </div>
          <div className="grid-2">
            <Photo path={first(left)} label={monthLabel(left)} />
            <Photo path={first(right)} label={monthLabel(right)} />
          </div>
        </>
      )}
      {keys.length === 1 && (
        <div className="grid-2">
          <Photo path={first(keys[0])} label={monthLabel(keys[0])} />
          <p className="label" style={{ alignSelf: 'center' }}>Tire outra no mês que vem para comparar lado a lado.</p>
        </div>
      )}
      <div className="row">
        <button className="btn-ghost" style={{ flex: 1 }} disabled={busy} onClick={() => void add('camera')}>
          {busy ? <Loader2 size={18} className="spin" aria-hidden /> : <Camera size={18} aria-hidden />} Câmera
        </button>
        <button className="btn-ghost" style={{ flex: 1 }} disabled={busy} onClick={() => void add('gallery')}>
          <ImagePlus size={18} aria-hidden /> Galeria
        </button>
      </div>
    </section>
  );
}

function Photo({ path, label }: { path?: string; label: string }) {
  const url = usePhotoURL(path);
  return (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ aspectRatio: '3 / 4', borderRadius: 12, overflow: 'hidden', background: 'var(--surface-2)' }}>
        {url && <img src={url} alt={`Foto de progresso, ${label}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      </div>
      <figcaption className="label" style={{ textAlign: 'center' }}>{label}</figcaption>
    </figure>
  );
}
