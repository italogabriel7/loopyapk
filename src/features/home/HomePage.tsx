import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays } from 'date-fns';
import {
  BarChart3, CalendarClock, CalendarDays, ChefHat, Dumbbell, Flame, Footprints, MoreHorizontal, Pin, User, UtensilsCrossed
} from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { DayStrip } from '../../components/DayStrip';
import { FormField, NumberInput } from '../../components/FormField';
import { PhotoStrip } from '../../components/PhotoPicker';
import { RingProgress } from '../../components/RingProgress';
import { Sheet } from '../../components/Sheet';
import { StatCard } from '../../components/StatCard';
import { useToast } from '../../components/Toast';
import { WeekBarChart } from '../../components/WeekBarChart';
import type { Profile } from '../../db/types';
import { dayBalance, macroGoals, sumNutrients } from '../../domain/calories';
import { capitalize, fmtDayHeader, fmtLong, fmtNum, toDay, today, WEEKDAY_SHORT, weekOf } from '../../domain/dates';
import { useDay } from '../../hooks/useDay';
import { useProfile } from '../../hooks/useProfile';
import { eventRepo } from '../../repos/eventRepo';
import { mealRepo, mealTotals, MEAL_LABEL } from '../../repos/mealRepo';
import { noteRepo } from '../../repos/noteRepo';
import { ROUTINE_LABEL, routineColor, routineRepo } from '../../repos/routineRepo';
import { waterRepo } from '../../repos/waterRepo';
import { workoutRepo, workoutTotals } from '../../repos/workoutRepo';
import { health, STEPS_GOAL } from '../../services/health';
import { fmtHour } from '../agenda/AgendaPage';
import { MacroBar } from '../food/FoodPage';
import { NoteCard } from '../notes/NotesPage';
import { WaterCard } from '../water/WaterCard';
import { QuickActions } from './QuickActions';
import { SyncBadge } from './SyncBadge';
import styles from './HomePage.module.css';

export default function HomePage() {
  const profile = useProfile();
  if (!profile) return null;
  return <Dashboard profile={profile} />;
}

