import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronRight, Dumbbell, Play, Plus } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { SelectInput } from '../../components/FormField';
import { Mascot } from '../../components/brand/Mascot';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { IconButton } from '../../components/ui/IconButton';
import { IconBadge, ListRow } from '../../components/ui/ListRow';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { DatePickerButton, WeekStrip } from '../../components/ui/WeekStrip';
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
  const [day, date, setDay] = useDay();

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
      <PageHeader title="Treino" actions={tab === 'hoje' ? <DatePickerButton value={date} onChange={setDay} /> : undefined} />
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
  const mascotOn = profile.mascotEnabled !== false;

  return (
    <>
      <WeekStrip selected={date} onSelect={setDay} daysWithData={marked} calendarButton={false} />

      {active && (
        <button className={`card card--active ${styles.activeCard}`} onClick={() => navigate(`/treino/sessao/${active.templateId}`)}>
          <span className="grow" style={{ minWidth: 0 }}>
            <span className={styles.kicker}>TREINO EM ANDAMENTO</span>
            <span className={`${styles.activeName} ellipsis`}>{active.templateName}</span>
          </span>
          <span className={styles.continue}>Continuar</span>
        </button>
      )}

      {planned ? (
        <>
          {/* card hero da ficha do dia */}
          <section className={`card card--active ${styles.hero}`} aria-label={isToday ? 'Treino de hoje' : 'Treino do dia'}>
            <IconBadge icon={Dumbbell} size={56} />
            <div className="grow" style={{ minWidth: 0 }}>
              <p className={styles.kicker}>{isToday ? 'TREINO DE HOJE' : `TREINO DE ${WEEKDAY_NAMES[date.getDay()].toUpperCase()}`}</p>
              <h2 className={`${styles.heroName} ellipsis`}>{planned.name}</h2>
              <p className={styles.heroMeta}>
                {fmtNum(planned.exercises.length)} {planned.exercises.length === 1 ? 'exercício' : 'exercícios'}
                {planned.exercises.length > 0 && ` · ≈ ${fmtNum(estimateMinutes(planned))} min`}
              </p>
            </div>
            <IconButton
              icon={Play}
              variant="primary"
              label={`Iniciar ${planned.name}`}
              disabled={!planned.exercises.length}
              onClick={() => navigate(`/treino/sessao/${planned.id}`)}
            />
          </section>

          {hasPlan && <WeekProgress profile={profile} templates={templates} date={date} />}

          {planned.exercises.length > 0 && (
            <section className="card" aria-label="Exercícios do dia" style={{ paddingTop: 12, paddingBottom: 8 }}>
              <SectionHeader title={isToday ? 'Exercícios de hoje' : 'Exercícios do dia'} />
              {planned.exercises.map((e, i) => (
                <ListRow
                  key={`${e.exerciseId}-${i}`}
                  onClick={() => navigate(`/treino/exercicio/${e.exerciseId}`)}
                  ariaLabel={`${e.name}: ${e.sets} séries de ${e.reps}. Ver histórico`}
                  leading={<IconBadge icon={Dumbbell} bg="var(--surface-2)" />}
                  title={e.name}
                  subtitle={`${fmtNum(e.sets)} séries × ${fmtNum(e.reps)}${e.weightKg ? ` · ${fmtNum(e.weightKg, 1)} kg` : ''}`}
                  trailing={<ChevronRight size={18} aria-hidden />}
                />
              ))}
            </section>
          )}

          <Button variant="primary" size="lg" icon={Play} fullWidth disabled={!planned.exercises.length} onClick={() => navigate(`/treino/sessao/${planned.id}`)}>
            Iniciar treino
          </Button>
        </>
      ) : hasPlan ? (
        <>
          <section className="card stack" style={{ gap: 8 }} aria-label="Treino do dia">
            <h2 className={styles.restTitle}>Dia de descanso</h2>
            <p className="muted">Nenhuma ficha planejada para este dia.</p>
            <Button variant="ghost" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={onPlan}>
              Treinar mesmo assim
            </Button>
          </section>
          <WeekProgress profile={profile} templates={templates} date={date} />
        </>
      ) : (
        <EmptyState
          illustration={mascotOn ? <Mascot state="treinando" size={120} decorative animate={profile.animationsEnabled !== false} /> : undefined}
          icon={Dumbbell}
          title="Monte sua semana"
          description={
            templates.length
              ? 'Escolha uma ficha para cada dia e ela aparece aqui pronta para começar.'
              : 'Crie uma ficha de treino e defina em quais dias ela entra.'
          }
          actionLabel={templates.length ? 'Definir rotina semanal' : 'Criar ficha'}
          onAction={onPlan}
        />
      )}

      {workouts.length > 0 && (
        <section className="card" style={{ paddingTop: 12, paddingBottom: 8 }} aria-label="Registrado no dia">
          <SectionHeader title="Registrado" />
          {workouts.map((w) => {
            const t = workoutTotals(w);
            return (
              <ListRow
                key={w.id}
                onClick={() => onEdit(w)}
                leading={<IconBadge icon={Check} color="var(--success)" bg="var(--success-soft)" />}
                title={w.items.map((i) => i.name).join(', ') || 'Treino'}
                subtitle={`${fmtNum(t.minutes)} min · ${fmtNum(t.kcal)} kcal`}
                trailing={<ChevronRight size={18} aria-hidden />}
              />
            );
          })}
        </section>
      )}

      <section aria-label="Outras atividades" className="stack" style={{ gap: 8 }}>
        <SectionHeader title="Outras atividades" />
        <div className={styles.cardioGrid}>
          {(Object.keys(CARDIO) as CardioKind[]).map((k) => (
            <Chip key={k} size="lg" onClick={() => setCardio(k)}>
              {CARDIO[k].label}
            </Chip>
          ))}
        </div>
        <Button variant="ghost" icon={Plus} style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={onNew}>
          Registrar treino com exercícios
        </Button>
      </section>

      <QuickCardioSheet kind={cardio} onClose={() => setCardio(null)} date={day} />
    </>
  );
}

