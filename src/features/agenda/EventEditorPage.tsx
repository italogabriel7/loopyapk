import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { Chips, DateInput, FormField, SelectInput, Switch, TextInput, TimeInput } from '../../components/FormField';
import { useToast } from '../../components/Toast';
import type { AgendaEvent, Repeat } from '../../db/types';
import { atTime, toDay, toTime } from '../../domain/dates';
import { REPEAT_LABEL } from '../../domain/recurrence';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { eventRepo } from '../../repos/eventRepo';
import { useConfirm } from '../../components/ConfirmDialog';
import { cancelEvent, scheduleEvent, snoozeEvent } from '../../services/notifications';

export const EVENT_COLORS = ['#A78BFA', '#E2FF1F', '#FF5A1F', '#5B8DEF', '#2EC5FF', '#3DDC84', '#8E7CFF', '#FF4D4F'];
const REMINDERS = [
  { value: 0, label: 'Na hora' },
  { value: 10, label: '10 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 h' },
  { value: 1440, label: '1 dia' }
];

/** /agenda/novo e /agenda/:id (também trata ?concluir=1 e ?adiar=10 vindos da notificação). */
export default function EventEditorPage() {
  const { id } = useParams();
  const event = useLiveQuery(async () => (id ? (await eventRepo.get(id)) ?? null : null), [id]);
  if (id && event === undefined) return null;
  if (id && event === null) return <Gone />;
  return <Editor key={event?.id ?? 'novo'} event={event ?? null} />;
}

function Gone() {
  const navigate = useNavigate();
  return (
    <main className="screen screen--full stack">
      <p className="body">Compromisso não encontrado (talvez tenha sido excluído).</p>
      <button className="btn-primary" onClick={() => navigate('/agenda', { replace: true })}>Ir para a agenda</button>
    </main>
  );
}

function Editor({ event }: { event: AgendaEvent | null }) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const undoDelete = useUndoDelete();
  const [params, setParams] = useSearchParams();
  const start = event ? new Date(event.start) : null;
  const end = event?.end ? new Date(event.end) : null;
  const initialDay = params.get('data') ?? toDay(new Date());
  const defaultTime = (() => {
    const d = new Date(Date.now() + 60 * 60_000);
    return `${String(d.getHours()).padStart(2, '0')}:00`;
  })();

  const [title, setTitle] = useState(event?.title ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [day, setDay] = useState(start ? toDay(start) : initialDay);
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [from, setFrom] = useState(start ? toTime(start) : defaultTime);
  const [to, setTo] = useState(end ? toTime(end) : '');
  const [remind, setRemind] = useState<number[]>(event?.remindMinutesBefore ?? [0]);
  const [repeat, setRepeat] = useState<Repeat>(event?.repeat ?? 'none');
  const [color, setColor] = useState(event?.color ?? EVENT_COLORS[0]);
  const [done, setDone] = useState(event?.done ?? false);
  const handled = useRef(false);

  // Ações vindas da notificação com o app fechado.
  useEffect(() => {
    if (!event || handled.current) return;
    const concluir = params.get('concluir') === '1';
    const adiar = Number(params.get('adiar') ?? 0);
    if (!concluir && !adiar) return;
    handled.current = true;
    void (async () => {
      if (concluir) {
        await eventRepo.update(event.id, { done: true });
        await cancelEvent(event.id);
        setDone(true);
        toast.show('Compromisso concluído');
      } else if (adiar) {
        await snoozeEvent(event, adiar);
        toast.show(`Lembrete adiado ${adiar} min`);
      }
      setParams({}, { replace: true });
    })();
  }, [event, params, setParams, toast]);

  const valid = title.trim() && day && (allDay || from) && (!to || allDay || to > from);

  const save = async () => {
    if (!valid) return;
    const startDate = allDay ? atTime(day, '00:00') : atTime(day, from);
    const endDate = !allDay && to ? atTime(day, to) : null;
    const data = {
      title: title.trim(),
      description: description.trim() || null,
      start: startDate.toISOString(),
      end: endDate?.toISOString() ?? null,
      allDay,
      remindMinutesBefore: [...remind].sort((a, b) => a - b),
      repeat,
      color,
      done
    };
    let saved: AgendaEvent;
    if (event) {
      await eventRepo.update(event.id, data);
      saved = { ...event, ...data };
    } else {
      saved = await eventRepo.create({ ...data, pushIds: [] });
    }
    // reagenda os pushes (apaga os pendentes e cria de novo)
    await scheduleEvent(saved);
    navigate(-1);
  };

  const remove = async () => {
    if (!event) return;
    if (!(await confirm({ title: 'Excluir compromisso?', message: `“${event.title}” e os lembretes dele serão apagados.`, confirmLabel: 'Excluir', danger: true }))) return;
    navigate('/agenda', { replace: true });
    await undoDelete(eventRepo, event.id, 'Compromisso excluído', {
      onRemove: () => cancelEvent(event.id),
      onRestore: async () => {
        const e = await eventRepo.get(event.id);
        if (e) await scheduleEvent(e);
      }
    });
  };

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="display">{event ? 'Compromisso' : 'Novo compromisso'}</h1>
        {event && (
          <button className="icon-btn text-danger" aria-label="Excluir compromisso" onClick={remove}>
            <Trash2 size={20} />
          </button>
        )}
      </header>

      <div className="form-stack">
        <FormField label="Título">
          <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Dentista" autoFocus={!event} />
        </FormField>
        <FormField label="Descrição">
          <textarea className="input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Opcional" />
        </FormField>
        <FormField label="Data">
          <DateInput value={day} onChange={(e) => setDay(e.target.value)} required />
        </FormField>
        <Switch label="Dia inteiro" checked={allDay} onChange={setAllDay} />
        {!allDay && (
          <div className="grid-2">
            <FormField label="Início">
              <TimeInput value={from} onChange={(e) => setFrom(e.target.value)} required />
            </FormField>
            <FormField label="Fim (opcional)">
              <TimeInput value={to} onChange={(e) => setTo(e.target.value)} />
            </FormField>
          </div>
        )}
        <FormField label={allDay ? 'Lembretes (base: 08:00 do dia)' : 'Lembretes'}>
          <Chips multiple options={REMINDERS} value={remind} onChange={(v) => setRemind(v as number[])} />
        </FormField>
        <FormField label="Repetição">
          <SelectInput value={repeat} onChange={setRepeat} options={(Object.keys(REPEAT_LABEL) as Repeat[]).map((r) => ({ value: r, label: REPEAT_LABEL[r] }))} />
        </FormField>
        <FormField label="Cor">
          <div className="row wrap">
            {EVENT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Cor ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                style={{ width: 40, height: 40, borderRadius: '50%', background: c, outline: color === c ? '3px solid var(--text)' : 'none', outlineOffset: 2 }}
              />
            ))}
          </div>
        </FormField>
        {event && <Switch label="Concluído" checked={done} onChange={setDone} />}
      </div>

      <button className="btn-primary" disabled={!valid} onClick={save}>
        Salvar
      </button>
    </main>
  );
}
