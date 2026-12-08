import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Mic, Square } from 'lucide-react';
import { DateInput, FormField, TextInput, TimeInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { useUndoToast } from '../../components/ui/UndoToast';
import { atTime, toDay, toTime } from '../../domain/dates';
import { audioExt, MAX_RECORD_SEC, type VoiceResult } from '../../domain/voice';
import { aiMessage, invokeAI } from '../../lib/ai';
import { eventRepo } from '../../repos/eventRepo';
import { noteRepo } from '../../repos/noteRepo';
import { scheduleEvent } from '../../services/notifications';
import { EVENT_COLORS } from '../agenda/EventEditorPage';
import { useRecorder } from './useRecorder';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Botão de microfone para os cabeçalhos de Notas e Agenda.
 * Nota: é criada na hora (com desfazer). Compromisso: abre um card para confirmar antes de criar.
 */
export function VoiceNoteButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="icon-btn icon-btn--soft" aria-label="Nota ou compromisso por voz" onClick={() => setOpen(true)}>
        <Mic size={22} aria-hidden />
      </button>
      {/* desmonta ao fechar: uma gravação em andamento é descartada */}
      {open && <VoiceNoteSheet open onClose={() => setOpen(false)} />}
    </>
  );
}

function VoiceNoteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const undoToast = useUndoToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [event, setEvent] = useState<{ title: string; day: string; time: string; transcript: string } | null>(null);

  const close = () => {
    setError(null);
    setEvent(null);
    setTyped('');
    onClose();
  };

  const handle = async (body: FormData | { text: string }) => {
    setBusy(true);
    setError(null);
    try {
      const r = await invokeAI<VoiceResult>('voice-note', body);
      if (r.tipo === 'compromisso') {
        const at = r.data_hora_iso ? new Date(r.data_hora_iso) : null;
        setEvent({ title: r.titulo, day: at ? toDay(at) : '', time: at ? toTime(at) : '', transcript: r.transcricao });
      } else {
        const n = await noteRepo.create({ title: r.titulo, body: r.conteudo_markdown, checklist: [], color: 'default', pinned: false, photos: [] });
        close();
        undoToast.show('Nota criada', () => noteRepo.remove(n.id));
      }
    } catch (e) {
      setError(aiMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const recorder = useRecorder((audio, mime) => {
    const form = new FormData();
    form.append('audio', new File([audio], `nota.${audioExt(mime)}`, { type: mime }));
    void handle(form);
  });

  const confirmEvent = async () => {
    if (!event?.title.trim() || !event.day || !event.time) return;
    const saved = await eventRepo.create({
      title: event.title.trim(),
      description: null,
      start: atTime(event.day, event.time).toISOString(),
      end: null,
      allDay: false,
      remindMinutesBefore: [0],
      repeat: 'none',
      color: EVENT_COLORS[0],
      done: false,
      pushIds: [],
      source: 'voice'
    });
    await scheduleEvent(saved);
    close();
    toast.show('Compromisso criado');
    navigate('/agenda');
  };

  const recording = recorder.state === 'recording';

  if (event) {
    const ok = event.title.trim() && event.day && event.time;
    return (
      <Sheet
        open={open}
        onClose={close}
        title="Criar compromisso?"
        footer={
          <div className="row">
            <button className="btn-ghost" style={{ flex: 1, height: 52 }} onClick={close}>
              Cancelar
            </button>
            <button className="btn-primary" style={{ flex: 1 }} disabled={!ok} onClick={() => void confirmEvent()}>
              Criar
            </button>
          </div>
        }
      >
        <div className="form-stack">
          <p className="label">Você disse: “{event.transcript}”</p>
          <FormField label="Título">
            <TextInput value={event.title} onChange={(e) => setEvent({ ...event, title: e.target.value })} />
          </FormField>
          <div className="grid-2">
            <FormField label="Dia">
              <DateInput value={event.day} onChange={(e) => setEvent({ ...event, day: e.target.value })} />
            </FormField>
            <FormField label="Hora">
              <TimeInput value={event.time} onChange={(e) => setEvent({ ...event, time: e.target.value })} />
            </FormField>
          </div>
          {(!event.day || !event.time) && <p className="label" role="note">Não entendi a data ou a hora. Preencha para criar.</p>}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={close} title="Falar">
      <div className="form-stack" style={{ alignItems: 'center', textAlign: 'center' }}>
        <p className="body muted">Ex.: “Dentista quinta às 15h” ou “Comprar ovos e aveia”.</p>
        {recorder.state === 'unsupported' ? (
          <p className="body">Este navegador não grava áudio. Digite abaixo.</p>
        ) : (
          <>
            <button
              className="btn-primary"
              style={{ width: 96, height: 96, borderRadius: '50%', padding: 0 }}
              aria-label={recording ? 'Parar e enviar' : 'Começar a gravar'}
              aria-pressed={recording}
              disabled={busy}
              onClick={() => (recording ? recorder.stop() : void recorder.start())}
            >
              {busy ? <Loader2 size={36} className="spin" aria-hidden /> : recording ? <Square size={32} aria-hidden /> : <Mic size={36} aria-hidden />}
            </button>
            <p className="label" aria-live="polite">
              {busy
                ? 'Entendendo…'
                : recording
                  ? `Gravando ${mmss(recorder.seconds)} de ${mmss(MAX_RECORD_SEC)} · toque para parar`
                  : recorder.state === 'denied'
                    ? 'Sem acesso ao microfone. Libere nas configurações do navegador ou digite abaixo.'
                    : 'Toque para gravar'}
            </p>
          </>
        )}
        {error && (
          <p className="body" role="alert" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        )}
        <div className="row" style={{ width: '100%' }}>
          <TextInput
            placeholder="Ou digite aqui"
            aria-label="Texto da nota ou do compromisso"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            style={{ flex: 1 }}
          />
          <button className="btn-ghost" disabled={busy || recording || !typed.trim()} onClick={() => void handle({ text: typed.trim() })}>
            Enviar
          </button>
        </div>
      </div>
    </Sheet>
  );
}
