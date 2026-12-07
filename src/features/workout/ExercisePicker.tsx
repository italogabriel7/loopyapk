import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Search } from 'lucide-react';
import { Chips, FormField, NumberInput, SelectInput, TextInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import type { Exercise, ExerciseCategory } from '../../db/types';
import { CATEGORY_LABEL, exerciseRepo } from '../../repos/workoutRepo';

const CATS = Object.keys(CATEGORY_LABEL) as ExerciseCategory[];

/** Lista de exercícios com busca, filtro por categoria e "Criar exercício". */
export function ExercisePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (e: Exercise) => void }) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<ExerciseCategory | 'todos'>('todos');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<{ name: string; category: ExerciseCategory; met: number | null }>({ name: '', category: 'forca', met: 5 });
  const list = useLiveQuery(() => exerciseRepo.search(query, cat === 'todos' ? undefined : cat), [query, cat]) ?? [];

  useEffect(() => {
    if (!open) {
      setQuery('');
      setCreating(false);
    }
  }, [open]);

  const pick = (e: Exercise) => {
    onPick(e);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={creating ? 'Novo exercício' : 'Escolher exercício'}
      tall
      footer={
        creating ? (
          <>
            <button className="btn-ghost" onClick={() => setCreating(false)}>Voltar</button>
            <button
              className="btn-primary"
              disabled={!form.name.trim() || !form.met}
              onClick={async () => pick(await exerciseRepo.create({ name: form.name.trim(), category: form.category, met: form.met! }))}
            >
              Criar e usar
            </button>
          </>
        ) : undefined
      }
    >
      {creating ? (
        <div className="form-stack">
          <FormField label="Nome">
            <TextInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          </FormField>
          <FormField label="Categoria">
            <SelectInput value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={CATS.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />
          </FormField>
          <FormField label="MET (intensidade)" hint="Caminhada 3,5 · musculação 5 · corrida 10 km/h 9,8">
            <NumberInput value={form.met} onChange={(v) => setForm({ ...form, met: v })} />
          </FormField>
        </div>
      ) : (
        <div className="stack">
          <div style={{ position: 'relative' }}>
            <Search size={18} style={{ position: 'absolute', left: 14, top: 15, color: 'var(--text-2)' }} aria-hidden />
            <input className="input" style={{ paddingLeft: 40 }} placeholder="Buscar exercício" type="search" aria-label="Buscar exercício" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Chips
            options={[{ value: 'todos' as const, label: 'Todos' }, ...CATS.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))]}
            value={cat}
            onChange={(v) => setCat(v as ExerciseCategory | 'todos')}
          />
          <button className="btn-ghost" onClick={() => { setForm({ name: query, category: 'forca', met: 5 }); setCreating(true); }}>
            <Plus size={18} /> Criar exercício
          </button>
          <div className="list">
            {list.map((e) => (
              <button key={e.id} className="list-item" onClick={() => pick(e)}>
                <span className="grow body-lg ellipsis">{e.name}</span>
                <span className="label">{CATEGORY_LABEL[e.category]} · MET {String(e.met).replace('.', ',')}</span>
              </button>
            ))}
            {list.length === 0 && <p className="body muted" style={{ padding: '16px 0' }}>Nada encontrado. Toque em “Criar exercício”.</p>}
          </div>
        </div>
      )}
    </Sheet>
  );
}
