import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, isSameDay, startOfDay } from 'date-fns';
import {
  BarChart3, CalendarClock, CalendarDays, ChefHat, CheckCircle2, Circle, Droplet, Dumbbell, Flame, Footprints, Gift, ListChecks,
  MoreHorizontal, Play, RefreshCw, Settings, Smartphone, Sparkles, Trophy, User, Utensils, type LucideIcon
} from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { FormField, NumberInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { LoopyLogo } from '../../components/brand/LoopyLogo';
import { Mascot } from '../../components/brand/Mascot';
import { MascotPortrait } from '../../components/brand/MascotProvisional';
import { Button } from '../../components/ui/Button';
import { CalorieRing } from '../../components/ui/CalorieRing';
import { Celebration } from '../../components/ui/Celebration';
import { Checkbox } from '../../components/ui/Checkbox';
import { IconButton } from '../../components/ui/IconButton';
import { IconBadge, ListRow } from '../../components/ui/ListRow';
import { MacroList } from '../../components/ui/MacroList';
import { SectionHeader } from '../../components/ui/PageHeader';
import { StatTile } from '../../components/ui/StatTile';
import { WeekStrip } from '../../components/ui/WeekStrip';
import type { Profile, Template } from '../../db/types';
import { macroGoals, sumNutrients } from '../../domain/calories';
import { capitalize, firstName, fmtDayHeader, fmtNum, minutesOf, today } from '../../domain/dates';
import { estimateMinutes, plannedTemplate } from '../../domain/weeklyPlan';
import { useDay } from '../../hooks/useDay';
import { useDaysWithData } from '../../hooks/useDaysWithData';
import { useProfile } from '../../hooks/useProfile';
import { eventRepo, type Occurrence } from '../../repos/eventRepo';
import { mealRepo, mealTotals } from '../../repos/mealRepo';
import { ROUTINE_LABEL, routineColor, routineRepo } from '../../repos/routineRepo';
import { waterRepo } from '../../repos/waterRepo';
import { templateRepo, workoutRepo, workoutTotals } from '../../repos/workoutRepo';
import { health } from '../../services/health';
import { cancelEvent, scheduleEvent } from '../../services/notifications';
import { db } from '../../db/schema';
import { engine } from '../../sync';
import { useSyncStatus } from '../../sync/useSyncStatus';
import { settings } from '../../db/settings';
import { heatBonus } from '../../domain/water';
import { STREAK_MILESTONES } from '../../domain/streak';
import { markCelebration } from '../../lib/mascot/celebrate';
import { useMascotState } from '../../lib/mascot/useMascotState';
import { useWaterBonus } from '../../services/weather';
import { CheckinCard } from '../body/CheckinCard';
import { fmtHour } from '../agenda/AgendaPage';
import { WaterCard } from '../water/WaterCard';
import { SuggestSheet } from './SuggestSheet';
import styles from './HomePage.module.css';

const HOME_SOURCES = ['meals', 'water', 'workouts'] as const;
const WATER_ID = 'agua-do-dia';

/** "4.550 ml" → "4,55 L" */
const liters = (ml: number) => (ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export default function HomePage() {
  const profile = useProfile();
  if (!profile) return null;
  return <Dashboard profile={profile} />;
}

function Dashboard({ profile }: { profile: Profile }) {
  const navigate = useNavigate();
  const [day, date, setDay] = useDay();
  const [menu, setMenu] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const isToday = day === today();
  const dayParam = isToday ? '' : `?dia=${day}`;

  const marked = useDaysWithData(date, [...HOME_SOURCES]);
  const meals = useLiveQuery(() => mealRepo.byDate(day), [day]) ?? [];
  const workouts = useLiveQuery(() => workoutRepo.byDate(day), [day]) ?? [];
  const templates = useLiveQuery(() => templateRepo.list(), []) ?? [];
  const steps = useLiveQuery(() => health.getSteps(day), [day]);

  const food = sumNutrients(meals.map(mealTotals));
  const burned = workouts.reduce((s, w) => s + workoutTotals(w).kcal, 0);
  const minutes = workouts.reduce((s, w) => s + workoutTotals(w).minutes, 0);
  const goals = macroGoals(profile.kcalGoal);
  const planned = plannedTemplate(profile, date.getDay(), templates);
  const remaining = profile.kcalGoal - food.kcal + burned;
  const missing = { kcal: remaining, protein: goals.protein - food.protein, carb: goals.carb - food.carb, fat: goals.fat - food.fat };

  // meta de água do dia (com o bônus do calor, se houver localização)
  const weather = useWaterBonus(profile);
  const bonus = weather ? heatBonus(weather.tmax) : null;
  const waterGoalToday = profile.waterGoalMl + (isToday && bonus ? bonus.ml : 0);
  const mascot = useMascotState(profile, waterGoalToday);
  const checkedIn = useLiveQuery(async () => !!(await db.checkins.where('date').equals(today()).filter((c) => !c.deletedAt).first()), []);
  const [milestone, setMilestone] = useState<number | null>(null);

  // marco de sequência: comemora uma vez por dia
  const streak = mascot?.streak ?? 0;
  useEffect(() => {
    if (!STREAK_MILESTONES.includes(streak)) return;
    const k = `${today()}:${streak}`;
    void settings.get<string | null>('streakCelebrated', null).then(async (seen) => {
      if (seen === k) return;
      await settings.set('streakCelebrated', k);
      await markCelebration();
      setMilestone(streak);
    });
  }, [streak]);

  const scrollToWater = () => document.getElementById(WATER_ID)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const workoutValue = planned ? `${fmtNum(Math.min(workouts.length, 1))} / 1` : `${fmtNum(minutes)} min`;

  return (
    <div className="screen stack">
      {/* 1. topo */}
      <div className={styles.top}>
        <LoopyLogo size="sm" />
        <div className="row" style={{ gap: 4 }}>
          <IconButton icon={MoreHorizontal} label="Mais opções" onClick={() => setMenu(true)} />
          <Avatar name={firstName(profile.name)} photo={profile.photo} />
        </div>
      </div>

      {/* 2. saudação + mascote */}
      <header className={styles.greeting}>
        <div className="grow">
          <h1 className={`${styles.hello} ellipsis`}>Olá, {firstName(profile.name)}!</h1>
          <p className={styles.sub}>Vamos evoluir hoje?</p>
          {/* 3. sequência (o app já calcula) */}
          {streak > 0 && (
            <p className={styles.streak} title="Dias seguidos com alguma meta batida">
              <Flame size={16} color="var(--food)" aria-hidden />
              {streak === 1 ? '1 dia seguido' : `${fmtNum(streak)} dias seguidos`}
            </p>
          )}
        </div>
        {mascot?.enabled && (
          <div className={styles.mascot}>
            {mascot.bubble && (
              <span className={styles.bubble} role="status">
                {mascot.bubble}
              </span>
            )}
            <MascotPortrait sleepy={mascot.mood === 'sleepy'} size={72} animate={mascot.animate} />
          </div>
        )}
      </header>

      {/* 4. semana */}
      <WeekStrip selected={date} onSelect={setDay} daysWithData={marked} />

      {/* 5–6. calorias + macros + "O que eu como?" */}
      <section className="card stack" style={{ gap: 16 }} aria-label="Calorias">
        <div className="row" style={{ gap: 16, alignItems: 'center' }}>
          <CalorieRing consumed={food.kcal} goal={profile.kcalGoal} burned={burned} size={140} caption="Calorias" />
          <MacroList layout="list" protein={food.protein} carbs={food.carb} fat={food.fat} goals={{ protein: goals.protein, carbs: goals.carb, fat: goals.fat }} />
        </div>
        <dl className={styles.kv}>
          <div>
            <dt>Meta</dt>
            <dd>{fmtNum(profile.kcalGoal)}</dd>
          </div>
          <div>
            <dt>Consumido</dt>
            <dd>{fmtNum(food.kcal)}</dd>
          </div>
          <div>
            <dt>Treino</dt>
            <dd style={{ color: 'var(--water)' }}>+{fmtNum(burned)}</dd>
          </div>
        </dl>
        {isToday && remaining >= 300 && (
          <Button variant="secondary" icon={Sparkles} fullWidth onClick={() => setSuggestOpen(true)}>
            O que eu como? Faltam {fmtNum(remaining)} kcal
          </Button>
        )}
      </section>

      {/* 7. atalhos com os valores do dia */}
      <div className="grid-3">
        <WaterTile day={day} goal={waterGoalToday} onClick={scrollToWater} />
        <StatTile
          icon={Utensils}
          label="Comida"
          color="var(--food)"
          softColor="var(--food-soft)"
          value={`${fmtNum(food.kcal)} / ${fmtNum(profile.kcalGoal)} kcal`}
          progress={{ value: food.kcal, max: profile.kcalGoal }}
          onClick={() => navigate(`/comida${dayParam}`)}
          ariaLabel={`Comida: ${fmtNum(food.kcal)} de ${fmtNum(profile.kcalGoal)} kcal. Abrir Comida`}
        />
        <StatTile
          icon={Dumbbell}
          label="Treino"
          color="var(--workout)"
          softColor="var(--workout-soft)"
          value={workoutValue}
          progress={planned ? { value: Math.min(workouts.length, 1), max: 1 } : undefined}
          onClick={() => navigate(`/treino${dayParam}`)}
          ariaLabel={`Treino: ${workoutValue}. Abrir Treino`}
        />
      </div>

      {/* 8. água com registro rápido */}
      <div id={WATER_ID}>
        <WaterCard day={day} goal={waterGoalToday} bonus={isToday ? bonus : null} mascot={mascot?.enabled ? mascot.animate : null} />
      </div>

      {/* 9. check-in (some depois de respondido, como antes) */}
      {isToday && checkedIn === false && <CheckinCard />}

      {/* 10. rotina de hoje (só dados reais; vazia = some) */}
      {isToday && <RoutineToday profile={profile} planned={planned} mealsCount={new Set(meals.map((m) => m.type)).size} workoutsDone={workouts.length} waterGoal={waterGoalToday} onWater={scrollToWater} />}

      {/* atividade e passos (funções atuais) */}
      <div className="grid-2">
        <StatTile
          icon={Flame}
          label="Atividade"
          color="var(--fat)"
          softColor="var(--food-soft)"
          value={`${fmtNum(minutes)} min · ${fmtNum(burned)} kcal`}
          onClick={() => navigate(`/treino${dayParam}`)}
          ariaLabel={`Atividade: ${fmtNum(minutes)} minutos, ${fmtNum(burned)} kcal gastas`}
        />
        <StatTile
          icon={Footprints}
          label="Passos"
          color="var(--lilac)"
          softColor="var(--primary-soft)"
          value={steps ? fmtNum(steps) : 'Toque para registrar'}
          onClick={() => setStepsOpen(true)}
          ariaLabel={steps ? `Passos: ${fmtNum(steps)}. Editar` : 'Registrar passos'}
        />
      </div>

      {/* 11. próximos compromissos */}
      <UpcomingEvents />

      <MoreSheet open={menu} onClose={() => setMenu(false)} />
      {milestone && (
        <Celebration
          title={`${fmtNum(milestone)} dias seguidos!`}
          detail="Sua sequência está crescendo."
          icon={mascot?.enabled ? <Mascot state="conquista" size={96} animate={mascot.animate} decorative /> : undefined}
          onDone={() => setMilestone(null)}
        />
      )}
      <SuggestSheet open={suggestOpen} onClose={() => setSuggestOpen(false)} day={day} missing={missing} />
      <StepsSheet open={stepsOpen} onClose={() => setStepsOpen(false)} day={day} current={steps ?? null} />
    </div>
  );
}

/** Tile de água com a própria consulta: registrar água não re-renderiza o Início todo. */
function WaterTile({ day, goal, onClick }: { day: string; goal: number; onClick: () => void }) {
  const total = useLiveQuery(() => waterRepo.totalByDate(day), [day]) ?? 0;
  return (
    <StatTile
      icon={Droplet}
      label="Água"
      color="var(--water)"
      softColor="var(--water-soft)"
      value={`${liters(total)} / ${liters(goal)} L`}
      progress={{ value: total, max: goal }}
      onClick={onClick}
      ariaLabel={`Água: ${liters(total)} de ${liters(goal)} litros. Ir para o registro de água`}
    />
  );
}

interface RoutineItem {
  key: string;
  time?: string;
  sort: number;
  icon: LucideIcon;
  color: string;
  title: string;
  subtitle?: string;
  done?: boolean;
  onClick?: () => void;
  /** Ação real à direita (checkbox do compromisso, iniciar treino). */
  trailing?: React.ReactNode;
}

/** "Rotina de hoje": água, refeições, treino planejado, blocos da rotina semanal e compromissos de hoje. */
function RoutineToday({
  profile, planned, mealsCount, workoutsDone, waterGoal, onWater
}: {
  profile: Profile;
  planned: Template | null | undefined;
  mealsCount: number;
  workoutsDone: number;
  waterGoal: number;
  onWater: () => void;
}) {
  const navigate = useNavigate();
  const day = today();
  const water = useLiveQuery(() => waterRepo.totalByDate(day), [day]) ?? 0;
  const blocks = useLiveQuery(() => routineRepo.byWeekday(new Date().getDay()), []) ?? [];
  const from = startOfDay(new Date());
  const events = useLiveQuery(() => eventRepo.occurrences(from, addDays(from, 1)), [from.getTime()]) ?? [];

  const items: RoutineItem[] = [];
  if (waterGoal > 0) {
    items.push({
      key: 'agua', sort: -3, icon: Droplet, color: 'var(--water)', title: 'Beber água',
      subtitle: `${fmtNum(water)} / ${fmtNum(waterGoal)} ml`, done: water >= waterGoal, onClick: onWater
    });
  }
  items.push({
    key: 'refeicoes', sort: -2, icon: Utensils, color: 'var(--food)', title: 'Refeições',
    subtitle: `${fmtNum(mealsCount)} de 4 registradas`, done: mealsCount >= 4, onClick: () => navigate('/comida')
  });
  if (planned) {
    const wt = profile.settings.workoutReminderTime ?? undefined;
    items.push({
      key: 'treino', time: wt, sort: wt ? minutesOf(wt) : -1, icon: Dumbbell, color: 'var(--workout)',
      title: `Treino — ${planned.name}`,
      subtitle: `${fmtNum(planned.exercises.length)} exercícios · ~${fmtNum(estimateMinutes(planned))} min`,
      done: workoutsDone > 0,
      onClick: () => navigate('/treino'),
      trailing:
        workoutsDone === 0 && planned.exercises.length > 0 ? (
          <IconButton icon={Play} label={`Iniciar ${planned.name}`} variant="primary" iconSize={18} onClick={() => navigate(`/treino/sessao/${planned.id}`)} />
        ) : undefined
    });
  }
  for (const b of blocks) {
    items.push({
      key: `b-${b.id}`, time: b.startTime, sort: minutesOf(b.startTime), icon: CalendarClock, color: routineColor(b.type),
      title: b.title || ROUTINE_LABEL[b.type], subtitle: `${b.startTime} – ${b.endTime}`, onClick: () => navigate('/rotina')
    });
  }
  for (const o of events) {
    items.push({
      key: `e-${o.event.id}-${o.at.getTime()}`, time: o.event.allDay ? undefined : fmtHour(o.at),
      sort: o.event.allDay ? -0.5 : o.at.getHours() * 60 + o.at.getMinutes(),
      icon: CalendarDays, color: 'var(--lilac)', title: o.event.title, subtitle: o.event.allDay ? 'Dia todo' : 'Compromisso',
      done: o.event.done, onClick: () => navigate(`/agenda/${o.event.id}`),
      trailing: <EventCheck o={o} />
    });
  }
  items.sort((a, b) => a.sort - b.sort);
  const doneCount = items.filter((i) => i.done).length;

  return (
    <section className="card" aria-label="Rotina de hoje" style={{ paddingTop: 12, paddingBottom: 8 }}>
      <SectionHeader title="Rotina de hoje" aside={<span className="label num">{fmtNum(doneCount)} de {fmtNum(items.length)}</span>} />
      <div>
        {items.map((i) => (
          <ListRow
            key={i.key}
            onClick={i.onClick}
            leading={<IconBadge icon={i.icon} color={i.color} bg="var(--surface-2)" />}
            title={<span style={{ textDecoration: i.done ? 'line-through' : undefined, color: i.done ? 'var(--text-2)' : undefined }}>{i.title}</span>}
            subtitle={i.time ? `${i.time} · ${i.subtitle ?? ''}` : i.subtitle}
            trailing={
              i.trailing ??
              (i.done ? (
                <CheckCircle2 size={22} color="var(--success)" aria-label="Feito" />
              ) : (
                <Circle size={22} color="var(--text-3)" aria-label="Pendente" />
              ))
            }
          />
        ))}
      </div>
    </section>
  );
}

/** Concluir compromisso de verdade (mesmo fluxo da Agenda: cancela ou reagenda o lembrete). */
function EventCheck({ o }: { o: Occurrence }) {
  const e = o.event;
  return (
    <Checkbox
      checked={e.done}
      label={e.done ? `${e.title}: marcar como pendente` : `${e.title}: marcar como concluído`}
      onChange={async (done) => {
        await eventRepo.update(e.id, { done });
        if (done) await cancelEvent(e.id);
        else await scheduleEvent({ ...e, done: false });
      }}
    />
  );
}

/** Até 3 próximos compromissos depois de hoje (os de hoje já estão na rotina). */
function UpcomingEvents() {
  const navigate = useNavigate();
  const list = useLiveQuery(async () => {
    const all = await eventRepo.upcoming(12);
    return all.filter((o) => !isSameDay(o.at, new Date())).slice(0, 3);
  }, []);
  if (!list?.length) return null;
  return (
    <section className="card" aria-label="Próximos compromissos" style={{ paddingTop: 12, paddingBottom: 8 }}>
      <SectionHeader title="Próximos compromissos" linkLabel="Ver agenda" onLink={() => navigate('/agenda')} />
      {list.map((o) => (
        <ListRow
          key={o.event.id + o.at.toISOString()}
          onClick={() => navigate(`/agenda/${o.event.id}`)}
          leading={
            <span className={styles.when}>
              <span>{capitalize(fmtDayHeader(o.at).split(',')[0])}</span>
              <b>{o.at.getDate()}</b>
            </span>
          }
          title={o.event.title}
          subtitle={o.event.allDay ? 'Dia todo' : fmtHour(o.at)}
        />
      ))}
    </section>
  );
}

const MENU: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/assistente', label: 'Assistente', icon: Sparkles },
  { to: '/habitos', label: 'Hábitos', icon: ListChecks },
  { to: '/desafios', label: 'Desafios', icon: Trophy },
  { to: '/retrospectiva', label: 'Retrospectiva do mês', icon: Gift },
  { to: '/atalhos', label: 'Atalhos', icon: Smartphone },
  { to: '/rotina', label: 'Rotina semanal', icon: CalendarClock },
  { to: '/marmitas', label: 'Marmitas e compras', icon: ChefHat },
  { to: '/progresso', label: 'Progresso', icon: BarChart3 },
  { to: '/perfil', label: 'Perfil', icon: User },
  { to: '/configuracoes', label: 'Configurações', icon: Settings }
];

/** Menu "…": atalhos + estado do sync (que é automático; aqui só dá para forçar). */
function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const s = useSyncStatus();
  const syncLabel = s.error
    ? 'Erro ao sincronizar'
    : s.syncing
      ? 'Sincronizando…'
      : s.pending > 0
        ? `${fmtNum(s.pending)} ${s.pending === 1 ? 'alteração pendente' : 'alterações pendentes'}`
        : 'Sincronizado';
  return (
    <Sheet open={open} onClose={onClose} title="Mais">
      <div className="list">
        {MENU.map(({ to, label, icon: Icon }) => (
          <button
            key={to}
            className="list-item"
            onClick={() => {
              onClose();
              setTimeout(() => navigate(to), 0);
            }}
          >
            <IconBadge icon={Icon} /> <span className="body-lg">{label}</span>
          </button>
        ))}
        {s.enabled && (
          <button className="list-item" disabled={!s.online || s.syncing} onClick={() => void engine.sync().catch(() => undefined)}>
            <RefreshCw size={20} color="var(--text-2)" className={s.syncing ? 'spin' : ''} aria-hidden />
            <span className="grow">
              <span className="body-lg" style={{ display: 'block' }}>{s.online ? syncLabel : `Offline · ${syncLabel.toLowerCase()}`}</span>
              <span className="label">{s.error ?? 'Toque para sincronizar agora'}</span>
            </span>
          </button>
        )}
      </div>
    </Sheet>
  );
}

function StepsSheet({ open, onClose, day, current }: { open: boolean; onClose: () => void; day: string; current: number | null }) {
  const [v, setV] = useState<number | null>(current);
  useEffect(() => {
    if (open) setV(current);
  }, [open, current]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Passos do dia"
      footer={
        <button
          className="btn-primary"
          onClick={async () => {
            await health.setSteps(day, v);
            onClose();
          }}
        >
          Salvar
        </button>
      }
    >
      <div className="form-stack">
        <FormField label="Passos" hint="Digite o número do seu relógio ou do app do celular. A web não tem acesso ao Health Connect.">
          <NumberInput integer value={v} onChange={setV} autoFocus />
        </FormField>
      </div>
    </Sheet>
  );
}
