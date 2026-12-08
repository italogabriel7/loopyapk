import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Bell, CalendarClock, Copy } from 'lucide-react';
import { useConfirm } from '../../components/ConfirmDialog';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { Chips } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import type { RoutineBlock } from '../../db/types';
import { minutesOf, WEEK_ORDER, WEEKDAY_NAMES, WEEKDAY_SHORT } from '../../domain/dates';
import { ROUTINE_LABEL, routineColor, routineRepo } from '../../repos/routineRepo';
import { scheduleRoutineBlock } from '../../services/notifications';
import { RoutineBlockSheet } from './RoutineBlockSheet';
import styles from './RoutinePage.module.css';

const START_H = 5;
const END_H = 24;
const PX_PER_MIN = 0.8; // 48 px por hora

export default function RoutinePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [weekday, setWeekday] = useState(new Date().getDay());
  const blocks = useLiveQuery(() => routineRepo.byWeekday(weekday), [weekday]);
  const [sheet, setSheet] = useState<{ block?: RoutineBlock } | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyTo, setCopyTo] = useState<number[]>([]);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const top = (t: string) => Math.max(0, minutesOf(t) - START_H * 60) * PX_PER_MIN;
  const height = (b: RoutineBlock) => {
    const s = Math.max(minutesOf(b.startTime), START_H * 60);
    const e = b.endTime <= b.startTime ? END_H * 60 : minutesOf(b.endTime);
    return Math.max(22, (e - s) * PX_PER_MIN);
  };
  const isToday = weekday === now.getDay();
  const nowTop = (now.getHours() * 60 + now.getMinutes() - START_H * 60) * PX_PER_MIN;

  const doCopy = async () => {
    const ok = await confirm({
      title: 'Copiar dia?',
      message: `Os blocos de ${WEEKDAY_NAMES[weekday]} vão substituir os de: ${copyTo.map((d) => WEEKDAY_NAMES[d]).join(', ')}.`,
      confirmLabel: 'Copiar'
    });
    if (!ok) return;
    await routineRepo.copyDay(weekday, copyTo);
    for (const d of copyTo) for (const b of await routineRepo.byWeekday(d)) if (b.remind) await scheduleRoutineBlock(b);
    setCopyOpen(false);
    toast.show('Rotina copiada');
  };

  return (
    <div className="screen stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="display">Rotina semanal</h1>
        <button
          className="link-btn row"
          disabled={!blocks?.length}
          onClick={() => {
            setCopyTo([]);
            setCopyOpen(true);
          }}
        >
          <Copy size={16} /> Copiar dia
        </button>
      </header>

      <div className="scroll-x" role="tablist" aria-label="Dia da semana">
        {WEEK_ORDER.map((d) => (
          <button
            key={d}
            role="tab"
            aria-selected={d === weekday}
            className="pill"
            style={d === weekday ? { background: 'var(--accent-fill)', color: 'var(--on-accent)' } : undefined}
            onClick={() => setWeekday(d)}
          >
            {WEEKDAY_SHORT[d]}
          </button>
        ))}
      </div>

      {blocks?.length === 0 ? (
        <EmptyState icon={CalendarClock} text={`Nenhum bloco na ${WEEKDAY_NAMES[weekday].toLowerCase()}.`} actionLabel="Adicionar bloco" onAction={() => setSheet({})} />
      ) : (
        <div className={`card ${styles.timeline}`} style={{ height: (END_H - START_H) * 60 * PX_PER_MIN + 16 }}>
          {Array.from({ length: END_H - START_H + 1 }, (_, i) => (
            <div key={i} className={styles.hour} style={{ top: 8 + i * 60 * PX_PER_MIN }}>
              <span className="label">{String(START_H + i).padStart(2, '0')}:00</span>
            </div>
          ))}
          {isToday && nowTop > 0 && <div className={styles.now} style={{ top: 8 + nowTop }} aria-label="Agora" />}
          {blocks?.map((b) => (
            <button
              key={b.id}
              className={styles.block}
              style={{ top: 8 + top(b.startTime), height: height(b), background: routineColor(b.type) }}
              onClick={() => setSheet({ block: b })}
            >
              <span className={styles.blockTitle}>
                {b.title || ROUTINE_LABEL[b.type]} {b.remind && <Bell size={12} aria-label="com lembrete" />}
              </span>
              <span className={styles.blockTime}>
                {b.startTime}–{b.endTime}
              </span>
            </button>
          ))}
        </div>
      )}

      <Fab label="Adicionar bloco" onClick={() => setSheet({})} />
      <RoutineBlockSheet open={!!sheet} onClose={() => setSheet(null)} weekday={weekday} block={sheet?.block} />

      <Sheet
        open={copyOpen}
        onClose={() => setCopyOpen(false)}
        title={`Copiar ${WEEKDAY_NAMES[weekday]} para…`}
        footer={
          <button className="btn-primary" disabled={!copyTo.length} onClick={doCopy}>
            Copiar
          </button>
        }
      >
        <Chips
          multiple
          options={WEEK_ORDER.filter((d) => d !== weekday).map((d) => ({ value: d, label: WEEKDAY_NAMES[d] }))}
          value={copyTo}
          onChange={(v) => setCopyTo(v as number[])}
        />
      </Sheet>
    </div>
  );
}
