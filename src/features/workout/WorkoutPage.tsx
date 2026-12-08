import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ClipboardList, Play, Plus } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { SelectInput } from '../../components/FormField';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { WeekStrip } from '../../components/ui/WeekStrip';
import type { Profile, Template, Workout } from '../../db/types';
import { fmtNum, toDay, today, WEEK_ORDER, WEEKDAY_NAMES, WEEKDAY_SHORT, weekOf } from '../../domain/dates';
import { estimateMinutes, hasWeeklyPlan, plannedTemplate, setPlannedTemplate } from '../../domain/weeklyPlan';
import { useDay } from '../../hooks/useDay';
import { useDaysWithData } from '../../hooks/useDaysWithData';
import { useProfile } from '../../hooks/useProfile';
import { getActiveSession } from '../../lib/workout/session';
import { templateRepo, workoutRepo, workoutTotals } from '../../repos/workoutRepo';
import { CARDIO, type CardioKind } from '../../domain/cardio';
import { QuickCardioSheet } from './QuickCardioSheet';
import { WorkoutSheet } from './WorkoutSheet';
import styles from './WorkoutPage.module.css';

type Tab = 'hoje' | 'fichas';
const WORKOUT_SOURCES = ['workouts'] as const;

export default function WorkoutPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('aba') === 'fichas' ? 'fichas' : 'hoje';
  const profile = useProfile();
  const templates = useLiveQuery(() => templateRepo.list(), []);
  const [sheet, setSheet] = useState<{ workout?: Workout } | null>(null);
  const [day] = useDay();

  // atalho do manifest: /treino?novo=1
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

  return (
    <div className="screen stack">
      <header className="page-header">
        <h1 className="display">Treino</h1>
      </header>
      <SegmentedControl
        ariaLabel="Seções do treino"
        options={[{ value: 'hoje', label: 'Hoje' }, { value: 'fichas', label: 'Fichas' }]}
        value={tab}
        onChange={setTab}
      />

      {profile && templates &&
        (tab === 'hoje' ? (
          <TodayTab profile={profile} templates={templates} onEdit={(w) => setSheet({ workout: w })} onNew={() => setSheet({})} onPlan={() => setTab('fichas')} />
        ) : (
          <TemplatesTab profile={profile} templates={templates} />
        ))}

      <WorkoutSheet open={!!sheet} onClose={() => setSheet(null)} date={day} workout={sheet?.workout} />
    </div>
  );
}

