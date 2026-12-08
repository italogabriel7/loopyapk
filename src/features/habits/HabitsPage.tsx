import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Check, ListChecks, Pencil, Plus } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { FormField, TextInput } from '../../components/FormField';
import { Pomodoro } from '../../components/habits/Pomodoro';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import type { Habit, ISODate } from '../../db/types';
import { fmtNum, fmtShort, parseDay, shiftDay, today } from '../../domain/dates';
import { cellOpacity, HABIT_COLORS, yearGrid } from '../../domain/habits';
import { currentStreak } from '../../domain/streak';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { habitRepo } from '../../repos/habitRepo';
import styles from './HabitsPage.module.css';

const CELL = 10;
const GAP = 3;

/** /habitos — hábitos do dia, grade anual e pomodoro. */
export default function HabitsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const day = today();
  const habits = useLiveQuery(() => habitRepo.active(), []);
  const logs = useLiveQuery(() => habitRepo.logsBetween(shiftDay(day, -400), day), [day]);
  const [editing, setEditing] = useState<Habit | 'novo' | null>(null);

  const byHabit = useMemo(() => {
    const m = new Map<string, Set<ISODate>>();
    for (const l of logs ?? []) m.set(l.habitId, (m.get(l.habitId) ?? new Set()).add(l.date));
    return m;
  }, [logs]);
  const perDay = useMemo(() => {
    const active = new Set((habits ?? []).map((h) => h.id));
    const m = new Map<ISODate, number>();
    for (const l of logs ?? []) if (active.has(l.habitId)) m.set(l.date, (m.get(l.date) ?? 0) + 1);
    return m;
  }, [logs, habits]);

  if (!habits) return null;

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className="display">Hábitos</h1>
        <button className="icon-btn" aria-label="Novo hábito" onClick={() => setEditing('novo')}>
          <Plus size={22} aria-hidden />
        </button>
      </header>

      {habits.length === 0 ? (
        <EmptyState icon={ListChecks} text="Crie hábitos como “Creatina”, “Ler” ou “Estudar 1h” e marque todo dia." actionLabel="Novo hábito" onAction={() => setEditing('novo')} />
      ) : (
        <>
          <section className="card" style={{ paddingTop: 4, paddingBottom: 4 }} aria-label="Hoje">
            <ul className={styles.list}>
              {habits.map((h) => {
                const days = byHabit.get(h.id) ?? new Set<ISODate>();
                const done = days.has(day);
                const streak = currentStreak(days, day);
                return (
                  <li key={h.id} className={styles.item}>
                    <button
                      className={styles.check}
                      style={{ borderColor: h.color, background: done ? h.color : 'transparent' }}
                      role="checkbox"
                      aria-checked={done}
                      aria-label={`${h.name}: ${done ? 'feito hoje' : 'não feito hoje'}`}
                      onClick={() => void habitRepo.toggle(h.id, day)}
                    >
                      {done && <Check size={20} color="var(--accent-ink)" strokeWidth={3} aria-hidden />}
                    </button>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className={`${styles.name} ellipsis`}>{h.name}</span>
                      <span className="label">{streak ? `${fmtNum(streak)} ${streak === 1 ? 'dia seguido' : 'dias seguidos'}` : 'Comece hoje'}</span>
                    </span>
                    <button className="icon-btn" aria-label={`Editar ${h.name}`} onClick={() => setEditing(h)}>
                      <Pencil size={18} aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="card stack" style={{ gap: 10 }} aria-label="Último ano">
            <div className="row-between">
              <h2 className="title-md">Último ano</h2>
              <span className="label">{fmtNum([...perDay.keys()].filter((d) => d > shiftDay(day, -365)).length)} dias com hábito</span>
            </div>
            <YearGrid end={day} perDay={perDay} total={habits.length} />
          </section>
        </>
      )}

      <Pomodoro
        habits={habits}
        onFocusDone={(id) => {
          const h = habits.find((x) => x.id === id);
          if (h) void habitRepo.toggle(h.id, today(), true).then(() => toast.show(`Foco concluído: ${h.name} marcado hoje`));
          else toast.show('Foco concluído. Pausa de 5 min.');
        }}
      />

      <HabitSheet habit={editing} onClose={() => setEditing(null)} />
    </main>
  );
}

/**
 * 53 × 7 quadrados de 10 px num único SVG (desenha uma vez; rolar só move a imagem).
 * Começa rolada até o fim (semana atual).
 */
const YearGrid = memo(function YearGrid({ end, perDay, total }: { end: ISODate; perDay: Map<ISODate, number>; total: number }) {
  const cols = useMemo(() => yearGrid(parseDay(end)), [end]);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);
  const w = cols.length * (CELL + GAP) - GAP;
  const h = 7 * (CELL + GAP) - GAP;
  const done = [...perDay.values()].length;
  return (
    <div ref={scroller} className={styles.gridScroll}>
      <svg width={w} height={h} role="img" aria-label={`Grade do último ano: ${fmtNum(done)} dias com pelo menos um hábito`}>
        {cols.map((col, x) =>
          col.map((d, y) => {
            if (!d) return null;
            const n = perDay.get(d) ?? 0;
            const op = cellOpacity(n, total);
            return (
              <rect key={d} x={x * (CELL + GAP)} y={y * (CELL + GAP)} width={CELL} height={CELL} rx={2} fill={op ? 'var(--accent)' : 'var(--surface-2)'} fillOpacity={op || 1}>
                <title>{`${fmtShort(parseDay(d))}: ${n}`}</title>
              </rect>
            );
          })
        )}
      </svg>
    </div>
  );
});

function HabitSheet({ habit, onClose }: { habit: Habit | 'novo' | null; onClose: () => void }) {
  const undoDelete = useUndoDelete();
  const [name, setName] = useState('');
  const [color, setColor] = useState(HABIT_COLORS[0]);
  const isNew = habit === 'novo';
  useEffect(() => {
    if (!habit) return;
    setName(isNew ? '' : habit.name);
    setColor(isNew ? HABIT_COLORS[0] : habit.color);
  }, [habit, isNew]);

  const save = async () => {
    const n = name.trim();
    if (!n) return;
    if (isNew) await habitRepo.create({ name: n, color, archived: false });
    else if (habit) await habitRepo.update(habit.id, { name: n, color });
    onClose();
  };

  return (
    <Sheet
      open={!!habit}
      onClose={onClose}
      title={isNew ? 'Novo hábito' : 'Editar hábito'}
      footer={
        <button className="btn-primary" disabled={!name.trim()} onClick={() => void save()}>
          Salvar
        </button>
      }
    >
      <div className="form-stack">
        <FormField label="Nome">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Creatina" maxLength={80} autoFocus />
        </FormField>
        <div className="row" role="radiogroup" aria-label="Cor" style={{ gap: 10 }}>
          {HABIT_COLORS.map((c) => (
            <button
              key={c}
              role="radio"
              aria-checked={c === color}
              aria-label={`Cor ${HABIT_COLORS.indexOf(c) + 1}`}
              className={styles.swatch}
              style={{ background: c, outline: c === color ? '3px solid var(--text)' : 'none' }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
        {!isNew && habit && (
          <div className="row">
            <button
              className="btn-ghost"
              style={{ flex: 1 }}
              onClick={async () => {
                await habitRepo.update(habit.id, { archived: true });
                onClose();
              }}
            >
              Arquivar
            </button>
            <button
              className="btn-ghost text-danger"
              style={{ flex: 1 }}
              onClick={async () => {
                onClose();
                await undoDelete(habitRepo, habit.id, 'Hábito excluído');
              }}
            >
              Excluir
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
