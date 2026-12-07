import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardList, Dumbbell, Play } from 'lucide-react';
import { DayStrip } from '../../components/DayStrip';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { PhotoStrip } from '../../components/PhotoPicker';
import { SegmentedTabs } from '../../components/SegmentedTabs';
import type { Workout } from '../../db/types';
import { fmtNum } from '../../domain/dates';
import { useDay } from '../../hooks/useDay';
import { templateRepo, workoutRepo, workoutTotals } from '../../repos/workoutRepo';
import { WorkoutSheet } from './WorkoutSheet';

type Tab = 'registros' | 'fichas';

export default function WorkoutPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('aba') === 'fichas' ? 'fichas' : 'registros';
  const [day, date, setDay] = useDay();
  const workouts = useLiveQuery(() => workoutRepo.byDate(day), [day]);
  const templates = useLiveQuery(() => templateRepo.list(), []);
  const [sheet, setSheet] = useState<{ workout?: Workout } | null>(null);

  useEffect(() => {
    if (params.get('novo') === '1') {
      setSheet({});
      setParams((p) => {
        const n = new URLSearchParams(p);
        n.delete('novo');
        return n;
      }, { replace: true });
    }
  }, [params, setParams]);

  const setTab = (t: Tab) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (t === 'fichas') n.set('aba', 'fichas');
      else n.delete('aba');
      return n;
    }, { replace: true });

  const dayTotals = (workouts ?? []).reduce(
    (a, w) => {
      const t = workoutTotals(w);
      return { minutes: a.minutes + t.minutes, kcal: a.kcal + t.kcal };
    },
    { minutes: 0, kcal: 0 }
  );

  return (
    <div className="screen stack">
      <header className="page-header">
        <h1 className="title-lg">Treino</h1>
      </header>
      <SegmentedTabs items={[{ value: 'registros', label: 'Registros' }, { value: 'fichas', label: 'Fichas' }]} value={tab} onChange={setTab} />

      {tab === 'registros' ? (
        <>
          <DayStrip selected={date} onSelect={setDay} />
          <section className="card row-between">
            <span className="title-md num">{fmtNum(dayTotals.minutes)} min</span>
            <span className="title-md num" style={{ color: 'var(--burned)' }}>{fmtNum(dayTotals.kcal)} kcal gastas</span>
          </section>
          {workouts?.length === 0 && <EmptyState icon={Dumbbell} text="Nenhum treino neste dia." actionLabel="Registrar treino" onAction={() => setSheet({})} />}
          {workouts?.map((w) => {
            const t = workoutTotals(w);
            return (
              <button key={w.id} className="card stack" style={{ textAlign: 'left', color: 'var(--text)', gap: 8 }} onClick={() => setSheet({ workout: w })}>
                <div className="row-between">
                  <span className="label">{w.time}</span>
                  <span className="body num" style={{ color: 'var(--burned)', fontWeight: 600 }}>
                    {fmtNum(t.minutes)} min · {fmtNum(t.kcal)} kcal
                  </span>
                </div>
                {w.items.map((it, i) => (
                  <span key={i} className="body">
                    {it.name}
                    <span className="muted">
                      {' '}· {it.minutes} min{it.sets ? ` · ${it.sets}×${it.reps ?? '?'}` : ''}{it.weightKg ? ` · ${fmtNum(it.weightKg, 1)} kg` : ''}
                    </span>
                  </span>
                ))}
                {w.note && <span className="label">{w.note}</span>}
                <PhotoStrip photos={w.photos} />
              </button>
            );
          })}
          <Fab label="Registrar treino" onClick={() => setSheet({})} />
        </>
      ) : (
        <>
          {templates?.length === 0 && (
            <EmptyState icon={ClipboardList} text="Nenhuma ficha de treino." actionLabel="Criar ficha" onAction={() => navigate('/treino/fichas/nova')} />
          )}
          {templates?.map((t) => (
            <div key={t.id} className="card row">
              <button className="grow" style={{ textAlign: 'left', color: 'var(--text)', minHeight: 44 }} onClick={() => navigate(`/treino/fichas/${t.id}`)}>
                <div className="title-md ellipsis">{t.name}</div>
                <div className="label ellipsis">{t.exercises.map((e) => e.name).join(' · ') || 'Sem exercícios'}</div>
              </button>
              <button className="btn-ghost" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }} onClick={() => navigate(`/treino/fichas/${t.id}?iniciar=1`)} disabled={!t.exercises.length}>
                <Play size={16} /> Iniciar
              </button>
            </div>
          ))}
          <Fab label="Criar ficha" onClick={() => navigate('/treino/fichas/nova')} />
        </>
      )}

      <WorkoutSheet open={!!sheet} onClose={() => setSheet(null)} date={day} workout={sheet?.workout} />
    </div>
  );
}
