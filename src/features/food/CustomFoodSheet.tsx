import { useEffect, useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { FormField, NumberInput, TextInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import type { Food } from '../../db/types';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { foodRepo } from '../../repos/foodRepo';
import type { FoodDraft } from '../../services/barcode';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Editar um alimento existente. Alimentos do banco global só podem ser duplicados. */
  food?: Food | null;
  /** Pré-preenchimento (ex.: vindo do Open Food Facts). */
  draft?: FoodDraft | null;
  /** Texto de origem exibido no topo (ex.: "Encontrado no Open Food Facts"). */
  note?: string;
  onSaved?: (food: Food) => void;
}

type Form = { name: string; kcal: number | null; protein: number | null; carb: number | null; fat: number | null; portionName: string; portionGrams: number | null; barcode: string };

const fromFood = (f?: Food | null, d?: FoodDraft | null): Form => ({
  name: f?.name ?? d?.name ?? '',
  kcal: f?.kcalPer100 ?? d?.kcalPer100 ?? null,
  protein: f?.proteinPer100 ?? d?.proteinPer100 ?? null,
  carb: f?.carbPer100 ?? d?.carbPer100 ?? null,
  fat: f?.fatPer100 ?? d?.fatPer100 ?? null,
  portionName: f?.portionName ?? d?.portionName ?? '',
  portionGrams: f?.portionGrams ?? d?.portionGrams ?? null,
  barcode: f?.barcode ?? d?.barcode ?? ''
});

/** Cadastrar / editar alimento próprio (valores por 100 g). */
export function CustomFoodSheet({ open, onClose, food, draft, note, onSaved }: Props) {
  const [form, setForm] = useState<Form>(fromFood(food, draft));
  const undoDelete = useUndoDelete();
  const readOnly = !!food && !food.isCustom;

  useEffect(() => {
    if (open) setForm(fromFood(food, draft));
  }, [open, food, draft]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const valid = form.name.trim() && form.kcal != null;

  const save = async (asCopy = false) => {
    if (!valid) return;
    const data = {
      name: form.name.trim(),
      kcalPer100: form.kcal ?? 0,
      proteinPer100: form.protein ?? 0,
      carbPer100: form.carb ?? 0,
      fatPer100: form.fat ?? 0,
      portionName: form.portionName.trim() || null,
      portionGrams: form.portionGrams,
      barcode: form.barcode.trim() || null,
      isCustom: true
    };
    let saved: Food;
    if (food && food.isCustom && !asCopy) {
      await foodRepo.update(food.id, data);
      saved = { ...food, ...data };
    } else {
      saved = await foodRepo.create(data);
    }
    onSaved?.(saved);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={food ? (readOnly ? 'Alimento' : 'Editar alimento') : 'Novo alimento'}
      tall
      footer={
        readOnly ? (
          <button className="btn-primary" onClick={() => save(true)}>
            <Copy size={18} /> Duplicar como meu
          </button>
        ) : (
          <>
            {food && (
              <button
                className="btn-ghost text-danger"
                aria-label="Excluir alimento"
                onClick={async () => {
                  onClose();
                  await undoDelete(foodRepo, food.id, 'Alimento excluído');
                }}
              >
                <Trash2 size={18} />
              </button>
            )}
            <button className="btn-primary" disabled={!valid} onClick={() => save()}>
              Salvar
            </button>
          </>
        )
      }
    >
      <div className="form-stack">
        {note && <p className="label">{note}</p>}
        {readOnly && <p className="label">Alimento do banco do app (TACO). Para mudar os valores, duplique como seu.</p>}
        <FormField label="Nome">
          <TextInput value={form.name} onChange={(e) => set({ name: e.target.value })} disabled={readOnly} placeholder="Ex.: Iogurte grego" />
        </FormField>
        <p className="label">Valores por 100 g</p>
        <div className="grid-2">
          <FormField label="Calorias (kcal)">
            <NumberInput value={form.kcal} onChange={(v) => set({ kcal: v })} disabled={readOnly} />
          </FormField>
          <FormField label="Proteína (g)">
            <NumberInput value={form.protein} onChange={(v) => set({ protein: v })} disabled={readOnly} />
          </FormField>
          <FormField label="Carboidrato (g)">
            <NumberInput value={form.carb} onChange={(v) => set({ carb: v })} disabled={readOnly} />
          </FormField>
          <FormField label="Gordura (g)">
            <NumberInput value={form.fat} onChange={(v) => set({ fat: v })} disabled={readOnly} />
          </FormField>
        </div>
        <div className="grid-2">
          <FormField label="Porção (nome)">
            <TextInput value={form.portionName} onChange={(e) => set({ portionName: e.target.value })} disabled={readOnly} placeholder="fatia, unidade…" />
          </FormField>
          <FormField label="Porção (g)">
            <NumberInput value={form.portionGrams} onChange={(v) => set({ portionGrams: v })} disabled={readOnly} />
          </FormField>
        </div>
        <FormField label="Código de barras">
          <TextInput inputMode="numeric" value={form.barcode} onChange={(e) => set({ barcode: e.target.value.replace(/\D/g, '') })} disabled={readOnly} />
        </FormField>
      </div>
    </Sheet>
  );
}
