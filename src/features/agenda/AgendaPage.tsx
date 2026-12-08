import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, isSameDay, startOfDay, startOfMonth } from 'date-fns';
import { CalendarDays, Repeat } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { Mascot } from '../../components/brand/Mascot';
import { Checkbox } from '../../components/ui/Checkbox';
import { IconBadge, ListRow } from '../../components/ui/ListRow';
import { PageHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SkeletonCards } from '../../components/ui/Skeleton';
import { capitalize, fmtLong, toDay } from '../../domain/dates';
import { occursOn } from '../../domain/recurrence';
import { useProfile } from '../../hooks/useProfile';
import { eventRepo, type Occurrence } from '../../repos/eventRepo';
import { cancelEvent, scheduleEvent } from '../../services/notifications';
import { MonthCalendar } from './MonthCalendar';
import { VoiceNoteButton } from '../voice/VoiceNote';
import styles from './AgendaPage.module.css';

type Tab = 'lista' | 'mes';

export const fmtHour = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** "Hoje • Terça, 8 de dezembro" */
const dayTitle = (d: Date) => {
  const long = capitalize(fmtLong(d));
  if (isSameDay(d, new Date())) return `Hoje • ${long}`;
  if (isSameDay(d, addDays(new Date(), 1))) return `Amanhã • ${long}`;
  return long;
};

export default function AgendaPage() {
  const navigate = useNavigate();
  const profile = useProfile();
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
  const listEmpty = tab === 'lista' && list?.length === 0;
  const mascotOn = profile?.mascotEnabled !== false;

  return (
    <div className="screen stack">
      <PageHeader title="Agenda" actions={<VoiceNoteButton />} />
      <SegmentedControl ariaLabel="Visualização da agenda" options={[{ value: 'lista', label: 'Lista' }, { value: 'mes', label: 'Mês' }]} value={tab} onChange={setTab} />

      {tab === 'lista' ? (
        <>
          {!list && <SkeletonCards count={3} />}
          {listEmpty && (
            <EmptyState
              illustration={mascotOn ? <Mascot state="planejando" size={120} decorative animate={profile?.animationsEnabled !== false} /> : undefined}
              icon={CalendarDays}
              title="Nada marcado nos próximos 60 dias"
              description="Seus compromissos, aulas e lembretes aparecem aqui."
              actionLabel="Novo compromisso"
              onAction={() => navigate('/agenda/novo')}
            />
          )}
          {[...groups.entries()].map(([k, occ]) => (
            <section key={k} className="stack" style={{ gap: 8 }} aria-label={dayTitle(occ[0].at)}>
              <h2 className={styles.dayTitle}>{dayTitle(occ[0].at)}</h2>
              <div className="card" style={{ paddingTop: 4, paddingBottom: 4 }}>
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
          <h2 className={styles.dayTitle}>{dayTitle(selected)}</h2>
          {dayList.length === 0 ? (
            <p className={styles.dayEmpty}>Nada marcado neste dia. Toque em + para criar.</p>
          ) : (
            <div className="card" style={{ paddingTop: 4, paddingBottom: 4 }}>
              {dayList.map((o) => (
                <EventRow key={o.event.id + o.at.toISOString()} o={o} />
              ))}
            </div>
          )}
        </>
      )}

      {/* no estado vazio a ação fica só no botão do EmptyState */}
      {!listEmpty && <Fab label="Novo compromisso" onClick={() => navigate(newAt)} />}
    </div>
  );
}

function EventRow({ o }: { o: Occurrence }) {
  const navigate = useNavigate();
  const e = o.event;
  const toggleDone = async (done: boolean) => {
    await eventRepo.update(e.id, { done });
    if (done) await cancelEvent(e.id);
    else await scheduleEvent({ ...e, done: false });
  };
  const end = e.end && !e.allDay ? fmtHour(new Date(new Date(e.end).getTime() + (o.at.getTime() - new Date(e.start).getTime()))) : null;
  return (
    <ListRow
      onClick={() => navigate(`/agenda/${e.id}`)}
      ariaLabel={`${e.title}, ${e.allDay ? 'dia todo' : fmtHour(o.at)}${e.done ? ', concluído' : ''}. Editar`}
      leading={
        <>
          <span className={styles.time}>{e.allDay ? 'Dia todo' : fmtHour(o.at)}</span>
          <IconBadge icon={CalendarDays} color={e.color ?? 'var(--lilac)'} />
        </>
      }
      title={<span className={e.done ? styles.done : undefined}>{e.title}</span>}
      subtitle={
        <span className="row" style={{ gap: 4, display: 'inline-flex' }}>
          {e.allDay ? 'Dia todo' : end ? `${fmtHour(o.at)} – ${end}` : fmtHour(o.at)}
          {e.repeat !== 'none' && <Repeat size={12} aria-label="Repete" />}
          {e.description ? ` · ${e.description}` : ''}
        </span>
      }
      trailing={<Checkbox checked={e.done} onChange={(v) => void toggleDone(v)} label={e.done ? `${e.title}: marcar como pendente` : `${e.title}: marcar como concluído`} />}
    />
  );
}
