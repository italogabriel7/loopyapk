import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Loader2, Pencil, Plus, ScanBarcode, Search } from 'lucide-react';
import { Chips, FormField, NumberInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import type { Food } from '../../db/types';
import { itemNutrients } from '../../domain/calories';
import { fmtNum } from '../../domain/dates';
import { foodRepo } from '../../repos/foodRepo';
import { lookup, type FoodDraft } from '../../services/barcode';
import { BarcodeScanner } from './BarcodeScanner';
import { CustomFoodSheet } from './CustomFoodSheet';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Alimento + gramas escolhidos. */
  onPick: (food: Food, grams: number) => void;
  title?: string;
}

/** Busca sem acento, recentes primeiro, criar alimento e escanear código. */
export function FoodSearch({ open, onClose, onPick, title = 'Adicionar alimento' }: Props) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Food | null>(null);
  const [grams, setGrams] = useState<number | null>(100);
  const [editing, setEditing] = useState<{ food?: Food | null; draft?: FoodDraft | null; note?: string } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [looking, setLooking] = useState(false);
  const toast = useToast();

  const results = useLiveQuery(() => (open ? foodRepo.search(query, 60) : Promise.resolve([] as Food[])), [open, query]) ?? [];

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelected(null);
    }
  }, [open]);

  const choose = (f: Food) => {
    setSelected(f);
    setGrams(f.portionGrams ?? 100);
  };

  const onCode = async (code: string) => {
    setScanning(false);
    setLooking(true);
    const r = await lookup(code);
    setLooking(false);
    if (r.source === 'local') return choose(r.food);
    if (r.source === 'off') return setEditing({ draft: r.draft, note: 'Encontrado no Open Food Facts. Confira os valores e salve.' });
    toast.show(navigator.onLine ? 'Produto não encontrado. Cadastre os dados.' : 'Sem internet: cadastre os dados à mão.');
    setEditing({ draft: r.draft });
  };

  const add = () => {
    if (!selected || !grams || grams <= 0) return;
    onPick(selected, grams);
    setSelected(null);
    setQuery('');
    onClose();
  };

  const preview = selected && grams ? itemNutrients(selected, grams) : null;

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={selected ? selected.name : title}
        tall
        headerAction={
          selected ? (
            <button className="icon-btn" aria-label="Voltar para a busca" onClick={() => setSelected(null)}>
              <ArrowLeft size={22} />
            </button>
          ) : undefined
        }
        footer={
          selected ? (
            <button className="btn-primary" disabled={!grams || grams <= 0} onClick={add}>
              Adicionar {preview ? `· ${fmtNum(preview.kcal)} kcal` : ''}
            </button>
          ) : undefined
        }
      >
        {selected ? (
          <div className="form-stack">
            <FormField label="Quantidade (g)">
              <NumberInput value={grams} onChange={setGrams} autoFocus />
            </FormField>
            <Chips
              options={[
                ...(selected.portionGrams ? [1, 2, 3].map((n) => ({ value: n * selected.portionGrams!, label: `${n} ${selected.portionName ?? 'porção'} (${fmtNum(n * selected.portionGrams!)} g)` })) : []),
                ...[50, 100, 150, 200].map((g) => ({ value: g, label: `${g} g` }))
              ]}
              value={grams ?? 0}
              onChange={(v) => setGrams(v as number)}
            />
            {preview && (
              <div className="card grid-3" style={{ background: 'var(--surface-2)' }}>
                <Macro label="Proteína" value={preview.protein} />
                <Macro label="Carbo" value={preview.carb} />
                <Macro label="Gordura" value={preview.fat} />
              </div>
            )}
            <p className="label">
              Por 100 g: {fmtNum(selected.kcalPer100)} kcal · P {fmtNum(selected.proteinPer100, 1)} · C {fmtNum(selected.carbPer100, 1)} · G {fmtNum(selected.fatPer100, 1)}
            </p>
          </div>
        ) : (
          <div className="stack">
            <div className="row" style={{ position: 'sticky', top: -8, background: 'var(--surface)', paddingBottom: 8, zIndex: 1 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={18} style={{ position: 'absolute', left: 14, top: 15, color: 'var(--text-2)' }} aria-hidden />
                <input
                  className="input"
                  style={{ paddingLeft: 40 }}
                  placeholder="Buscar alimento"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Buscar alimento"
                  type="search"
                />
              </div>
            </div>
            <div className="row">
              <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setEditing({ draft: { name: query } })}>
                <Plus size={18} /> Criar alimento
              </button>
              <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setScanning(true)} disabled={looking}>
                {looking ? <Loader2 size={18} className="spin" /> : <ScanBarcode size={18} />} Escanear código
              </button>
            </div>
            {!query && results.length > 0 && <p className="label">Recentes e todos</p>}
            <div className="list">
              {results.map((f) => (
                <div key={f.id} className="list-item">
                  <button className="grow" style={{ textAlign: 'left', minHeight: 44 }} onClick={() => choose(f)}>
                    <div className="body-lg ellipsis">{f.name}</div>
                    <div className="label">
                      {fmtNum(f.kcalPer100)} kcal/100 g{f.portionGrams ? ` · ${f.portionName} ${fmtNum(f.portionGrams)} g` : ''}
                      {f.isCustom ? ' · meu' : ''}
                    </div>
                  </button>
                  <button className="icon-btn" aria-label={`Detalhes de ${f.name}`} onClick={() => setEditing({ food: f })}>
                    <Pencil size={18} color="var(--text-2)" />
                  </button>
                </div>
              ))}
              {results.length === 0 && (
                <p className="body muted" style={{ padding: '16px 0' }}>
                  Nada encontrado para “{query}”. Toque em “Criar alimento”.
                </p>
              )}
            </div>
          </div>
        )}
      </Sheet>

      <CustomFoodSheet
        open={!!editing}
        onClose={() => setEditing(null)}
        food={editing?.food}
        draft={editing?.draft}
        note={editing?.note}
        onSaved={(f) => choose(f)}
      />
      <BarcodeScanner open={scanning} onClose={() => setScanning(false)} onCode={onCode} />
    </>
  );
}

function Macro({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div className="title-md num">{fmtNum(value, 1)} g</div>
      <div className="label">{label}</div>
    </div>
  );
}