/** "N / M treinos" na semana: círculo verde com check nos feitos, contorno nos planejados. */
function WeekProgress({ profile, templates, date }: { profile: Profile; templates: Template[]; date: Date }) {
  const week = weekOf(date);
  const from = toDay(week[0]);
  const to = toDay(week[6]);
  const done = useLiveQuery(async () => new Set((await workoutRepo.between(from, to)).map((w) => w.date)), [from, to]) ?? new Set<string>();
  const rows = week.map((d) => ({ d, key: toDay(d), t: plannedTemplate(profile, d.getDay(), templates) }));
  const plannedDays = rows.filter((r) => r.t);
  const doneCount = plannedDays.filter((r) => done.has(r.key)).length;
  const todayKey = today();

  return (
    <section className="card" aria-label="Progresso da semana">
      <SectionHeader
        title="Progresso da semana"
        aside={<span className="num" style={{ fontSize: 13, fontWeight: 700 }}>{fmtNum(doneCount)} / {fmtNum(plannedDays.length)} treinos</span>}
      />
      <ol className={styles.week}>
        {rows.map(({ d, key, t }) => {
          const isDone = done.has(key);
          const state = isDone ? 'feito' : t ? 'planejado' : 'descanso';
          return (
            <li key={key} className={styles.weekDay} aria-label={`${WEEKDAY_NAMES[d.getDay()]}: ${t ? t.name : 'descanso'}, ${state}`}>
              <span className={`${styles.dot} ${isDone ? styles.dotDone : t ? styles.dotPlanned : styles.dotRest}`} aria-hidden>
                {isDone && <Check size={14} strokeWidth={3} />}
              </span>
              <span className={key === todayKey ? styles.wdToday : styles.wd} aria-hidden>
                {WEEKDAY_SHORT[d.getDay()]}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function TemplatesTab({ profile, templates }: { profile: Profile; templates: Template[] }) {
  const navigate = useNavigate();
  if (templates.length === 0) {
    return (
      <EmptyState
        illustration={profile.mascotEnabled !== false ? <Mascot state="treinando" size={120} decorative animate={profile.animationsEnabled !== false} /> : undefined}
        icon={Dumbbell}
        title="Nenhuma ficha ainda"
        description="Monte sua primeira ficha com exercícios, séries, repetições e carga."
        actionLabel="Criar ficha"
        onAction={() => navigate('/treino/fichas/nova')}
      />
    );
  }
  const options = [{ value: '', label: 'Descanso' }, ...templates.map((t) => ({ value: t.id, label: t.name }))];
  const daysOf = (t: Template) => WEEK_ORDER.filter((wd) => plannedTemplate(profile, wd, templates)?.id === t.id);
  return (
    <>
      {templates.map((t) => {
        const days = daysOf(t);
        return (
          <div key={t.id} className={`card ${styles.tpl}`}>
            <button className={styles.tplMain} onClick={() => navigate(`/treino/fichas/${t.id}`)} aria-label={`Editar ficha ${t.name}`}>
              <IconBadge icon={Dumbbell} size={44} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className={`${styles.tplName} ellipsis`}>{t.name}</span>
                <span className={`${styles.tplMeta} ellipsis`}>
                  {t.exercises.length ? `${fmtNum(t.exercises.length)} ${t.exercises.length === 1 ? 'exercício' : 'exercícios'} · ${t.exercises.map((e) => e.name).join(' · ')}` : 'Sem exercícios'}
                </span>
                {days.length > 0 && (
                  <span className={styles.days}>
                    {days.map((wd) => (
                      <span key={wd} className={styles.dayChip}>{WEEKDAY_SHORT[wd]}</span>
                    ))}
                  </span>
                )}
              </span>
            </button>
            <IconButton icon={Play} variant="primary" label={`Iniciar ${t.name}`} disabled={!t.exercises.length} onClick={() => navigate(`/treino/sessao/${t.id}`)} />
          </div>
        );
      })}
      <Button variant="secondary" icon={Plus} fullWidth onClick={() => navigate('/treino/fichas/nova')}>
        Nova ficha
      </Button>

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
