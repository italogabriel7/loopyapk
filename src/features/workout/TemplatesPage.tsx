import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowLeft, ArrowUp, Check, Play, Plus, Trash2, X } from 'lucide-react';
import { useConfirm } from '../../components/ConfirmDialog';
import { FormField, NumberInput, TextInput } from '../../components/FormField';
import { useToast } from '../../components/Toast';
import type { Template, TemplateExercise } from '../../db/types';
import { exerciseKcal } from '../../domain/calories';
import { fmtNum, nowTime, today } from '../../domain/dates';
import { useProfile } from '../../hooks/useProfile';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { exerciseRepo, templateRepo, workoutRepo } from '../../repos/workoutRepo';
import { ExercisePicker } from './ExercisePicker';
import { RestTimer } from './RestTimer';

/** /treino/fichas/:id — editar a ficha (id "nova" cria) e o modo treino (?iniciar=1). */
export default function TemplatesPage() {
  const { id = 'nova' } = useParams();
  const isNew = id === 'nova';
  const template = useLiveQuery(async () => (isNew ? null : (await templateRepo.get(id)) ?? null), [id]);
  const [params] = useSearchParams();

  if (template === undefined) return null;
  if (!isNew && template === null) return <Missing />;
  if (template && params.get('iniciar') === '1') return <RunMode template={template} />;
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
    navigate(start ? `/treino/fichas/${tid}?iniciar=1` : '/treino?aba=fichas', { replace: true });
  };

  const valid = name.trim() && list.every((e) => e.sets > 0 && e.reps > 0);

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="title-lg">{template ? 'Editar ficha' : 'Nova ficha'}</h1>
        {template && (
          <button
            className="icon-btn text-danger"
            aria-label="Excluir ficha"
            onClick={async () => {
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
        onPick={(e) => setList((cur) => [...cur, { exerciseId: e.id, name: e.name, sets: 3, reps: 10, weightKg: null, restSec: 60 }])}
      />
    </main>
  );
}

function RunMode({ template }: { template: Template }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const profile = useProfile();
  const exercises = useLiveQuery(() => exerciseRepo.map(), []);
  const [startedAt] = useState(() => Date.now());
  const [done, setDone] = useState<boolean[][]>(() => template.exercises.map((e) => Array(e.sets).fill(false)));
  const [rest, setRest] = useState<{ sec: number; key: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [startedAt]);

  const totalSets = useMemo(() => done.flat().length, [done]);
  const doneSets = done.flat().filter(Boolean).length;

  const toggle = (i: number, s: number) => {
    const next = done.map((row, a) => (a === i ? row.map((v, b) => (b === s ? !v : v)) : row));
    setDone(next);
    if (!done[i][s]) setRest({ sec: template.exercises[i].restSec || 60, key: Date.now() });
  };

  const finish = async () => {
    if (doneSets === 0) {
      const ok = await confirm({ title: 'Nenhuma série marcada', message: 'Sair sem registrar o treino?', confirmLabel: 'Sair', danger: true });
      if (ok) navigate('/treino?aba=fichas', { replace: true });
      return;
    }
    const minutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
    const weight = profile?.weightKg ?? 70;
    const items = template.exercises
      .map((ex, i) => {
        const sets = done[i].filter(Boolean).length;
        if (!sets) return null;
        const share = Math.max(1, Math.round((minutes * sets) / doneSets));
        const met = exercises?.get(ex.exerciseId)?.met ?? 5;
        return { exerciseId: ex.exerciseId, name: ex.name, minutes: share, sets, reps: ex.reps, weightKg: ex.weightKg ?? null, kcal: exerciseKcal(met, weight, share) };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    await workoutRepo.create({ date: today(), time: nowTime(), items, photos: [], note: template.name });
    toast.show(`Treino registrado: ${minutes} min`);
    navigate('/treino', { replace: true });
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');

  return (
    <main className="screen screen--full stack" style={{ paddingBottom: 220 }}>
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="title-lg ellipsis">{template.name}</h1>
      </header>
      <section className="card row-between">
        <span className="title-lg num">{mm}:{ss}</span>
        <span className="label num">{doneSets}/{totalSets} séries</span>
      </section>

      {template.exercises.map((ex, i) => (
        <section key={i} className="card stack" style={{ gap: 8 }}>
          <div className="row-between">
            <span className="title-md">{ex.name}</span>
            <span className="label">{ex.reps} reps{ex.weightKg ? ` · ${fmtNum(ex.weightKg, 1)} kg` : ''}</span>
          </div>
          <div className="row wrap">
            {done[i].map((v, s) => (
              <button
                key={s}
                aria-pressed={v}
                aria-label={`Série ${s + 1} de ${ex.name}`}
                onClick={() => toggle(i, s)}
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  display: 'grid',
                  placeItems: 'center',
                  fontWeight: 700,
                  background: v ? 'var(--success)' : 'var(--surface-2)',
                  color: v ? 'var(--on-accent)' : 'var(--text)'
                }}
              >
                {v ? <Check size={20} /> : s + 1}
              </button>
            ))}
          </div>
        </section>
      ))}

      <button className="btn-primary" onClick={finish}>
        Finalizar treino
      </button>

      {rest && <RestTimer key={rest.key} seconds={rest.sec} onClose={() => setRest(null)} />}
    </main>
  );
}
