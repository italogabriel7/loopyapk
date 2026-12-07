import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2, X } from 'lucide-react';
import { Chips, FormField, NumberInput, TimeInput } from '../../components/FormField';
import { PhotoPicker } from '../../components/PhotoPicker';
import { Sheet } from '../../components/Sheet';
import type { Food, Meal, MealItem, MealType, PhotoRef } from '../../db/types';
import { itemNutrients, sumNutrients } from '../../domain/calories';
import { fmtNum, nowTime } from '../../domain/dates';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { newId } from '../../repos/base';
import { foodRepo } from '../../repos/foodRepo';
import { MEAL_LABEL, MEAL_TYPES, mealRepo, mealTypeFor } from '../../repos/mealRepo';
import { FoodSearch } from './FoodSearch';

interface Props {
  open: boolean;
  onClose: () => void;
  date: string;
  meal?: Meal | null;
  defaultType?: MealType;
}

export const toMealItem = (food: Food, grams: number): MealItem => ({ foodId: food.id, name: food.name, grams, ...itemNutrients(food, grams) });

/** Recalcula um item quando as gramas mudam (usa o alimento; se ele sumiu, escala o valor congelado). */
function regram(item: MealItem, grams: number, food?: Food): MealItem {
  if (food) return toMealItem(food, grams);
  const f = item.grams ? grams / item.grams : 0;
  const r1 = (n: number) => Math.round(n * f * 10) / 10;
  return { ...item, grams, kcal: Math.round(item.kcal * f), protein: r1(item.protein), carb: r1(item.carb), fat: r1(item.fat) };
}

export function MealSheet({ open, onClose, date, meal, defaultType }: Props) {
  const [id, setId] = useState(meal?.id ?? newId());
  const [type, setType] = useState<MealType>(meal?.type ?? defaultType ?? mealTypeFor(nowTime()));
  const [time, setTime] = useState(meal?.time ?? nowTime());
  const [items, setItems] = useState<MealItem[]>(meal?.items ?? []);
  const [photos, setPhotos] = useState<PhotoRef[]>(meal?.photos ?? []);
  const [note, setNote] = useState(meal?.note ?? '');
  const [searching, setSearching] = useState(false);
  const foods = useLiveQuery(() => foodRepo.map(), []);
  const undoDelete = useUndoDelete();

  // Reinicia o formulário a cada abertura.
  useEffect(() => {
    if (!open) return;
    const t = nowTime();
    setId(meal?.id ?? newId());
    setType(meal?.type ?? defaultType ?? mealTypeFor(t));
    setTime(meal?.time ?? t);
    setItems(meal?.items ?? []);
    setPhotos(meal?.photos ?? []);
    setNote(meal?.note ?? '');
    if (!meal) setSearching(true);
  }, [open, meal, defaultType]);

  const total = sumNutrients(items);

  const save = async () => {
    const data = { date: meal?.date ?? date, time, type, items, photos, note: note.trim() || null };
    if (meal) await mealRepo.update(meal.id, data);
    else await mealRepo.create({ id, ...data });
    onClose();
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={meal ? 'Editar refeição' : 'Nova refeição'}
        tall
        footer={
          <>
            {meal && (
              <button
                className="btn-ghost text-danger"
                aria-label="Excluir refeição"
                onClick={async () => {
                  onClose();
                  await undoDelete(mealRepo, meal.id, 'Refeição excluída');
                }}
              >
                <Trash2 size={18} />
              </button>
            )}
            <button className="btn-primary" disabled={items.length === 0} onClick={save}>
              Salvar · {fmtNum(total.kcal)} kcal
            </button>
          </>
        }
      >
        <div className="form-stack">
          <Chips options={MEAL_TYPES.map((t) => ({ value: t, label: MEAL_LABEL[t] }))} value={type} onChange={(v) => setType(v as MealType)} />
          <FormField label="Hora">
            <TimeInput value={time} onChange={(e) => setTime(e.target.value)} required />
          </FormField>

          <div className="card" style={{ background: 'var(--surface-2)' }}>
            <div className="row-between">
              <span className="title-lg num">{fmtNum(total.kcal)} kcal</span>
              <span className="label num">
                P {fmtNum(total.protein, 1)} g · C {fmtNum(total.carb, 1)} g · G {fmtNum(total.fat, 1)} g
              </span>
            </div>
          </div>

          <div>
            <span className="label">Itens</span>
            <div className="list">
              {items.map((it, i) => (
                <div key={`${it.foodId}-${i}`} className="list-item">
                  <div className="grow">
                    <div className="body ellipsis">{it.name}</div>
                    <div className="label num">{fmtNum(it.kcal)} kcal</div>
                  </div>
                  <div style={{ width: 92 }}>
                    <NumberInput
                      aria-label={`Gramas de ${it.name}`}
                      value={it.grams}
                      onChange={(g) => setItems(items.map((x, j) => (j === i ? regram(x, g ?? 0, foods?.get(x.foodId)) : x)))}
                    />
                  </div>
                  <span className="label">g</span>
                  <button className="icon-btn" aria-label={`Remover ${it.name}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
                    <X size={18} />
                  </button>
                </div>
              ))}
            </div>
            <button className="btn-ghost" style={{ width: '100%', marginTop: 8 }} onClick={() => setSearching(true)}>
              <Plus size={18} /> Adicionar alimento
            </button>
          </div>

          <FormField label="Fotos">
            <PhotoPicker value={photos} onChange={setPhotos} table="meals" recordId={id} />
          </FormField>
          <FormField label="Observação">
            <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Opcional" />
          </FormField>
        </div>
      </Sheet>
      <FoodSearch open={searching} onClose={() => setSearching(false)} onPick={(f, g) => setItems((cur) => [...cur, toMealItem(f, g)])} />
    </>
  );
}