function Dashboard({ profile }: { profile: Profile }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [day, date, setDay] = useDay();
  const [menu, setMenu] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);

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
    void waterRepo.add(ml).then((e) => toast.show(`+${ml} ml de água`, { undo: () => waterRepo.remove(e.id) }));
  }, [params, setParams, toast, location.key]);

  const week = weekOf(date);
  const meals = useLiveQuery(() => mealRepo.byDate(day), [day]) ?? [];
  const workouts = useLiveQuery(() => workoutRepo.byDate(day), [day]) ?? [];
  const weekKcal =
    useLiveQuery(async () => {
      const list = await mealRepo.between(toDay(week[0]), toDay(week[6]));
      return week.map((d) => list.filter((m) => m.date === toDay(d)).reduce((s, m) => s + mealTotals(m).kcal, 0));
    }, [toDay(week[0])]) ?? Array(7).fill(0);
  const upcoming = useLiveQuery(() => eventRepo.upcoming(3), []) ?? [];
  const routine = useLiveQuery(() => routineRepo.nowAndNext(), []);
  const pinned = useLiveQuery(() => noteRepo.pinned(3), []) ?? [];
  const lastMeal = useLiveQuery(() => mealRepo.last(), []);
  const steps = useLiveQuery(() => health.getSteps(day), [day]);

  const food = sumNutrients(meals.map(mealTotals));
  const burned = workouts.reduce((s, w) => s + workoutTotals(w).kcal, 0);
  const minutes = workouts.reduce((s, w) => s + workoutTotals(w).minutes, 0);
  const bal = dayBalance(food.kcal, burned, profile.kcalGoal);
  const macros = macroGoals(profile.kcalGoal);
  const firstName = profile.name.split(' ')[0];

  return (
    <div className="screen stack">
      <header className={styles.header}>
        <div className="grow">
          <h1 className="display ellipsis">Olá, {firstName}!</h1>
          <p className="label">{capitalize(fmtLong(new Date()))}</p>
        </div>
        <SyncBadge />
        <button className="icon-btn" aria-label="Mais opções" onClick={() => setMenu(true)}>
          <MoreHorizontal size={24} />
        </button>
        <Avatar name={profile.name} photo={profile.photo} />
      </header>

      <DayStrip selected={date} onSelect={setDay} />
      <QuickActions day={day} />

      {/* 1. Calorias */}
      <section className="card stack" aria-label="Calorias">
        <div className="row" style={{ gap: 16 }}>
          <RingProgress
            size="lg"
            progress={profile.kcalGoal ? food.kcal / profile.kcalGoal : 0}
            color="var(--calories)"
            ariaLabel={`${fmtNum(food.kcal)} de ${fmtNum(profile.kcalGoal)} kcal`}
            label={
              <div>
                <div className="title-lg num">{fmtNum(food.kcal)}</div>
                <div className="label">de {fmtNum(profile.kcalGoal)}</div>
              </div>
            }
          />
          <div className="grow stack" style={{ gap: 8 }}>
            <Stat icon={<UtensilsCrossed size={14} color="var(--calories)" />} label="Consumido" value={`${fmtNum(bal.consumed)} kcal`} />
            <Stat icon={<Flame size={14} color="var(--burned)" />} label="Gasto" value={`${fmtNum(bal.burned)} kcal`} />
            <Stat
              icon={<span style={{ width: 14, height: 14, borderRadius: 7, background: bal.remaining < 0 ? 'var(--danger)' : 'var(--accent)' }} />}
              label={bal.remaining < 0 ? 'Acima da meta' : 'Restante'}
              value={`${fmtNum(Math.abs(bal.remaining))} kcal`}
            />
          </div>
        </div>
        <div className="grid-3">
          <MacroBar label="Proteína" value={food.protein} goal={macros.protein} color="var(--burned)" />
          <MacroBar label="Carbo" value={food.carb} goal={macros.carb} color="var(--accent)" />
          <MacroBar label="Gordura" value={food.fat} goal={macros.fat} color="var(--calories)" />
        </div>
      </section>

      {/* 2. Água */}
      <WaterCard day={day} goal={profile.waterGoalMl} />

      <div className="grid-2">
        {/* 3. Treino do dia */}
        <StatCard
          title="Treino"
          icon={Dumbbell}
          iconColor="var(--burned)"
          value={`${fmtNum(minutes)} min`}
          subtitle={`${fmtNum(burned)} kcal gastas`}
          onClick={() => navigate(day === today() ? '/treino' : `/treino?dia=${day}`)}
        />
        {/* Passos (manual: Health Connect não existe na web) */}
        <StatCard
          title="Passos"
          icon={Footprints}
          iconColor="var(--steps)"
          value={steps != null ? fmtNum(steps) : '—'}
          subtitle={steps != null ? `${Math.round((steps / STEPS_GOAL) * 100)}% de ${fmtNum(STEPS_GOAL)}` : 'Toque para registrar'}
          onClick={() => setStepsOpen(true)}
        />
      </div>

      {/* 4. Semana */}
      <section className="card stack" aria-label="Calorias da semana">
        <div className="row-between">
          <span className="label">Calorias na semana</span>
          <span className="label num">média {fmtNum(weekKcal.reduce((a: number, b: number) => a + b, 0) / 7)} kcal</span>
        </div>
        <WeekBarChart
          values={weekKcal}
          labels={week.map((d) => WEEKDAY_SHORT[d.getDay()].slice(0, 1))}
          highlightIndex={week.findIndex((d) => toDay(d) === day)}
          max={profile.kcalGoal}
          onSelect={(i) => setDay(week[i])}
        />
      </section>

      {/* 5. Próximos compromissos */}
      <section className="card stack" style={{ gap: 4 }} aria-label="Próximos compromissos">
        <div className="row-between">
          <span className="label row"><CalendarDays size={14} /> Próximos compromissos</span>
          <button className="link-btn" onClick={() => navigate('/agenda')}>Ver agenda</button>
        </div>
        {upcoming.length === 0 ? (
          <button className="list-item muted" onClick={() => navigate('/agenda/novo')}>Nada marcado. <span className="text-accent">+ Novo compromisso</span></button>
        ) : (
          <div className="list">
            {upcoming.map((o) => (
              <button key={o.event.id + o.at.toISOString()} className="list-item" onClick={() => navigate(`/agenda/${o.event.id}`)}>
                <span style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, background: o.event.color ?? 'var(--accent)' }} />
                <span className="grow body-lg ellipsis">{o.event.title}</span>
                <span className="label num">
                  {toDay(o.at) === today() ? '' : toDay(o.at) === toDay(addDays(new Date(), 1)) ? 'amanhã ' : `${fmtDayHeader(o.at)} `}
                  {o.event.allDay ? 'dia todo' : fmtHour(o.at)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 6. Rotina de hoje */}
      <section className="card stack" style={{ gap: 4 }} aria-label="Rotina de hoje">
        <div className="row-between">
          <span className="label row"><CalendarClock size={14} /> Rotina de hoje</span>
          <button className="link-btn" onClick={() => navigate('/rotina')}>Ver rotina</button>
        </div>
        {!routine?.current && !routine?.next ? (
          <button className="list-item muted" onClick={() => navigate('/rotina')}>Sem blocos agora. <span className="text-accent">+ Montar rotina</span></button>
        ) : (
          <div className="list">
            {[
              { tag: 'Agora', b: routine.current },
              { tag: 'Depois', b: routine.next }
            ]
              .filter((x) => x.b)
              .map(({ tag, b }) => (
                <div key={tag} className="list-item">
                  <span style={{ width: 10, height: 10, borderRadius: 5, background: routineColor(b!.type) }} />
                  <span className="grow">
                    <span className="label">{tag}</span>
                    <span className="body-lg ellipsis" style={{ display: 'block' }}>{b!.title || ROUTINE_LABEL[b!.type]}</span>
                  </span>
                  <span className="label num">{b!.startTime}–{b!.endTime}</span>
                </div>
              ))}
          </div>
        )}
      </section>

      {/* 7. Notas fixadas */}
      <section className="stack" style={{ gap: 8 }} aria-label="Notas fixadas">
        <div className="row-between">
          <span className="label row"><Pin size={14} /> Notas fixadas</span>
          <button className="link-btn" onClick={() => navigate('/notas')}>Ver notas</button>
        </div>
        {pinned.length === 0 ? (
          <button className="card list-item muted" style={{ padding: '8px 16px' }} onClick={() => navigate('/notas/nova')}>
            Nenhuma nota fixada. <span className="text-accent">+ Nova nota</span>
          </button>
        ) : (
          <div className="scroll-x">
            {pinned.map((n) => (
              <div key={n.id} style={{ width: 170, flex: 'none' }}>
                <NoteCard note={n} onOpen={() => navigate(`/notas/${n.id}`)} />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 8. Última refeição */}
      <section className="card stack" style={{ gap: 8 }} aria-label="Última refeição">
        <span className="label row"><UtensilsCrossed size={14} /> Última refeição</span>
        {lastMeal ? (
          <button style={{ textAlign: 'left', color: 'var(--text)' }} onClick={() => navigate(lastMeal.date === today() ? '/comida' : `/comida?dia=${lastMeal.date}`)}>
            <div className="row-between">
              <span className="title-md">{MEAL_LABEL[lastMeal.type]}</span>
              <span className="body num" style={{ color: 'var(--calories)' }}>{fmtNum(mealTotals(lastMeal).kcal)} kcal</span>
            </div>
            <p className="label">
              {lastMeal.date === today() ? 'Hoje' : capitalize(fmtDayHeader(new Date(lastMeal.date + 'T12:00')))} às {lastMeal.time} · {lastMeal.items.map((i) => i.name).join(', ')}
            </p>
          </button>
        ) : (
          <button className="list-item muted" onClick={() => navigate('/comida?novo=1')}>Nenhuma refeição registrada. <span className="text-accent">+ Registrar</span></button>
        )}
        {lastMeal && <PhotoStrip photos={lastMeal.photos} size={72} />}
      </section>

      <Sheet open={menu} onClose={() => setMenu(false)} title="Mais">
        <div className="list">
          {[
            { to: '/rotina', label: 'Rotina semanal', icon: CalendarClock },
            { to: '/marmitas', label: 'Marmitas e compras', icon: ChefHat },
            { to: '/progresso', label: 'Progresso', icon: BarChart3 },
            { to: '/perfil', label: 'Perfil', icon: User }
          ].map(({ to, label, icon: Icon }) => (
            <button
              key={to}
              className="list-item"
              onClick={() => {
                setMenu(false);
                setTimeout(() => navigate(to), 0);
              }}
            >
              <Icon size={20} color="var(--accent)" /> <span className="body-lg">{label}</span>
            </button>
          ))}
        </div>
      </Sheet>

      <StepsSheet open={stepsOpen} onClose={() => setStepsOpen(false)} day={day} current={steps ?? null} />
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="row-between">
      <span className="row label" style={{ gap: 6 }}>{icon} {label}</span>
      <span className="body num" style={{ fontWeight: 600 }}>{value}</span>
    </div>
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
