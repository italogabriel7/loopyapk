import { useEffect, useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Sheet } from '../../components/Sheet';
import { useUndoToast } from '../../components/ui/UndoToast';
import type { Food } from '../../db/types';
import { mealPrep, type FoodSuggestion } from '../../domain/aiFood';
import type { Nutrients } from '../../domain/calories';
import { fmtNum, nowTime } from '../../domain/dates';
import { aiMessage, invokeAI } from '../../lib/ai';
import { foodRepo } from '../../repos/foodRepo';
import { MEAL_LABEL, mealRepo, mealTypeFor } from '../../repos/mealRepo';
import { toMealItem } from '../food/MealSheet';

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, Math.round(n * 10) / 10));

/** "O que eu como agora?": 3 sugestões com os alimentos que a pessoa costuma registrar. */
export function SuggestSheet({ open, onClose, day, missing }: { open: boolean; onClose: () => void; day: string; missing: Nutrients }) {
  const undoToast = useUndoToast();
  const [list, setList] = useState<FoodSuggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [foods, setFoods] = useState<Map<string, Food>>(new Map());

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setList(null);
    setError(null);
    (async () => {
      const top = await foodRepo.forSuggestion(30);
      if (!top.length) throw new Error('Registre alguns alimentos primeiro.');
      setFoods(new Map(top.map(({ food }) => [food.id, food])));
      const r = await invokeAI<{ sugestoes: FoodSuggestion[] }>('suggest-food', {
        faltam: { kcal: Math.round(missing.kcal), proteina: missing.protein, carbo: missing.carb, gordura: missing.fat },
        alimentos: top.map(({ food, grams }) => ({
          id: food.id,
          nome: food.name.slice(0, 120),
          kcal_100g: clamp(food.kcalPer100, 950),
          proteina_100g: clamp(food.proteinPer100, 100),
          carbo_100g: clamp(food.carbPer100, 100),
          gordura_100g: clamp(food.fatPer100, 100),
          porcao_usual_g: Math.min(2000, Math.max(1, grams))
        }))
      });
      if (alive) setList(r.sugestoes);
    })().catch((e) => alive && setError(e instanceof Error && e.name !== 'AIError' ? e.message : aiMessage(e)));
    return () => {
      alive = false;
    };
    // só refaz ao abrir; `missing` muda a cada render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const add = async (s: FoodSuggestion) => {
    const type = mealTypeFor(nowTime());
    const undos: (() => Promise<void>)[] = [];
    for (const it of s.itens) {
      const food = foods.get(it.id);
      if (food) undos.push((await mealRepo.addItem(day, type, toMealItem(food, it.gramas), nowTime())).undo);
    }
    onClose();
    undoToast.show(`${s.nome} ${mealPrep(type)} ${MEAL_LABEL[type].toLowerCase()}`, async () => {
      for (const u of undos.reverse()) await u();
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title="O que eu como?">
      <div className="stack" style={{ gap: 12 }}>
        <p className="label">
          Faltam {fmtNum(missing.kcal)} kcal e {fmtNum(Math.max(0, missing.protein))} g de proteína hoje.
        </p>
        {error ? (
          <p className="body" role="alert">{error}</p>
        ) : !list ? (
          <p className="row body muted" role="status" style={{ gap: 10 }}>
            <Loader2 size={20} className="spin" aria-hidden /> Montando sugestões…
          </p>
        ) : (
          list.map((s, i) => (
            <section key={i} className="card row" style={{ background: 'var(--surface-2)', gap: 12 }}>
              <div className="grow" style={{ minWidth: 0 }}>
                <p className="body-lg" style={{ margin: 0 }}>{s.nome}</p>
                <p className="label" style={{ margin: '2px 0 0' }}>{s.porcao}</p>
                <p className="label" style={{ margin: '2px 0 0' }}>
                  {fmtNum(s.kcal)} kcal · {fmtNum(s.proteina, 1)} g proteína
                </p>
              </div>
              <button className="btn-primary" style={{ flex: 'none', height: 44, padding: '0 14px' }} aria-label={`Adicionar ${s.nome}`} onClick={() => void add(s)}>
                <Plus size={18} aria-hidden /> Adicionar
              </button>
            </section>
          ))
        )}
      </div>
    </Sheet>
  );
}
