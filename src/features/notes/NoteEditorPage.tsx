import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Check, Palette, Pin, PinOff, Plus, Trash2, X } from 'lucide-react';
import { PhotoPicker } from '../../components/PhotoPicker';
import { Sheet } from '../../components/Sheet';
import type { ChecklistItem, Note, NoteColor, PhotoRef } from '../../db/types';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { newId } from '../../repos/base';
import { isNoteEmpty, noteRepo } from '../../repos/noteRepo';
import { NOTE_COLORS, noteBg } from './noteColors';
import { useConfirm } from '../../components/ConfirmDialog';
import styles from './NoteEditorPage.module.css';

type Draft = Pick<Note, 'title' | 'body' | 'checklist' | 'color' | 'pinned' | 'photos'>;
const EMPTY: Draft = { title: '', body: '', checklist: [], color: 'default', pinned: false, photos: [] };

/** /notas/:id ("nova" cria). Salva sozinho 500 ms depois de cada alteração. */
export default function NoteEditorPage() {
  const { id = 'nova' } = useParams();
  const [loaded, setLoaded] = useState<{ id: string; draft: Draft; exists: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    if (id === 'nova') {
      setLoaded({ id: newId(), draft: EMPTY, exists: false });
    } else {
      void noteRepo.get(id).then((n) => {
        if (!alive) return;
        setLoaded(n ? { id: n.id, draft: { title: n.title, body: n.body, checklist: n.checklist, color: n.color, pinned: n.pinned, photos: n.photos }, exists: true } : null);
        if (!n) setLoaded({ id, draft: EMPTY, exists: false });
      });
    }
    return () => {
      alive = false;
    };
  }, [id]);

  if (!loaded) return null;
  return <Editor key={loaded.id} noteId={loaded.id} initial={loaded.draft} exists={loaded.exists} />;
}

function Editor({ noteId, initial, exists }: { noteId: string; initial: Draft; exists: boolean }) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const undoDelete = useUndoDelete();
  const [draft, setDraft] = useState<Draft>(initial);
  const [palette, setPalette] = useState(false);
  const created = useRef(exists);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const latest = useRef(draft);
  latest.current = draft;
  const newItemRef = useRef<HTMLInputElement>(null);

  const deleted = useRef(false);
  const persist = useCallback(async () => {
    clearTimeout(timer.current);
    if (deleted.current) return;
    const d = latest.current;
    if (!created.current) {
      if (isNoteEmpty(d)) return;
      created.current = true;
      await noteRepo.create({ id: noteId, ...d });
      navigate(`/notas/${noteId}`, { replace: true });
    } else {
      await noteRepo.update(noteId, d);
    }
  }, [navigate, noteId]);

  // debounce de 500 ms
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) {
      dirty.current = true;
      return;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void persist(), 500);
  }, [draft, persist]);

  // salva o que faltar ao sair
  useEffect(() => () => void persist(), [persist]);

  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const setItem = (i: number, p: Partial<ChecklistItem>) => set({ checklist: draft.checklist.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= draft.checklist.length) return;
    const n = [...draft.checklist];
    [n[i], n[j]] = [n[j], n[i]];
    set({ checklist: n });
  };
  const addItem = () => {
    set({ checklist: [...draft.checklist, { id: newId(), text: '', done: false }] });
    setTimeout(() => newItemRef.current?.focus(), 0);
  };

  const remove = async () => {
    if (created.current && !(await confirm({ title: 'Excluir nota?', message: 'Você pode desfazer logo em seguida.', confirmLabel: 'Excluir', danger: true }))) return;
    clearTimeout(timer.current);
    deleted.current = true; // não salvar de novo ao desmontar
    if (!created.current) return navigate(-1);
    await noteRepo.update(noteId, latest.current);
    navigate('/notas', { replace: true });
    await undoDelete(noteRepo, noteId, 'Nota excluída');
  };

  return (
    <main className={`screen screen--full ${styles.page}`} style={{ background: noteBg(draft.color) }}>
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <span className="grow" />
        <button className="icon-btn" aria-label={draft.pinned ? 'Desafixar' : 'Fixar'} aria-pressed={draft.pinned} onClick={() => set({ pinned: !draft.pinned })}>
          {draft.pinned ? <PinOff size={22} color="var(--accent)" /> : <Pin size={22} />}
        </button>
        <button className="icon-btn" aria-label="Cor da nota" onClick={() => setPalette(true)}>
          <Palette size={22} />
        </button>
        <button className="icon-btn text-danger" aria-label="Excluir nota" onClick={remove}>
          <Trash2 size={22} />
        </button>
      </header>

      <input className={styles.title} placeholder="Título" value={draft.title} onChange={(e) => set({ title: e.target.value })} aria-label="Título" />
      <textarea
        className={styles.body}
        placeholder="Escreva aqui…"
        value={draft.body}
        onChange={(e) => set({ body: e.target.value })}
        aria-label="Texto da nota"
        rows={Math.max(4, draft.body.split('\n').length + 1)}
      />

      <section className="stack" style={{ gap: 4 }}>
        {draft.checklist.map((c, i) => (
          <div key={c.id} className="row">
            <button className={styles.check} aria-label={c.done ? 'Desmarcar' : 'Marcar'} aria-pressed={c.done} onClick={() => setItem(i, { done: !c.done })}>
              {c.done && <Check size={16} />}
            </button>
            <input
              ref={i === draft.checklist.length - 1 ? newItemRef : undefined}
              className={styles.item}
              style={{ textDecoration: c.done ? 'line-through' : undefined, opacity: c.done ? 0.6 : 1 }}
              value={c.text}
              placeholder="Item"
              aria-label={`Item ${i + 1}`}
              onChange={(e) => setItem(i, { text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addItem();
                }
              }}
            />
            <button className="icon-btn" aria-label="Subir item" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
            <button className="icon-btn" aria-label="Descer item" disabled={i === draft.checklist.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
            <button className="icon-btn" aria-label="Remover item" onClick={() => set({ checklist: draft.checklist.filter((_, j) => j !== i) })}><X size={16} /></button>
          </div>
        ))}
        <button className="link-btn row" style={{ alignSelf: 'flex-start' }} onClick={addItem}>
          <Plus size={18} /> Adicionar item
        </button>
      </section>

      <PhotoPicker value={draft.photos} onChange={(photos: PhotoRef[]) => set({ photos })} table="notes" recordId={noteId} max={10} />
      <p className="label" style={{ textAlign: 'center' }}>Salvo automaticamente</p>

      <Sheet open={palette} onClose={() => setPalette(false)} title="Cor da nota">
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          {NOTE_COLORS.map((c) => (
            <button
              key={c.value}
              aria-label={c.label}
              aria-pressed={draft.color === c.value}
              onClick={() => {
                set({ color: c.value as NoteColor });
                setPalette(false);
              }}
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: noteBg(c.value),
                border: '2px solid var(--divider)',
                outline: draft.color === c.value ? '3px solid var(--accent)' : 'none',
                outlineOffset: 2
              }}
            />
          ))}
        </div>
      </Sheet>
    </main>
  );
}
