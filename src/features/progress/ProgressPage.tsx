import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ChevronRight, LineChart as LineIcon } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { LineChart } from '../../components/LineChart';
import { PhotoViewer } from '../../components/PhotoViewer';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { usePhotoURL } from '../../components/usePhotoURL';
import type { Measurement, PhotoRef } from '../../db/types';
import { fmtNum, fmtShort, parseDay, shiftDay, today } from '../../domain/dates';
import { movingAverage } from '../../domain/weight';
import { MEASURE_FIELDS, progressRepo } from '../../repos/progressRepo';
import { BodyInsights } from './BodyInsights';
import { ProgressPhotos } from './ProgressPhotos';
import { MeasurementSheet } from './MeasurementSheet';

type Range = '30' | '90' | '365';

export default function ProgressPage() {
  const navigate = useNavigate();
  const list = useLiveQuery(() => progressRepo.list(), []);
  const [range, setRange] = useState<Range>('90');
  const [sheet, setSheet] = useState<{ m?: Measurement } | null>(null);
  const [viewer, setViewer] = useState<number | null>(null);

  const since = shiftDay(today(), -Number(range));
  const allWeights = (list ?? []).filter((m) => m.weightKg != null).map((m) => ({ date: m.date, value: m.weightKg! }));
  // média móvel calculada com o histórico todo (o começo do período já tem a janela cheia)
  const avg7 = movingAverage(allWeights).filter((p) => p.date >= since);
  const weights = allWeights.filter((p) => p.date >= since);
  const lastAvg = avg7[avg7.length - 1];
  const photos: PhotoRef[] = [...(list ?? [])].reverse().flatMap((m) => m.photos);

  return (
    <div className="screen stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="display">Progresso</h1>
      </header>

      {list?.length === 0 ? (
        <EmptyState icon={LineIcon} text="Nenhuma medição ainda. Registre seu peso e medidas para ver a evolução." actionLabel="Nova medição" onAction={() => setSheet({})} />
      ) : (
        <>
          <section className="card stack">
            <div className="row-between">
              <h2 className="title-md">Peso</h2>
              {lastAvg && (
                <span style={{ textAlign: 'right' }}>
                  <span className="title-md num" style={{ display: 'block' }}>{fmtNum(lastAvg.value, 1)} kg</span>
                  <span className="label">média de 7 dias</span>
                </span>
              )}
            </div>
            {weights.length > 0 && (
              <span className="label">Última pesagem: {fmtNum(weights[weights.length - 1].value, 1)} kg em {fmtShort(parseDay(weights[weights.length - 1].date))}. O peso do dia oscila; acompanhe a média.</span>
            )}
            <SegmentedControl options={[{ value: '30', label: '30 dias' }, { value: '90', label: '90 dias' }, { value: '365', label: '1 ano' }]} value={range} onChange={setRange} />
            {weights.length > 0 ? <LineChart points={weights} trend={avg7} trendLabel="média de 7 dias" unit="kg" /> : <p className="body muted">Sem pesagens neste período.</p>}
          </section>

          <div className="grid-2">
            {MEASURE_FIELDS.map((f) => {
              const vals = (list ?? []).map((m) => m[f.key]).filter((v): v is number => typeof v === 'number');
              if (!vals.length) return null;
              const delta = vals[vals.length - 1] - vals[0];
              return (
                <section key={f.key} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span className="label">{f.label}</span>
                  <span className="title-md num">
                    {fmtNum(vals[vals.length - 1], 1)} {f.unit}
                  </span>
                  <span className="label num" style={{ color: delta < 0 ? 'var(--success)' : delta > 0 ? 'var(--calories)' : undefined }}>
                    {delta > 0 ? '+' : ''}
                    {fmtNum(delta, 1)} {f.unit} desde o início
                  </span>
                </section>
              );
            })}
          </div>

          <BodyInsights />

          {photos.length > 0 && (
            <section className="stack" style={{ gap: 8 }}>
              <h2 className="title-md">Fotos das medições</h2>
              <div className="grid-3">
                {photos.map((p, i) => (
                  <GalleryThumb key={p.path} path={p.path} onOpen={() => setViewer(i)} />
                ))}
              </div>
            </section>
          )}

          <section className="stack" style={{ gap: 8 }}>
            <h2 className="title-md">Medições</h2>
            <div className="card list" style={{ padding: '4px 16px' }}>
              {[...(list ?? [])].reverse().map((m) => (
                <button key={m.id} className="list-item" onClick={() => setSheet({ m })}>
                  <span className="body-lg" style={{ width: 64 }}>{fmtShort(parseDay(m.date))}</span>
                  <span className="grow label ellipsis">
                    {MEASURE_FIELDS.filter((f) => m[f.key] != null).map((f) => `${f.label} ${fmtNum(m[f.key]!, 1)}${f.unit === '%' ? '%' : ''}`).join(' · ') || `${m.photos.length} foto(s)`}
                  </span>
                  <ChevronRight size={18} color="var(--text-2)" />
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      <ProgressPhotos />

      <Fab label="Nova medição" onClick={() => setSheet({})} />
      <MeasurementSheet open={!!sheet} onClose={() => setSheet(null)} measurement={sheet?.m} />
      <PhotoViewer photos={photos} startIndex={viewer ?? 0} open={viewer !== null} onClose={() => setViewer(null)} />
    </div>
  );
}

function GalleryThumb({ path, onOpen }: { path: string; onOpen: () => void }) {
  const url = usePhotoURL(path);
  return (
    <button onClick={onOpen} aria-label="Ver foto" style={{ aspectRatio: '3 / 4', borderRadius: 12, overflow: 'hidden', background: 'var(--surface)' }}>
      {url && <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
    </button>
  );
}
