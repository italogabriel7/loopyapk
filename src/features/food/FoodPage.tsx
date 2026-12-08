import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Coffee, CookingPot, Copy, Moon, Plus, RotateCcw, Sandwich, Soup, Sparkles, type LucideIcon } from 'lucide-react';
import { Mascot } from '../../components/brand/Mascot';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { IconBadge } from '../../components/ui/ListRow';
import { MacroList } from '../../components/ui/MacroList';
import { PageHeader } from '../../components/ui/PageHeader';
import { ProgressRing } from '../../components/ui/ProgressRing';
import { SwipeToDelete } from '../../components/ui/SwipeToDelete';
import { useUndoToast } from '../../components/ui/UndoToast';
import { DatePickerButton, WeekStrip } from '../../components/ui/WeekStrip';
import { useToast } from '../../components/Toast';
import type { Meal, MealItem, MealType } from '../../db/types';
import { macroGoals, sumNutrients } from '../../domain/calories';
import { fmtNum, nowTime, shiftDay, today } from '../../domain/dates';
import { useDay } from '../../hooks/useDay';
import { useDaysWithData } from '../../hooks/useDaysWithData';
import { useProfile } from '../../hooks/useProfile';
import { isSupabaseConfigured } from '../../lib/supabase';
import { MEAL_LABEL, mealRepo, mealTotals } from '../../repos/mealRepo';
import { SuggestSheet } from '../home/SuggestSheet';
import { MealSheet } from './MealSheet';
import styles from './FoodPage.module.css';

/** As quatro refeições fixas. "Ceia" (dado antigo) só aparece se tiver algo no dia. */
const FIXED_MEALS: MealType[] = ['cafe', 'almoco', 'lanche', 'jantar'];
const FOOD_SOURCES = ['meals'] as const;
const MEAL_ICON: Record<MealType, LucideIcon> = { cafe: Coffee, almoco: CookingPot, lanche: Sandwich, jantar: Soup, ceia: Moon };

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
  const [suggestOpen, setSuggestOpen] = useState(false);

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
  const remaining = goal - total.kcal;
  const over = remaining < 0;
  const isToday = day === today();
  const missing = { kcal: remaining, protein: macros.protein - total.protein, carb: macros.carb - total.carb, fat: macros.fat - total.fat };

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
      <PageHeader
        title="Comida"
        actions={
          <>
            {meals?.length === 0 && yesterdayCount > 0 && (
              <Button variant="ghost" icon={Copy} onClick={repeatYesterday}>
                Repetir ontem
              </Button>
            )}
            <DatePickerButton value={date} onChange={setDay} />
          </>
        }
      />

      <WeekStrip selected={date} onSelect={setDay} daysWithData={marked} calendarButton={false} />

      <section className="card stack" style={{ gap: 16 }} aria-label="Total do dia">
        <div className="row" style={{ gap: 16, alignItems: 'center' }}>
          <ProgressRing
            value={total.kcal}
            max={goal}
            size={120}
            stroke={10}
            color={over ? 'var(--danger)' : 'var(--primary)'}
            label={`${fmtNum(total.kcal)} de ${fmtNum(goal)} kcal; ${over ? `${fmtNum(-remaining)} acima` : `${fmtNum(remaining)} restantes`}`}
          >
            <span className="num" style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.1 }}>{fmtNum(total.kcal)}</span>
            <span className="num" style={{ fontSize: 12, color: 'var(--text-2)' }}>/ {fmtNum(goal)} kcal</span>
          </ProgressRing>
          <MacroList layout="list" protein={total.protein} carbs={total.carb} fat={total.fat} goals={{ protein: macros.protein, carbs: macros.carb, fat: macros.fat }} />
        </div>
        <p className={styles.left}>
          {over ? `${fmtNum(-remaining)} kcal acima da meta` : `${fmtNum(remaining)} kcal restantes`}
        </p>
      </section>

      {isSupabaseConfigured && isToday && remaining >= 300 && (
        <Button variant="primary" size="lg" icon={Sparkles} fullWidth onClick={() => setSuggestOpen(true)}>
          Sugerir refeição com IA
        </Button>
      )}

      {meals?.length === 0 && (
        <div className={styles.hint}>
          <Mascot state="comendo" size={56} decorative />
          <p>Nada registrado neste dia. Toque em + numa refeição para começar.</p>
        </div>
      )}

      {meals &&
        types.map((t) => {
          const group = meals.filter((m) => m.type === t);
          const items = group.flatMap((m) => m.items.map((it, i) => ({ meal: m, it, i })));
          const kcal = group.reduce((s, m) => s + mealTotals(m).kcal, 0);
          const label = MEAL_LABEL[t];
          return (
            <section key={t} className="card" aria-label={label}>
              <div className="row" style={{ gap: 12 }}>
                <IconBadge icon={MEAL_ICON[t]} size={44} round color="var(--food)" bg="var(--food-soft)" />
                <div className="grow">
                  <h2 className={styles.mealName}>{label}</h2>
                  <p className={styles.mealSub}>{items.length ? `${fmtNum(kcal)} kcal` : 'Nada registrado'}</p>
                </div>
                <IconButton icon={Plus} variant="soft" label={`Adicionar ao ${label.toLowerCase()}`} onClick={() => openSearch(t)} />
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
                        <button className={styles.item} onClick={() => setSheet({ meal })} aria-label={`${it.name}, ${fmtNum(it.grams)} g, ${fmtNum(it.kcal)} kcal. Editar`}>
                          <span className="grow" style={{ minWidth: 0 }}>
                            <span className={`${styles.itemName} ellipsis`}>{it.name}</span>
                            <span className={styles.itemPortion}>{fmtNum(it.grams)} g</span>
                          </span>
                          <span className="num" style={{ color: 'var(--text-2)', fontSize: 13 }}>{fmtNum(it.kcal)} kcal</span>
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
      <SuggestSheet open={suggestOpen} onClose={() => setSuggestOpen(false)} day={day} missing={missing} />
    </div>
  );
}
