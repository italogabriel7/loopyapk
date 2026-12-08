import { useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowLeft, ArrowUp, Play, Plus, Trash2, X } from 'lucide-react';
import { FormField, NumberInput, TextInput } from '../../components/FormField';
import type { Template, TemplateExercise } from '../../db/types';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { templateRepo } from '../../repos/workoutRepo';
import { useConfirm } from '../../components/ConfirmDialog';
import { ExercisePicker } from './ExercisePicker';

/** /treino/fichas/:id — editar a ficha (id "nova" cria). ?iniciar=1 (links antigos) vai para a sessão. */
export default function TemplatesPage() {
  const { id = 'nova' } = useParams();
  const isNew = id === 'nova';
  const template = useLiveQuery(async () => (isNew ? null : (await templateRepo.get(id)) ?? null), [id]);
  const [params] = useSearchParams();

  if (template === undefined) return null;
  if (!isNew && template === null) return <Missing />;
  if (template && params.get('iniciar') === '1') return <Navigate to={`/treino/sessao/${template.id}`} replace />;
  return <Editor key={template?.id ?? 'nova'} template={template} />;
}

function Missing() {
  const navigate = useNavigate();
  return (
    <main className="screen screen--full stack">
      <p className="body">Ficha não encontrada.</p>
      <button className="btn-primary" onClick={() => navigate('/treino?aba=fichas', { replace: true })}>Ver fichas</button>
    </main>
  );
}

function Editor({ template }: { template: Template | null }) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const undoDelete = useUndoDelete();
  const [name, setName] = useState(template?.name ?? '');
  const [list, setList] = useState<TemplateExercise[]>(template?.exercises ?? []);
  const [picking, setPicking] = useState(false);

  const patch = (i: number, p: Partial<TemplateExercise>) => setList(list.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    setList(n);
  };

  const save = async (start = false) => {
    const data = { name: name.trim(), exercises: list };
    let tid = template?.id;
    if (template) await templateRepo.update(template.id, data);
    else tid = (await templateRepo.create(data)).id;
    navigate(start ? `/treino/sessao/${tid}` : '/treino?aba=fichas', { replace: true });
  };

  const valid = name.trim() && list.every((e) => e.sets > 0 && e.reps > 0);

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="display">{template ? 'Editar ficha' : 'Nova ficha'}</h1>
        {template && (
          <button
            className="icon-btn text-danger"
            aria-label="Excluir ficha"
            onClick={async () => {
              if (!(await confirm({ title: 'Excluir ficha?', message: `“${template.name}” sai da lista e da rotina semanal.`, confirmLabel: 'Excluir', danger: true }))) return;
              navigate('/treino?aba=fichas', { replace: true });
              await undoDelete(templateRepo, template.id, 'Ficha excluída');
            }}
          >
            <Trash2 size={20} />
          </button>
        )}
      </header>

      <FormField label="Nome da ficha">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Treino A — Peito e tríceps" />
      </FormField>

      {list.map((ex, i) => (
        <section key={`${ex.exerciseId}-${i}`} className="card stack" style={{ gap: 8 }}>
          <div className="row">
            <span className="grow body-lg ellipsis">{i + 1}. {ex.name}</span>
            <button className="icon-btn" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={18} /></button>
            <button className="icon-btn" aria-label="Descer" disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} /></button>
            <button className="icon-btn" aria-label={`Remover ${ex.name}`} onClick={() => setList(list.filter((_, j) => j !== i))}><X size={18} /></button>
          </div>
          <div className="grid-2">
            <FormField label="Séries"><NumberInput integer value={ex.sets} onChange={(v) => patch(i, { sets: v ?? 0 })} /></FormField>
            <FormField label="Repetições"><NumberInput integer value={ex.reps} onChange={(v) => patch(i, { reps: v ?? 0 })} /></FormField>
            <FormField label="Carga (kg)"><NumberInput value={ex.weightKg} onChange={(v) => patch(i, { weightKg: v })} /></FormField>
            <FormField label="Descanso (s)"><NumberInput integer value={ex.restSec} onChange={(v) => patch(i, { restSec: v ?? 0 })} /></FormField>
          </div>
        </section>
      ))}

      <button className="btn-ghost" onClick={() => setPicking(true)}>
        <Plus size={18} /> Adicionar exercício
      </button>

      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn-ghost" style={{ flex: 1, height: 52 }} disabled={!valid} onClick={() => save(false)}>
          Salvar
        </button>
        <button className="btn-primary" style={{ flex: 1 }} disabled={!valid || !list.length} onClick={() => save(true)}>
          <Play size={18} /> Iniciar treino
        </button>
      </div>

      <ExercisePicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(e) => setList((cur) => [...cur, { exerciseId: e.id, name: e.name, sets: 3, reps: 10, weightKg: null, restSec: 90 }])}
      />
    </main>
  );
}
