import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Copy, Plus, RotateCcw } from 'lucide-react';
import { MacroBars } from '../../components/ui/MacroBars';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { SwipeToDelete } from '../../components/ui/SwipeToDelete';
import { useUndoToast } from '../../components/ui/UndoToast';
import { WeekStrip } from '../../components/ui/WeekStrip';
import { useToast } from '../../components/Toast';
import type { Meal, MealItem, MealType } from '../../db/types';
import { macroGoals, sumNutrients } from '../../domain/calories';
import { fmtNum, nowTime, shiftDay, today } from '../../domain/dates';
import { useDay } from '../../hooks/useDay';
import { useDaysWithData } from '../../hooks/useDaysWithData';
import { useProfile } from '../../hooks/useProfile';
import { MEAL_LABEL, mealRepo, mealTotals } from '../../repos/mealRepo';
import { MealSheet } from './MealSheet';
import styles from './FoodPage.module.css';

/** As quatro refeições fixas. "Ceia" (dado antigo) só aparece se tiver algo no dia. */
const FIXED_MEALS: MealType[] = ['cafe', 'almoco', 'lanche', 'jantar'];
const FOOD_SOURCES = ['meals'] as const;

export default function FoodPage() {
  const [day, date, setDay] = useDay();
  const [params, setParams] = useSearchParams();
  const profile = useProfile();
  const toast = useToast();
  const undoToast = useUndoToast();
  const marked = useDaysWithData(date, [...FOOD_SOURCES]);
  const meals = useLiveQuery(() => mealRepo.byDate(day), [day]);
  const navigate = useNavigate();
  const yesterday = useLiveQuery(() => mealRepo.byDate(shiftDay(day, -1)), [day]) ?? [];
  const yesterdayCount = yesterday.length;
  const [sheet, setSheet] = useState<{ meal?: Meal; type?: MealType } | null>(null);

  // atalho do manifest: /comida?novo=1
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

  const total = sumNutrients((meals ?? []).map(mealTotals));
  const goal = profile?.kcalGoal ?? 2000;
  const macros = macroGoals(goal);
  const types: MealType[] = meals?.some((m) => m.type === 'ceia') ? [...FIXED_MEALS, 'ceia'] : FIXED_MEALS;

  const repeatYesterday = async () => {
    const n = await mealRepo.copyDay(shiftDay(day, -1), day);
    toast.show(`${fmtNum(n)} ${n === 1 ? 'refeição copiada' : 'refeições copiadas'} de ontem`);
  };

  const openSearch = (t: MealType) => navigate(`/comida/adicionar?refeicao=${t}${day === today() ? '' : `&dia=${day}`}`);

  const repeatMeal = async (t: MealType) => {
    const m = await mealRepo.copyMealType(shiftDay(day, -1), day, t, nowTime());
    if (m) undoToast.show(`${MEAL_LABEL[t]} de ontem repetido`, () => mealRepo.remove(m.id));
  };

  const deleteItem = async (meal: Meal, index: number, item: MealItem) => {
    const before = meal.items;
    const after = before.filter((_, j) => j !== index);
    if (after.length === 0) {
      await mealRepo.remove(meal.id);
      undoToast.show(`Excluído: ${item.name}`, () => mealRepo.restore(meal.id));
    } else {
      await mealRepo.update(meal.id, { items: after });
      undoToast.show(`Excluído: ${item.name}`, () => mealRepo.update(meal.id, { items: before }));
    }
  };

  return (
    <div className="screen stack">
      <header className="page-header">
        <h1 className="display">Comida</h1>
        {meals?.length === 0 && yesterdayCount > 0 && (
          <button className="link-btn row" onClick={repeatYesterday}>
            <Copy size={16} aria-hidden /> Repetir ontem
          </button>
        )}
      </header>

      <WeekStrip selected={date} onSelect={setDay} daysWithData={marked} />

      <section className="card stack" style={{ gap: 14 }} aria-label="Total do dia">
        <div className="row-between" style={{ alignItems: 'baseline' }}>
          <span className="num">
            <span style={{ fontSize: 26, fontWeight: 800 }}>{fmtNum(total.kcal)}</span>
            <span className="muted" style={{ fontSize: 14 }}> / {fmtNum(goal)} kcal</span>
          </span>
          <span className="muted num" style={{ fontSize: 13 }}>
            {total.kcal > goal ? `${fmtNum(total.kcal - goal)} acima` : `${fmtNum(goal - total.kcal)} restantes`}
          </span>
        </div>
        <ProgressBar value={total.kcal} max={goal} color={total.kcal > goal ? 'var(--danger)' : 'var(--accent)'} height={8} label="Calorias do dia" />
        <MacroBars variant="compact" protein={total.protein} carbs={total.carb} fat={total.fat} goals={{ protein: macros.protein, carbs: macros.carb, fat: macros.fat }} />
      </section>

      {meals &&
        types.map((t) => {
          const group = meals.filter((m) => m.type === t);
          const items = group.flatMap((m) => m.items.map((it, i) => ({ meal: m, it, i })));
          const kcal = group.reduce((s, m) => s + mealTotals(m).kcal, 0);
          const label = MEAL_LABEL[t];
          return (
            <section key={t} className="card" aria-label={label}>
              <div className="row-between">
                <div>
                  <h2 className={styles.mealName}>{label}</h2>
                  <p className={styles.mealSub}>{items.length ? `${fmtNum(kcal)} kcal` : 'Nada registrado'}</p>
                </div>
                <button className={styles.add} aria-label={`Adicionar ao ${label.toLowerCase()}`} onClick={() => openSearch(t)}>
                  <Plus size={20} strokeWidth={2.4} aria-hidden />
                </button>
              </div>
              {items.length === 0 && yesterday.some((m) => m.type === t && m.items.length) && (
                <button className={styles.repeat} onClick={() => void repeatMeal(t)}>
                  <RotateCcw size={16} aria-hidden /> Repetir {label.toLowerCase()} de ontem
                </button>
              )}
              {items.length > 0 && (
                <ul className={styles.items}>
                  {items.map(({ meal, it, i }) => (
                    <li key={`${meal.id}-${i}`} className={styles.itemRow}>
                      <SwipeToDelete label={it.name} onDelete={() => void deleteItem(meal, i, it)}>
                        <button className={styles.item} onClick={() => setSheet({ meal })}>
                          <span className="grow" style={{ minWidth: 0 }}>
                            <span className={`${styles.itemName} ellipsis`}>{it.name}</span>
                            <span className={styles.itemPortion}>{fmtNum(it.grams)} g</span>
                          </span>
                          <span className="muted num">{fmtNum(it.kcal)}</span>
                        </button>
                      </SwipeToDelete>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}

      <MealSheet open={!!sheet} onClose={() => setSheet(null)} date={day} meal={sheet?.meal} defaultType={sheet?.type} />
    </div>
  );
}
