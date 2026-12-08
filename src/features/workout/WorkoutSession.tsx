import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Check, History, Plus, SkipForward } from 'lucide-react';
import { useConfirm } from '../../components/ConfirmDialog';
import { NumberInput } from '../../components/FormField';
import { Mascot } from '../../components/brand/Mascot';
import { Celebration } from '../../components/ui/Celebration';
import { markCelebration } from '../../lib/mascot/celebrate';
import type { Template } from '../../db/types';
import { fmtNum } from '../../domain/dates';
import { useProfile } from '../../hooks/useProfile';
import { useWakeLock } from '../../hooks/useWakeLock';
import { checkPersonalRecord, type SetPoint } from '../../lib/workout/records';
import {
  clearActiveSession, createSession, getActiveSession, saveActiveSession, sessionToWorkout,
  type ActiveSession, type SessionSummary
} from '../../lib/workout/session';
import { exerciseRepo, templateRepo, workoutRepo } from '../../repos/workoutRepo';
import styles from './WorkoutSession.module.css';

const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

/** /treino/sessao/:id — treino em andamento da ficha :id. */
export default function WorkoutSession() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const template = useLiveQuery(async () => (await templateRepo.get(id)) ?? null, [id]);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [summary, setSummary] = useState<(SessionSummary & { prs: number }) | null>(null);
  const loaded = useRef(false);

  // Retoma a sessão salva desta ficha; se houver outra em andamento, pergunta.
  useEffect(() => {
    if (!template || loaded.current) return;
    loaded.current = true;
    void (async () => {
      const active = await getActiveSession();
      if (active?.templateId === template.id) return setSession(active);
      if (active) {
        const discard = await confirm({
          title: 'Treino em andamento',
          message: `"${active.templateName}" ainda não foi finalizado. Descartar e começar "${template.name}"?`,
          confirmLabel: 'Descartar e começar',
          danger: true
        });
        if (!discard) return navigate(`/treino/sessao/${active.templateId}`, { replace: true });
      }
      const s = await createSession(template);
      await saveActiveSession(s);
      setSession(s);
    })();
  }, [template, confirm, navigate]);

  if (template === null) {
    return (
      <main className="screen screen--full stack">
        <p className="body">Ficha não encontrada.</p>
        <button className="btn-primary" onClick={() => navigate('/treino?aba=fichas', { replace: true })}>Ver fichas</button>
      </main>
    );
  }
  if (summary) return <Summary summary={summary} onDone={() => navigate('/treino', { replace: true })} />;
  if (!template || !session) return null;
  return <Running template={template} session={session} setSession={setSession} onFinished={setSummary} />;
}

