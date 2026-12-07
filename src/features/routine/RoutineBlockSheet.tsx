import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Chips, FormField, Switch, TextInput, TimeInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import type { RoutineBlock, RoutineType } from '../../db/types';
import { WEEKDAY_NAMES } from '../../domain/dates';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { ROUTINE_LABEL, ROUTINE_TYPES, routineColor, routineRepo } from '../../repos/routineRepo';
import { cancelEvent, scheduleRoutineBlock } from '../../services/notifications';

interface Props {
  open: boolean;
  onClose: () => void;
  weekday: number;
  block?: RoutineBlock | null;
}

export function RoutineBlockSheet({ open, onClose, weekday, block }: Props) {
  const undoDelete = useUndoDelete();
  const [type, setType] = useState<RoutineType>('FACULDADE');
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('09:00');
  const [remind, setRemind] = useState(false);

  useEffect(() => {
    if (!open) return;
    setType(block?.type ?? 'FACULDADE');
    setTitle(block?.title ?? '');
    setStart(block?.startTime ?? '08:00');
    setEnd(block?.endTime ?? '09:00');
    setRemind(block?.remind ?? false);
  }, [open, block]);

  const valid = start && end && start !== end;

  const save = async () => {
    const data = { weekday: block?.weekday ?? weekday, type, title: title.trim(), startTime: start, endTime: end, remind };
    let saved: RoutineBlock;
    if (block) {
      await routineRepo.update(block.id, data);
      saved = { ...block, ...data };
    } else saved = await routineRepo.create(data);
    await scheduleRoutineBlock(saved);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={block ? 'Editar bloco' : `Novo bloco · ${WEEKDAY_NAMES[weekday]}`}
      footer={
        <>
          {block && (
            <button
              className="btn-ghost text-danger"
              aria-label="Excluir bloco"
              onClick={async () => {
                onClose();
                await undoDelete(routineRepo, block.id, 'Bloco excluído', {
                  onRemove: () => cancelEvent(block.id),
                  onRestore: () => scheduleRoutineBlock(block)
                });
              }}
            >
              <Trash2 size={18} />
            </button>
          )}
          <button className="btn-primary" disabled={!valid} onClick={save}>
            Salvar
          </button>
        </>
      }
    >
      <div className="form-stack">
        <FormField label="Tipo">
          <Chips options={ROUTINE_TYPES.map((t) => ({ value: t, label: ROUTINE_LABEL[t], color: routineColor(t) }))} value={type} onChange={(v) => setType(v as RoutineType)} />
        </FormField>
        <FormField label="Título (opcional)">
          <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Cálculo II" />
        </FormField>
        <div className="grid-2">
          <FormField label="Início">
            <TimeInput value={start} onChange={(e) => setStart(e.target.value)} />
          </FormField>
          <FormField label="Fim" hint={end < start ? 'Termina no dia seguinte' : undefined}>
            <TimeInput value={end} onChange={(e) => setEnd(e.target.value)} />
          </FormField>
        </div>
        <Switch label="Lembrar no início (toda semana)" checked={remind} onChange={setRemind} />
      </div>
    </Sheet>
  );
}
