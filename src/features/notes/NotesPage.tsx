import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { isToday, isYesterday } from 'date-fns';
import { CheckSquare, ListChecks, Pin, Square, StickyNote } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { Mascot } from '../../components/brand/Mascot';
import { IconBadge } from '../../components/ui/ListRow';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchInput } from '../../components/ui/SearchInput';
import { SkeletonCards } from '../../components/ui/Skeleton';
import { usePhotoURL } from '../../components/usePhotoURL';
import type { Note } from '../../db/types';
import { capitalize, fmtDayHeader } from '../../domain/dates';
import { useProfile } from '../../hooks/useProfile';
import { noteRepo } from '../../repos/noteRepo';
import { noteBg } from './noteColors';
import styles from './NotesPage.module.css';
import { VoiceNoteButton } from '../voice/VoiceNote';

/** "Hoje • 05:20", "Ontem • 19:40", "Seg, 7 de dez • 21:15" */
function relativeDate(iso: string) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const day = isToday(d) ? 'Hoje' : isYesterday(d) ? 'Ontem' : capitalize(fmtDayHeader(d).replace('.', ''));
  return `${day} • ${time}`;
}

/** Valor que só muda depois de `ms` sem alterações. */
function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function NotesPage() {
  const navigate = useNavigate();
  const profile = useProfile();
  const [query, setQuery] = useState('');
  const q = useDebounced(query, 200);
  const notes = useLiveQuery(() => noteRepo.list(q), [q]);
  const empty = notes?.length === 0 && !q;

  return (
    <div className="screen stack">
      <PageHeader title="Notas" actions={<VoiceNoteButton />} />
      <SearchInput value={query} onChange={setQuery} placeholder="Buscar nas notas" />

      {!notes && <SkeletonCards count={3} height={96} />}

      {notes?.length === 0 &&
        (q ? (
          <p className={styles.none}>Nenhuma nota com “{q}”.</p>
        ) : (
          <EmptyState
            illustration={profile?.mascotEnabled !== false ? <Mascot state="focado" size={120} decorative animate={profile?.animationsEnabled !== false} /> : undefined}
            icon={StickyNote}
            title="Nenhuma nota ainda"
            description="Guarde ideias, listas e anotações. Também dá para ditar pelo microfone."
            actionLabel="Nova nota"
            onAction={() => navigate('/notas/nova')}
          />
        ))}

      <div className={styles.grid}>
        {notes?.map((n) => (
          <NoteCard key={n.id} note={n} onOpen={() => navigate(`/notas/${n.id}`)} />
        ))}
      </div>

      {!empty && <Fab label="Nova nota" onClick={() => navigate('/notas/nova')} />}
    </div>
  );
}

export function NoteCard({ note, onOpen }: { note: Note; onOpen: () => void }) {
  const cover = usePhotoURL(note.photos[0]?.path);
  const isList = note.checklist.length > 0 && !note.body;
  return (
    <button className={styles.card} style={{ background: noteBg(note.color) }} onClick={onOpen}>
      {cover && <img src={cover} alt="" className={styles.cover} loading="lazy" />}
      <div className={styles.inner}>
        <div className={styles.head}>
          <IconBadge icon={isList ? ListChecks : StickyNote} size={36} />
          {note.pinned && <Pin size={16} className={styles.pin} aria-label="Fixada" />}
        </div>
        {note.title && <h2 className={styles.title}>{note.title}</h2>}
        {note.body && <p className={styles.body}>{note.body}</p>}
        {note.checklist.slice(0, 4).map((c) => (
          <span key={c.id} className={styles.check} style={{ opacity: c.done ? 0.6 : 1 }}>
            {c.done ? <CheckSquare size={14} color="var(--success)" aria-label="feito" /> : <Square size={14} aria-label="a fazer" />}
            <span className="ellipsis" style={{ textDecoration: c.done ? 'line-through' : undefined }}>{c.text}</span>
          </span>
        ))}
        {note.checklist.length > 4 && <span className="label">+{note.checklist.length - 4} itens</span>}
        {!note.title && !note.body && !note.checklist.length && <span className="label">Nota vazia</span>}
        <span className={styles.date}>{relativeDate(note.updatedAt)}</span>
      </div>
    </button>
  );
}
