import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckSquare, Pin, Search, Square, StickyNote } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { usePhotoURL } from '../../components/usePhotoURL';
import type { Note } from '../../db/types';
import { noteRepo } from '../../repos/noteRepo';
import { noteBg } from './noteColors';
import styles from './NotesPage.module.css';
import { VoiceNoteButton } from '../voice/VoiceNote';

export default function NotesPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const notes = useLiveQuery(() => noteRepo.list(query), [query]);

  return (
    <div className="screen stack">
      <header className="page-header">
        <h1 className="display">Notas</h1>
        <VoiceNoteButton />
      </header>
      <div style={{ position: 'relative' }}>
        <Search size={18} style={{ position: 'absolute', left: 14, top: 15, color: 'var(--text-2)' }} aria-hidden />
        <input className="input" style={{ paddingLeft: 40 }} type="search" placeholder="Buscar nas notas" aria-label="Buscar nas notas" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {notes?.length === 0 &&
        (query ? (
          <p className="body muted">Nenhuma nota com “{query}”.</p>
        ) : (
          <EmptyState icon={StickyNote} text="Nenhuma nota ainda." actionLabel="Nova nota" onAction={() => navigate('/notas/nova')} />
        ))}

      <div className={styles.grid}>
        {notes?.map((n) => (
          <NoteCard key={n.id} note={n} onOpen={() => navigate(`/notas/${n.id}`)} />
        ))}
      </div>

      <Fab label="Nova nota" onClick={() => navigate('/notas/nova')} />
    </div>
  );
}

export function NoteCard({ note, onOpen }: { note: Note; onOpen: () => void }) {
  const cover = usePhotoURL(note.photos[0]?.path);
  return (
    <button className={styles.card} style={{ background: noteBg(note.color) }} onClick={onOpen}>
      {cover && <img src={cover} alt="" className={styles.cover} />}
      <div className={styles.inner}>
        {note.pinned && <Pin size={14} className={styles.pin} aria-label="Fixada" />}
        {note.title && <h3 className="title-md">{note.title}</h3>}
        {note.body && <p className={`body ${styles.body}`}>{note.body}</p>}
        {note.checklist.slice(0, 4).map((c) => (
          <span key={c.id} className="row body" style={{ gap: 6, opacity: c.done ? 0.6 : 1 }}>
            {c.done ? <CheckSquare size={14} /> : <Square size={14} />}
            <span className="ellipsis" style={{ textDecoration: c.done ? 'line-through' : undefined }}>{c.text}</span>
          </span>
        ))}
        {note.checklist.length > 4 && <span className="label">+{note.checklist.length - 4} itens</span>}
        {!note.title && !note.body && !note.checklist.length && <span className="label">Nota vazia</span>}
      </div>
    </button>
  );
}
