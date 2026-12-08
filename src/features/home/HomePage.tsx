import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3, CalendarClock, ChefHat, ChevronRight, Dumbbell, MoreHorizontal, RefreshCw, Settings, Sparkles, User, type LucideIcon
} from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { FormField, NumberInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { CalorieRing } from '../../components/ui/CalorieRing';
import { MacroBars } from '../../components/ui/MacroBars';
import { useUndoToast } from '../../components/ui/UndoToast';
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
import { waterRepo } from '../../repos/waterRepo';
import { templateRepo, workoutRepo, workoutTotals } from '../../repos/workoutRepo';
import { health } from '../../services/health';
import { engine } from '../../sync';
import { useSyncStatus } from '../../sync/useSyncStatus';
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
  const undoToast = useUndoToast();
  const [params, setParams] = useSearchParams();
  const [day, date, setDay] = useDay();
  const [menu, setMenu] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const isToday = day === today();
  const dayParam = isToday ? '' : `?dia=${day}`;

  // atalho do manifest: /?agua=250 (uma vez por navegação, mesmo com o StrictMode rodando o efeito 2x)
  const location = useLocation();
  const handledKey = useRef<string | null>(null);
  useEffect(() => {
    const ml = Number(params.get('agua'));
    if (!ml || handledKey.current === location.key) return;
    handledKey.current = location.key;
    setParams((p) => {
      const n = new URLSearchParams(p);
      n.delete('agua');
      return n;
    }, { replace: true });
    void waterRepo.add(ml).then((e) => undoToast.show(`+${fmtNum(ml)} ml de água`, () => waterRepo.remove(e.id)));
  }, [params, setParams, undoToast, location.key]);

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

      <WaterCard day={day} goal={profile.waterGoalMl} />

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
      <SuggestSheet open={suggestOpen} onClose={() => setSuggestOpen(false)} day={day} missing={missing} />
      <StepsSheet open={stepsOpen} onClose={() => setStepsOpen(false)} day={day} current={steps ?? null} />
    </div>
  );
}

const MENU: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/assistente', label: 'Assistente', icon: Sparkles },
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
