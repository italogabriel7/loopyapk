import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, isSameDay, startOfDay, startOfMonth } from 'date-fns';
import { CalendarDays, Circle, CheckCircle2, Repeat } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { capitalize, fmtDayHeader, toDay } from '../../domain/dates';
import { occursOn } from '../../domain/recurrence';
import { eventRepo, type Occurrence } from '../../repos/eventRepo';
import { cancelEvent, scheduleEvent } from '../../services/notifications';
import { MonthCalendar } from './MonthCalendar';
import { VoiceNoteButton } from '../voice/VoiceNote';

type Tab = 'lista' | 'mes';

export const fmtHour = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export default function AgendaPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('aba') === 'mes' ? 'mes' : 'lista';
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => new Date());

  const from = startOfDay(new Date());
  const list = useLiveQuery(() => eventRepo.occurrences(from, addDays(from, 60)), [from.getTime()]);
  const all = useLiveQuery(() => eventRepo.all(), []) ?? [];
  const dayList = useLiveQuery(() => eventRepo.occurrences(startOfDay(selected), addDays(startOfDay(selected), 1)), [selected.getTime()]) ?? [];

  const setTab = (t: Tab) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (t === 'mes') n.set('aba', 'mes');
      else n.delete('aba');
      return n;
    }, { replace: true });

  const groups = new Map<string, Occurrence[]>();
  for (const o of list ?? []) {
    const k = toDay(o.at);
    groups.set(k, [...(groups.get(k) ?? []), o]);
  }

  const newAt = tab === 'mes' ? `/agenda/novo?data=${toDay(selected)}` : '/agenda/novo';

  return (
    <div className="screen stack">
      <header className="page-header">
        <h1 className="display">Agenda</h1>
        <VoiceNoteButton />
      </header>
      <SegmentedControl options={[{ value: 'lista', label: 'Lista' }, { value: 'mes', label: 'Mês' }]} value={tab} onChange={setTab} />

      {tab === 'lista' ? (
        <>
          {list?.length === 0 && <EmptyState icon={CalendarDays} text="Nenhum compromisso nos próximos 60 dias." actionLabel="Novo compromisso" onAction={() => navigate('/agenda/novo')} />}
          {[...groups.entries()].map(([k, occ]) => (
            <section key={k} className="stack" style={{ gap: 8 }}>
              <h2 className="label" style={{ marginTop: 4 }}>
                {isSameDay(occ[0].at, new Date()) ? 'Hoje' : isSameDay(occ[0].at, addDays(new Date(), 1)) ? 'Amanhã' : capitalize(fmtDayHeader(occ[0].at))}
              </h2>
              <div className="card list" style={{ padding: '4px 16px' }}>
                {occ.map((o) => (
                  <EventRow key={o.event.id + o.at.toISOString()} o={o} />
                ))}
              </div>
            </section>
          ))}
        </>
      ) : (
        <>
          <MonthCalendar
            month={month}
            onMonth={setMonth}
            selected={selected}
            onSelect={(d) => {
              setSelected(d);
              if (d.getMonth() !== month.getMonth()) setMonth(startOfMonth(d));
            }}
            hasEvents={(d) => all.some((e) => occursOn(e, d))}
          />
          <h2 className="label">{capitalize(fmtDayHeader(selected))}</h2>
          {dayList.length === 0 ? (
            <EmptyState icon={CalendarDays} text="Nada marcado neste dia." actionLabel="Novo compromisso" onAction={() => navigate(newAt)} />
          ) : (
            <div className="card list" style={{ padding: '4px 16px' }}>
              {dayList.map((o) => (
                <EventRow key={o.event.id + o.at.toISOString()} o={o} />
              ))}
            </div>
          )}
        </>
      )}

      <Fab label="Novo compromisso" onClick={() => navigate(newAt)} />
    </div>
  );
}

function EventRow({ o }: { o: Occurrence }) {
  const navigate = useNavigate();
  const e = o.event;
  const toggleDone = async () => {
    await eventRepo.update(e.id, { done: !e.done });
    if (!e.done) await cancelEvent(e.id);
    else await scheduleEvent({ ...e, done: false });
  };
  return (
    <div className="list-item">
      <span style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, background: e.color ?? 'var(--accent)' }} aria-hidden />
      <button className="grow" style={{ textAlign: 'left', color: 'var(--text)', minHeight: 44 }} onClick={() => navigate(`/agenda/${e.id}`)}>
        <div className="body-lg ellipsis" style={{ textDecoration: e.done ? 'line-through' : undefined, color: e.done ? 'var(--success)' : undefined }}>
          {e.title}
        </div>
        <div className="label row" style={{ gap: 4 }}>
          {e.allDay ? 'Dia todo' : fmtHour(o.at)}
          {e.end && !e.allDay ? ` – ${fmtHour(new Date(new Date(e.end).getTime() + (o.at.getTime() - new Date(e.start).getTime())))}` : ''}
          {e.repeat !== 'none' && <Repeat size={12} aria-label="Repete" />}
        </div>
      </button>
      <button className="icon-btn" aria-label={e.done ? 'Marcar como pendente' : 'Marcar como concluído'} onClick={toggleDone}>
        {e.done ? <CheckCircle2 size={22} color="var(--success)" /> : <Circle size={22} color="var(--text-2)" />}
      </button>
    </div>
  );
}