function Running({
  template, session, setSession, onFinished
}: {
  template: Template;
  session: ActiveSession;
  setSession: (s: ActiveSession) => void;
  onFinished: (s: SessionSummary & { prs: number }) => void;
}) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const profile = useProfile();
  const [now, setNow] = useState(Date.now());
  const [pr, setPr] = useState<{ title: string; detail: string } | null>(null);
  const prCount = useRef(0);
  useWakeLock(true);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  // Toda mudança é salva no aparelho: fechar o app não perde a sessão.
  const update = useCallback(
    (s: ActiveSession) => {
      setSession(s);
      void saveActiveSession(s);
    },
    [setSession]
  );

  const patchSet = (ei: number, si: number, p: Partial<ActiveSession['exercises'][number]['sets'][number]>) =>
    update({
      ...session,
      exercises: session.exercises.map((e, a) => (a === ei ? { ...e, sets: e.sets.map((x, b) => (b === si ? { ...x, ...p } : x)) } : e))
    });

  const toggleSet = async (ei: number, si: number) => {
    const ex = session.exercises[ei];
    const set = ex.sets[si];
    if (set.done) return patchSet(ei, si, { done: false, doneAt: undefined });
    const next: ActiveSession = {
      ...session,
      restEndsAt: Date.now() + ex.restSec * 1000,
      exercises: session.exercises.map((e, a) =>
        a === ei ? { ...e, sets: e.sets.map((x, b) => (b === si ? { ...x, done: true, doneAt: new Date().toISOString() } : x)) } : e
      )
    };
    update(next);
    // séries já feitas nesta sessão contam como histórico, para não comemorar a mesma marca duas vezes
    const earlier: SetPoint[] = ex.sets
      .filter((x, b) => b !== si && x.done && x.weightKg && x.reps)
      .map((x) => ({ date: '', weightKg: x.weightKg!, reps: x.reps! }));
    const r = await checkPersonalRecord(ex.exerciseId, set.weightKg, set.reps, earlier);
    if (r.isPR) {
      prCount.current += 1;
      void markCelebration();
      setPr({
        title: 'Novo recorde!',
        detail: `${ex.name}: ${fmtNum(set.weightKg ?? 0, 1)} kg × ${set.reps}${r.type === '1rm' ? ' (melhor 1RM estimado)' : ''}`
      });
    }
  };

  const addSet = (ei: number) =>
    update({
      ...session,
      exercises: session.exercises.map((e, a) => {
        if (a !== ei) return e;
        const last = e.sets[e.sets.length - 1];
        return { ...e, sets: [...e.sets, { weightKg: last?.weightKg ?? null, reps: last?.reps ?? null, done: false }] };
      })
    });

  const shiftRest = (sec: number) => update({ ...session, restEndsAt: Math.max(Date.now(), (session.restEndsAt ?? Date.now()) + sec * 1000) });
  const skipRest = () => update({ ...session, restEndsAt: null });

  const doneSets = session.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0);
  const totalSets = session.exercises.reduce((n, e) => n + e.sets.length, 0);
  const restLeft = session.restEndsAt ? (session.restEndsAt - now) / 1000 : null;
  const resting = restLeft !== null && restLeft > -3; // mostra "acabou" por 3 s

  const finish = async () => {
    if (doneSets === 0) {
      const ok = await confirm({ title: 'Nenhuma série feita', message: 'Sair e descartar este treino?', confirmLabel: 'Descartar', danger: true });
      if (!ok) return;
      await clearActiveSession();
      return navigate('/treino', { replace: true });
    }
    const ok = await confirm({ title: 'Finalizar treino?', message: `${doneSets} de ${totalSets} séries feitas.`, confirmLabel: 'Finalizar' });
    if (!ok) return;
    const { workout, summary } = sessionToWorkout(session, await exerciseRepo.map(), profile?.weightKg ?? 70);
    await workoutRepo.create(workout);
    await clearActiveSession();
    onFinished({ ...summary, prs: prCount.current });
  };

  return (
    <main className={`screen screen--full stack ${styles.page}`}>
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar (o treino continua salvo)" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className={`${styles.title} ellipsis`}>{template.name}</h1>
        <span className={styles.elapsed} aria-label="Tempo de treino">{clock((now - session.startedAt) / 1000)}</span>
      </header>

      <div className={`${styles.rest} ${resting ? styles.restOn : ''}`} role="timer" aria-live="off">
        {resting ? (
          <>
            <div className={styles.restLabel}>{restLeft! > 0 ? 'Descanso' : 'Bora, próxima série'}</div>
            <div className={`${styles.restClock} ${restLeft! <= 0 ? styles.restDone : ''}`}>{clock(Math.max(0, restLeft!))}</div>
            <div className={styles.restActions}>
              <button className="btn-ghost" onClick={() => shiftRest(15)}>+15 s</button>
              <button className="btn-ghost" onClick={skipRest}>
                <SkipForward size={18} aria-hidden /> Pular
              </button>
            </div>
          </>
        ) : (
          <div className={styles.progress}>
            <span className="muted">Séries</span>
            <b className="num">{doneSets} / {totalSets}</b>
          </div>
        )}
      </div>

      {session.exercises.map((ex, ei) => (
        <section key={ei} className="card" aria-label={ex.name}>
          <div className="row-between">
            <h2 className={`${styles.exName} ellipsis`}>{ex.name}</h2>
            <button className="icon-btn" aria-label={`Histórico de ${ex.name}`} onClick={() => navigate(`/treino/exercicio/${ex.exerciseId}`)}>
              <History size={20} color="var(--text-muted)" aria-hidden />
            </button>
          </div>
          <div className={styles.setHead} aria-hidden>
            <span>Série</span><span>kg</span><span>Reps</span><span />
          </div>
          {ex.sets.map((s, si) => (
            <div key={si} className={`${styles.setRow} ${s.done ? styles.setDone : ''}`}>
              <span className={styles.setN}>{si + 1}</span>
              <NumberInput aria-label={`Peso da série ${si + 1} de ${ex.name}`} value={s.weightKg} onChange={(v) => patchSet(ei, si, { weightKg: v })} />
              <NumberInput integer aria-label={`Repetições da série ${si + 1} de ${ex.name}`} value={s.reps} onChange={(v) => patchSet(ei, si, { reps: v })} />
              <button
                className={styles.check}
                aria-pressed={s.done}
                aria-label={`${s.done ? 'Desmarcar' : 'Marcar'} série ${si + 1} de ${ex.name}`}
                onClick={() => void toggleSet(ei, si)}
              >
                <Check size={22} strokeWidth={3} aria-hidden />
              </button>
            </div>
          ))}
          <button className="link-btn row" style={{ padding: 0 }} onClick={() => addSet(ei)}>
            <Plus size={16} aria-hidden /> Série
          </button>
        </section>
      ))}

      <button className="btn-primary" onClick={() => void finish()}>Finalizar</button>

      {pr && (
        <Celebration
          title={pr.title}
          detail={pr.detail}
          icon={profile?.mascotEnabled !== false ? <Mascot state="conquista" size={96} animate={profile?.animationsEnabled !== false} decorative /> : undefined}
          onDone={() => setPr(null)}
        />
      )}
    </main>
  );
}

function Summary({ summary, onDone }: { summary: SessionSummary & { prs: number }; onDone: () => void }) {
  const profile = useProfile();
  const items = [
    { label: 'Duração', value: `${fmtNum(summary.minutes)} min` },
    { label: 'Volume', value: `${fmtNum(summary.volume)} kg` },
    { label: 'Gasto estimado', value: `${fmtNum(summary.kcal)} kcal` },
    { label: 'Séries', value: fmtNum(summary.sets) }
  ];
  return (
    <main className="screen screen--full stack">
      {profile && profile.mascotEnabled !== false && (
        <div style={{ display: 'grid', placeItems: 'center', marginTop: 16 }}>
          <Mascot state="conquista" size={140} animate={profile.animationsEnabled !== false} label={summary.prs > 0 ? 'Loopy comemorando o recorde' : 'Loopy comemorando o treino'} />
        </div>
      )}
      <h1 className="display" style={{ marginTop: profile?.mascotEnabled !== false ? 0 : 24, textAlign: 'center' }}>Treino concluído</h1>
      {summary.prs > 0 && (
        <p className="body" style={{ color: 'var(--accent)', fontWeight: 600 }}>
          {summary.prs === 1 ? '1 recorde novo' : `${summary.prs} recordes novos`} hoje.
        </p>
      )}
      <div className="grid-2">
        {items.map((i) => (
          <div key={i.label} className="card">
            <div className="label">{i.label}</div>
            <div className={styles.stat}>{i.value}</div>
          </div>
        ))}
      </div>
      <button className="btn-primary" onClick={onDone}>Concluir</button>
    </main>
  );
}