function TodayTab({
  profile, templates, onEdit, onNew, onPlan
}: {
  profile: Profile;
  templates: Template[];
  onEdit: (w: Workout) => void;
  onNew: () => void;
  onPlan: () => void;
}) {
  const navigate = useNavigate();
  const [day, date, setDay] = useDay();
  const [cardio, setCardio] = useState<CardioKind | null>(null);
  const marked = useDaysWithData(date, [...WORKOUT_SOURCES]);
  const workouts = useLiveQuery(() => workoutRepo.byDate(day), [day]) ?? [];
  const isToday = day === today();
  const planned = plannedTemplate(profile, date.getDay(), templates);
  const hasPlan = hasWeeklyPlan(profile);
  const active = useLiveQuery(() => getActiveSession(), []);

  return (
    <>
      <WeekStrip selected={date} onSelect={setDay} daysWithData={marked} />

      {active && (
        <button className={`card ${styles.activeCard}`} onClick={() => navigate(`/treino/sessao/${active.templateId}`)}>
          <span className="grow" style={{ minWidth: 0 }}>
            <span className={styles.kicker}>TREINO EM ANDAMENTO</span>
            <span className={`${styles.activeName} ellipsis`}>{active.templateName}</span>
          </span>
          <span className={styles.continue}>Continuar</span>
        </button>
      )}

      {planned ? (
        <section className="card stack" style={{ gap: 14 }} aria-label={isToday ? 'Treino de hoje' : 'Treino do dia'}>
          <div>
            <p className={styles.kicker}>{isToday ? 'TREINO DE HOJE' : `TREINO DE ${WEEKDAY_NAMES[date.getDay()].toUpperCase()}`}</p>
            <h2 className={styles.heroName}>{planned.name}</h2>
            <p className={styles.heroMeta}>
              {fmtNum(planned.exercises.length)} {planned.exercises.length === 1 ? 'exercício' : 'exercícios'} · ~{fmtNum(estimateMinutes(planned))} min
            </p>
          </div>
          {planned.exercises.length > 0 && (
            <ul className={styles.exList}>
              {planned.exercises.slice(0, 3).map((e, i) => (
                <li key={i} className="row-between">
                  <span className="ellipsis">{e.name}</span>
                  <span className="muted num" style={{ flex: 'none' }}>{e.sets} × {e.reps}</span>
                </li>
              ))}
              {planned.exercises.length > 3 && (
                <li className="muted" style={{ fontSize: 13 }}>+ {fmtNum(planned.exercises.length - 3)} exercícios</li>
              )}
            </ul>
          )}
          <button className={styles.startBtn} disabled={!planned.exercises.length} onClick={() => navigate(`/treino/sessao/${planned.id}`)}>
            <Play size={18} fill="currentColor" aria-hidden /> Iniciar treino
          </button>
        </section>
      ) : (
        <section className="card stack" style={{ gap: 8 }} aria-label="Treino do dia">
          <h2 className={styles.restTitle}>{hasPlan ? 'Dia de descanso' : 'Monte sua semana'}</h2>
          <p className="muted">
            {hasPlan
              ? 'Nenhuma ficha planejada para este dia.'
              : templates.length
                ? 'Escolha uma ficha para cada dia e ela aparece aqui pronta para começar.'
                : 'Crie uma ficha de treino e defina em quais dias ela entra.'}
          </p>
          <button className="link-btn" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={onPlan}>
            {hasPlan ? 'Treinar mesmo assim' : templates.length ? 'Definir rotina semanal' : 'Criar ficha'}
          </button>
        </section>
      )}

      {workouts.length > 0 && (
        <section className="card" style={{ paddingTop: 8, paddingBottom: 8 }} aria-label="Registrado no dia">
          {workouts.map((w) => {
            const t = workoutTotals(w);
            return (
              <button key={w.id} className={styles.logRow} onClick={() => onEdit(w)}>
                <Check size={18} color="var(--success)" aria-hidden />
                <span className="grow ellipsis">{w.items.map((i) => i.name).join(', ') || 'Treino'}</span>
                <span className="muted num" style={{ flex: 'none' }}>
                  {fmtNum(t.minutes)} min · {fmtNum(t.kcal)} kcal
                </span>
              </button>
            );
          })}
        </section>
      )}

      <section aria-label="Outra atividade">
        <h2 className={styles.sectionLabel}>Outra atividade</h2>
        <div className={styles.cardioGrid}>
          {(Object.keys(CARDIO) as CardioKind[]).map((k) => (
            <button key={k} className={styles.chip} onClick={() => setCardio(k)}>
              {CARDIO[k].label}
            </button>
          ))}
        </div>
        <button className="link-btn" style={{ marginTop: 4, padding: 0 }} onClick={onNew}>
          Registrar treino com exercícios
        </button>
      </section>

      {hasPlan && <ThisWeek profile={profile} templates={templates} date={date} />}

      <QuickCardioSheet kind={cardio} onClose={() => setCardio(null)} date={day} />
    </>
  );
}

