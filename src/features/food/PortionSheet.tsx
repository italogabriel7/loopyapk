import { useEffect, useState } from 'react';
import { Chips, FormField, NumberInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import type { Food } from '../../db/types';
import { itemNutrients } from '../../domain/calories';
import { fmtNum } from '../../domain/dates';

/** Escolher a quantidade de um alimento antes de adicionar. */
export function PortionSheet({
  food, initialGrams, onClose, onAdd
}: {
  food: Food | null;
  initialGrams: number;
  onClose: () => void;
  onAdd: (food: Food, grams: number) => void;
}) {
  const [grams, setGrams] = useState<number | null>(initialGrams);
  useEffect(() => {
    if (food) setGrams(initialGrams);
  }, [food, initialGrams]);
  const n = food && grams ? itemNutrients(food, grams) : null;

  return (
    <Sheet
      open={!!food}
      onClose={onClose}
      title={food?.name ?? ''}
      footer={
        <button className="btn-primary" disabled={!grams || grams <= 0} onClick={() => food && grams && onAdd(food, grams)}>
          Adicionar{n ? ` · ${fmtNum(n.kcal)} kcal` : ''}
        </button>
      }
    >
      {food && (
        <div className="form-stack">
          <FormField label="Quantidade (g)">
            <NumberInput value={grams} onChange={setGrams} autoFocus />
          </FormField>
          <Chips
            options={[
              ...(food.portionGrams
                ? [1, 2, 3].map((k) => ({ value: k * food.portionGrams!, label: `${k} ${food.portionName ?? 'porção'} (${fmtNum(k * food.portionGrams!)} g)` }))
                : []),
              ...[50, 100, 150, 200].map((g) => ({ value: g, label: `${g} g` }))
            ]}
            value={grams ?? 0}
            onChange={(v) => setGrams(v as number)}
          />
          {n && (
            <p className="body num">
              <b>{fmtNum(n.kcal)} kcal</b>
              <span className="muted"> · P {fmtNum(n.protein, 1)} g · C {fmtNum(n.carb, 1)} g · G {fmtNum(n.fat, 1)} g</span>
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}
