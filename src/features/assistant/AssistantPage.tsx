import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Send, Sparkles } from 'lucide-react';
import { Markdown } from '../../components/Markdown';
import { fmtShort, parseDay } from '../../domain/dates';
import { aiMessage, invokeAI } from '../../lib/ai';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import styles from './AssistantPage.module.css';

interface Msg {
  role: 'user' | 'ai' | 'erro';
  text: string;
}

interface AskResult {
  resposta: string;
  periodo: { de: string; ate: string };
}

const EXAMPLES = ['Quanta proteína comi por dia nos últimos 7 dias?', 'Quantos treinos fiz este mês?', 'Como está meu peso?', 'Bati a meta de água essa semana?'];
const STORE = 'loopy-assistant';

/** /assistente — perguntas sobre os próprios dados (consultas fixas no servidor) e o resumo semanal. */
export default function AssistantPage() {
  const navigate = useNavigate();
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(STORE) ?? '[]') as Msg[];
    } catch {
      return [];
    }
  });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<{ week_start: string; content_md: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30)));
    end.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [msgs]);

  useEffect(() => {
    if (!isSupabaseConfigured || !navigator.onLine) return;
    void supabase
      .from('weekly_summaries')
      .select('week_start, content_md')
      .order('week_start', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setSummary(data));
  }, []);

  const ask = async (pergunta: string) => {
    const text = pergunta.trim();
    if (!text || busy) return;
    setQ('');
    setMsgs((m) => [...m, { role: 'user', text }]);
    setBusy(true);
    try {
      const r = await invokeAI<AskResult>('ask-data', { pergunta: text });
      setMsgs((m) => [...m, { role: 'ai', text: r.resposta }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'erro', text: aiMessage(e) }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={`screen screen--full ${styles.page}`}>
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className="title-md">Assistente</h1>
        {msgs.length > 0 && (
          <button className="link-btn" onClick={() => setMsgs([])}>
            Limpar
          </button>
        )}
      </header>

      <div className={styles.thread} aria-live="polite">
        {summary && (
          <section className="card stack" style={{ gap: 8 }} aria-label="Resumo da semana">
            <span className="label">Resumo da semana de {fmtShort(parseDay(summary.week_start))}</span>
            <Markdown text={summary.content_md} />
          </section>
        )}

        {msgs.length === 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <p className="body muted">
              <Sparkles size={16} aria-hidden style={{ verticalAlign: -3 }} /> Pergunte sobre suas refeições, água, treinos e peso. Sem período, uso os últimos 30 dias.
            </p>
            {EXAMPLES.map((e) => (
              <button key={e} className={styles.example} onClick={() => void ask(e)} disabled={busy}>
                {e}
              </button>
            ))}
          </div>
        )}

        {msgs.map((m, i) => (
          <div key={i} className={`${styles.msg} ${styles[m.role]}`} role={m.role === 'erro' ? 'alert' : undefined}>
            {m.role === 'ai' ? <Markdown text={m.text} /> : m.text}
          </div>
        ))}
        {busy && (
          <div className={`${styles.msg} ${styles.ai}`} role="status">
            <Loader2 size={18} className="spin" aria-hidden /> Consultando seus dados…
          </div>
        )}
        <div ref={end} />
      </div>

      <form
        className={styles.composer}
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <input className="input" style={{ flex: 1 }} placeholder="Pergunte algo" aria-label="Pergunta" value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} />
        <button className={styles.send} type="submit" aria-label="Enviar pergunta" disabled={busy || !q.trim()}>
          <Send size={20} aria-hidden />
        </button>
      </form>
    </main>
  );
}