function ThisWeek({ profile, templates, date }: { profile: Profile; templates: Template[]; date: Date }) {
  const week = weekOf(date);
  const from = toDay(week[0]);
  const to = toDay(week[6]);
  const done = useLiveQuery(async () => new Set((await workoutRepo.between(from, to)).map((w) => w.date)), [from, to]) ?? new Set<string>();
  const rows = week.map((d) => ({ d, key: toDay(d), t: plannedTemplate(profile, d.getDay(), templates) }));
  const plannedDays = rows.filter((r) => r.t);
  const doneCount = plannedDays.filter((r) => done.has(r.key)).length;
  const todayKey = today();

  return (
    <section className="card" style={{ paddingTop: 12, paddingBottom: 12 }} aria-label="Esta semana">
      <div className={styles.weekRow}>
        <span style={{ fontWeight: 600 }}>Esta semana</span>
        <span className="muted num" style={{ fontSize: 13 }}>
          {fmtNum(doneCount)} de {fmtNum(plannedDays.length)} treinos
        </span>
      </div>
      {rows.map(({ d, key, t }) => {
        const isToday = key === todayKey;
        return (
          <div key={key} className={`${styles.weekRow} ${styles.weekDay}`}>
            <span className="ellipsis">
              <b className={styles.wd} style={isToday ? { color: 'var(--accent)' } : undefined}>{WEEKDAY_SHORT[d.getDay()]}</b>
              <span className={t ? undefined : 'muted'}>{t ? t.name : 'Descanso'}</span>
            </span>
            {done.has(key) ? (
              <span className="row" style={{ gap: 4, fontSize: 12, color: 'var(--success)', flex: 'none' }}>
                <Check size={14} aria-hidden /> feito
              </span>
            ) : isToday ? (
              <span style={{ fontSize: 12, color: 'var(--accent)', flex: 'none' }}>hoje</span>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

function TemplatesTab({ profile, templates }: { profile: Profile; templates: Template[] }) {
  const navigate = useNavigate();
  if (templates.length === 0) {
    return <EmptyState icon={ClipboardList} text="Nenhuma ficha de treino." actionLabel="Criar ficha" onAction={() => navigate('/treino/fichas/nova')} />;
  }
  const options = [{ value: '', label: 'Descanso' }, ...templates.map((t) => ({ value: t.id, label: t.name }))];
  return (
    <>
      {templates.map((t) => (
        <div key={t.id} className="card row">
          <button className="grow" style={{ textAlign: 'left', color: 'var(--text)', minHeight: 44, minWidth: 0 }} onClick={() => navigate(`/treino/fichas/${t.id}`)}>
            <div className={`${styles.tplName} ellipsis`}>{t.name}</div>
            <div className="label ellipsis">{t.exercises.map((e) => e.name).join(' · ') || 'Sem exercícios'}</div>
          </button>
          <button
            className="btn-ghost"
            style={{ background: 'var(--accent-fill)', color: 'var(--accent-ink)', fontWeight: 700 }}
            onClick={() => navigate(`/treino/sessao/${t.id}`)}
            disabled={!t.exercises.length}
            aria-label={`Iniciar ${t.name}`}
          >
            <Play size={16} fill="currentColor" aria-hidden /> Iniciar
          </button>
        </div>
      ))}
      <button className="btn-ghost" style={{ width: '100%' }} onClick={() => navigate('/treino/fichas/nova')}>
        <Plus size={18} aria-hidden /> Nova ficha
      </button>

      <section className="card stack" style={{ gap: 4 }} aria-label="Rotina semanal">
        <h2 className={styles.tplName}>Rotina semanal</h2>
        <p className="label" style={{ marginBottom: 8 }}>A ficha de cada dia aparece no Início e na aba Hoje.</p>
        {WEEK_ORDER.map((wd) => (
          <label key={wd} className={styles.planRow}>
            <span className={styles.planDay}>{WEEKDAY_NAMES[wd]}</span>
            <SelectInput
              aria-label={`Ficha de ${WEEKDAY_NAMES[wd]}`}
              value={plannedTemplate(profile, wd, templates)?.id ?? ''}
              options={options}
              onChange={(v) => void setPlannedTemplate(wd, v || null)}
            />
          </label>
        ))}
      </section>
    </>
  );
}
