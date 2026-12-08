import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3, CalendarClock, ChefHat, ChevronRight, Dumbbell, Flame, Gift, ListChecks, MoreHorizontal, RefreshCw, Settings, Smartphone, Sparkles, Trophy, User, type LucideIcon
} from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { FormField, NumberInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { CalorieRing } from '../../components/ui/CalorieRing';
import { MacroBars } from '../../components/ui/MacroBars';
import { Mascot } from '../../components/brand/Mascot';
import { moodToState } from '../../components/brand/mascotAssets';
import { Celebration } from '../../components/ui/Celebration';
import { WeekStrip } from '../../components/ui/WeekStrip';
import type { Profile } from '../../db/types';
import { macroGoals, sumNutrients } from '../../domain/calories';
import { firstName, fmtNum, fmtWeekdayDate, today } from '../../domain/dates';
import { estimateMinutes, hasWeeklyPlan, plannedTemplate } from '../../domain/weeklyPlan';
import { useDay } from '../../hooks/useDay';
import { useDaysWithData } from '../../hooks/useDaysWithData';
import { useProfile } from '../../hooks/useProfile';
import { eventRepo } from '../../repos/eventRepo';
import { mealRepo, mealTotals } from '../../repos/mealRepo';
import { templateRepo, workoutRepo, workoutTotals } from '../../repos/workoutRepo';
import { health } from '../../services/health';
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
  const next = useLiveQuery(async () => {
    const [o] = await eventRepo.upcoming(1);
    return o && o.at.getTime() - Date.now() <= 24 * 3600_000 ? o : null;
  }, []);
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

  return (
    <div className="screen stack">
      <header className={styles.header}>
        <div className="grow">
          <h1 className="display ellipsis">Olá, {firstName(profile.name)}</h1>
          <p className={styles.date}>{fmtWeekdayDate(new Date())}</p>
        </div>
        <button className="icon-btn" aria-label="Mais opções" onClick={() => setMenu(true)}>
          <MoreHorizontal size={22} aria-hidden />
        </button>
        <Avatar name={firstName(profile.name)} photo={profile.photo} />
      </header>

      <WeekStrip selected={date} onSelect={setDay} daysWithData={marked} />

      {/* Calorias */}
      <section className="card stack" style={{ gap: 18 }} aria-label="Calorias">
        {mascot?.enabled && isToday && (
          <div className={styles.mascot}>
            {mascot.bubble && <span className={styles.bubble} role="status">{mascot.bubble}</span>}
            <Mascot state={moodToState(mascot.mood)} size={64} animate={mascot.animate} />
          </div>
        )}
        <div className="row" style={{ gap: 20 }}>
          <CalorieRing consumed={food.kcal} goal={profile.kcalGoal} burned={burned} />
          <dl className={styles.kv}>
            <div><dt>Meta</dt><dd>{fmtNum(profile.kcalGoal)}</dd></div>
            <div><dt>Consumido</dt><dd>{fmtNum(food.kcal)}</dd></div>
            <div><dt>Treino</dt><dd style={{ color: 'var(--water)' }}>+{fmtNum(burned)}</dd></div>
          </dl>
        </div>
        <MacroBars variant="bars" protein={food.protein} carbs={food.carb} fat={food.fat} goals={{ protein: goals.protein, carbs: goals.carb, fat: goals.fat }} />
        {isToday && remaining >= 300 && (
          <button className="btn-ghost" onClick={() => setSuggestOpen(true)}>
            <Sparkles size={18} aria-hidden /> O que eu como? Faltam {fmtNum(remaining)} kcal
          </button>
        )}
      </section>

      {isToday && streak > 0 && (
        <p className={styles.streak}>
          <Flame size={18} color="var(--fat)" aria-hidden /> {streak === 1 ? '1 dia seguido' : `${fmtNum(streak)} dias seguidos`} com meta batida
        </p>
      )}

      {isToday && checkedIn === false && <CheckinCard />}

      <WaterCard day={day} goal={waterGoalToday} bonus={isToday ? bonus : null} />

      {/* Treino do dia */}
      <section className={`card ${styles.workout}`} aria-label={isToday ? 'Treino de hoje' : 'Treino do dia'}>
        <button className={styles.workoutMain} onClick={() => navigate(`/treino${dayParam}`)}>
          <span className={styles.workoutIcon} aria-hidden>
            <Dumbbell size={24} color="var(--accent)" />
          </span>
          <span className="grow" style={{ minWidth: 0 }}>
            <span className={styles.small}>{isToday ? 'Treino de hoje' : 'Treino do dia'}</span>
            <span className={`${styles.workoutName} ellipsis`}>
              {planned ? planned.name : hasWeeklyPlan(profile) ? 'Dia de descanso' : 'Escolher treino'}
            </span>
          </span>
        </button>
        {planned ? (
          <button
            className={styles.start}
            disabled={!planned.exercises.length}
            onClick={() => navigate(`/treino/sessao/${planned.id}`)}
            aria-label={`Iniciar ${planned.name}, cerca de ${estimateMinutes(planned)} minutos`}
          >
            Iniciar
          </button>
        ) : (
          <ChevronRight size={20} color="var(--text-muted)" aria-hidden />
        )}
      </section>

      <div className="grid-2">
        <button className={`card ${styles.tile}`} onClick={() => navigate(`/treino${dayParam}`)}>
          <span className={styles.small}>Atividade</span>
          <span className={styles.stat}>
            {fmtNum(minutes)} <span className={styles.unit}>min</span>
          </span>
          <span className={styles.small}>{fmtNum(burned)} kcal gastas</span>
        </button>
        <button className={`card ${styles.tile}`} onClick={() => setStepsOpen(true)}>
          <span className={styles.small}>Passos</span>
          <span className={styles.stat}>{fmtNum(steps ?? 0)}</span>
          <span className={styles.small}>{steps ? 'Toque para editar' : 'Toque para registrar'}</span>
        </button>
      </div>

      {next && (
        <button className={`card ${styles.next}`} onClick={() => navigate(`/agenda/${next.event.id}`)}>
          <span className={styles.nextTime}>{next.event.allDay ? 'Dia todo' : fmtHour(next.at)}</span>
          <span className="grow" style={{ minWidth: 0 }}>
            <span className={styles.small}>Próximo compromisso</span>
            <span className={`${styles.nextTitle} ellipsis`}>{next.event.title}</span>
          </span>
          <ChevronRight size={20} color="var(--text-muted)" aria-hidden />
        </button>
      )}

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
            <Icon size={20} color="var(--accent)" aria-hidden /> <span className="body-lg">{label}</span>
          </button>
        ))}
        {s.enabled && (
          <button className="list-item" disabled={!s.online || s.syncing} onClick={() => void engine.sync().catch(() => undefined)}>
            <RefreshCw size={20} color="var(--text-muted)" className={s.syncing ? 'spin' : ''} aria-hidden />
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
