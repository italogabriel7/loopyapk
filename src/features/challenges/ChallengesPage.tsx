import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, LogOut, Plus, Share2, Trophy } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { DateInput, FormField, NumberInput, SelectInput, TextInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { challengeProgress, GOAL_LABEL, type ChallengeGoal } from '../../domain/challenge';
import { firstName, fmtNum, fmtShort, parseDay, shiftDay, today } from '../../domain/dates';
import { useProfile } from '../../hooks/useProfile';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { profileRepo } from '../../repos/profileRepo';
import { dayFacts } from '../../repos/streakRepo';

interface Challenge {
  id: string;
  user_id: string;
  name: string;
  goal_type: ChallengeGoal;
  goal_value: number;
  starts_on: string;
  ends_on: string;
  invite_code: string;
}
interface Member {
  id: string;
  challenge_id: string;
  user_id: string;
  display_name: string;
  progress: number;
}

const inviteUrl = (code: string) => `${window.location.origin}/desafios/entrar/${code}`;

/** Calcula o meu progresso em cada desafio ativo e grava na minha linha (os outros recebem pelo Realtime). */
async function pushMyProgress(uid: string, list: Challenge[], members: Member[]) {
  const p = await profileRepo.get();
  if (!p) return;
  for (const c of list) {
    const mine = members.find((m) => m.challenge_id === c.id && m.user_id === uid);
    if (!mine) continue;
    const to = c.ends_on < today() ? c.ends_on : today();
    const facts = await dayFacts(c.starts_on, to, p.waterGoalMl);
    const value = challengeProgress(c.goal_type, facts, c.starts_on, to);
    if (value !== mine.progress) await supabase.from('challenge_members').update({ progress: value }).eq('id', mine.id);
  }
}

/** /desafios — desafios compartilhados com amigos, progresso em tempo real. */
export default function ChallengesPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [uid, setUid] = useState<string | null>(null);
  const [list, setList] = useState<Challenge[] | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return setError('Entre na sua conta para usar os desafios.');
    setUid(u.user.id);
    const { data: cs, error: e1 } = await supabase.from('challenges').select('*').order('ends_on', { ascending: false });
    if (e1) return setError('Não consegui carregar os desafios.');
    const ids = (cs ?? []).map((c) => c.id as string);
    const { data: ms } = ids.length ? await supabase.from('challenge_members').select('*').in('challenge_id', ids) : { data: [] };
    setList((cs ?? []) as Challenge[]);
    setMembers((ms ?? []) as Member[]);
    return { uid: u.user.id, cs: (cs ?? []) as Challenge[], ms: (ms ?? []) as Member[] };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return setError('Os desafios precisam da conta sincronizada (Supabase).');
    if (!navigator.onLine) return setError('Sem internet. Os desafios precisam de conexão.');
    void load().then(async (r) => {
      if (!r) return;
      const active = r.cs.filter((c) => c.starts_on <= today());
      await pushMyProgress(r.uid, active, r.ms);
      await load();
    });
  }, [load]);

  // Realtime: qualquer mudança nos membros dos meus desafios recarrega (RLS filtra o que chega).
  useEffect(() => {
    if (!list?.length) return;
    const ch = supabase.channel('loopy-desafios');
    for (const c of list) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'challenge_members', filter: `challenge_id=eq.${c.id}` }, () => void load());
    ch.subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list?.map((c) => c.id).join()]);

  const share = async (c: Challenge) => {
    const url = inviteUrl(c.invite_code);
    try {
      if (navigator.share) await navigator.share({ title: `Desafio: ${c.name}`, text: `Entra no meu desafio "${c.name}" no Loopy`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.show('Link do convite copiado');
      }
    } catch {
      /* compartilhamento cancelado */
    }
  };

  const leave = async (c: Challenge) => {
    if (c.user_id === uid) await supabase.from('challenges').delete().eq('id', c.id);
    else await supabase.from('challenge_members').delete().eq('challenge_id', c.id).eq('user_id', uid!);
    toast.show(c.user_id === uid ? 'Desafio excluído' : 'Você saiu do desafio');
    void load();
  };

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className="display">Desafios</h1>
        {!error && (
          <button className="icon-btn" aria-label="Novo desafio" onClick={() => setCreating(true)}>
            <Plus size={22} aria-hidden />
          </button>
        )}
      </header>

      {error ? (
        <p className="card body" role="alert">{error}</p>
      ) : list === null ? (
        <p className="row body muted" role="status"><Loader2 size={18} className="spin" aria-hidden /> Carregando…</p>
      ) : list.length === 0 ? (
        <EmptyState icon={Trophy} text="Crie um desafio e mande o convite para os amigos." actionLabel="Novo desafio" onAction={() => setCreating(true)} />
      ) : (
        list.map((c) => {
          const ms = members.filter((m) => m.challenge_id === c.id).sort((a, b) => b.progress - a.progress);
          const ended = c.ends_on < today();
          return (
            <section key={c.id} className="card stack" style={{ gap: 12 }} aria-label={c.name}>
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <h2 className="title-md ellipsis">{c.name}</h2>
                  <span className="label">
                    {GOAL_LABEL[c.goal_type].title}: {fmtNum(c.goal_value)} · {fmtShort(parseDay(c.starts_on))} a {fmtShort(parseDay(c.ends_on))}
                    {ended ? ' · encerrado' : ''}
                  </span>
                </div>
                <div className="row" style={{ gap: 0 }}>
                  <button className="icon-btn" aria-label={`Convidar para ${c.name}`} onClick={() => void share(c)}>
                    <Share2 size={18} aria-hidden />
                  </button>
                  <button className="icon-btn" aria-label={c.user_id === uid ? `Excluir ${c.name}` : `Sair de ${c.name}`} onClick={() => void leave(c)}>
                    <LogOut size={18} aria-hidden />
                  </button>
                </div>
              </div>
              {ms.map((m) => (
                <div key={m.id} className="stack" style={{ gap: 4 }}>
                  <div className="row-between">
                    <span className="body">{m.display_name || 'Participante'}{m.user_id === uid ? ' (você)' : ''}</span>
                    <span className="label num">
                      {fmtNum(m.progress)} / {fmtNum(c.goal_value)} {GOAL_LABEL[c.goal_type].unit}
                    </span>
                  </div>
                  <ProgressBar value={m.progress} max={c.goal_value} color={m.progress >= c.goal_value ? 'var(--success)' : 'var(--accent)'} height={8} label={`Progresso de ${m.display_name || 'participante'}`} />
                </div>
              ))}
            </section>
          );
        })
      )}

      <CreateSheet open={creating} onClose={() => setCreating(false)} onCreated={() => void load()} />
    </main>
  );
}

function CreateSheet({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const profile = useProfile();
  const toast = useToast();
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<ChallengeGoal>('treinos');
  const [value, setValue] = useState<number | null>(12);
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(shiftDay(today(), 29));
  const [busy, setBusy] = useState(false);
  const valid = name.trim() && value && value > 0 && to >= from;

  const create = async () => {
    if (!valid) return;
    setBusy(true);
    const { data, error } = await supabase
      .from('challenges')
      .insert({ name: name.trim(), goal_type: goal, goal_value: value, starts_on: from, ends_on: to })
      .select('id')
      .single();
    if (!error && data) {
      await supabase.from('challenge_members').insert({ challenge_id: data.id, display_name: firstName(profile?.name ?? '') });
      onClose();
      onCreated();
      setName('');
    } else toast.show('Não consegui criar o desafio.');
    setBusy(false);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Novo desafio" footer={<button className="btn-primary" disabled={!valid || busy} onClick={() => void create()}>Criar</button>}>
      <div className="form-stack">
        <FormField label="Nome">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: 12 treinos em dezembro" maxLength={80} />
        </FormField>
        <FormField label="Meta">
          <SelectInput value={goal} onChange={setGoal} options={(Object.keys(GOAL_LABEL) as ChallengeGoal[]).map((g) => ({ value: g, label: GOAL_LABEL[g].title }))} />
        </FormField>
        <FormField label={`Quantidade (${GOAL_LABEL[goal].unit})`}>
          <NumberInput integer value={value} onChange={setValue} />
        </FormField>
        <div className="grid-2">
          <FormField label="Começa"><DateInput value={from} onChange={(e) => setFrom(e.target.value)} /></FormField>
          <FormField label="Termina"><DateInput value={to} onChange={(e) => setTo(e.target.value)} /></FormField>
        </div>
      </div>
    </Sheet>
  );
}

/** /desafios/entrar/:code — ver o convite e aceitar. */
export function JoinChallengePage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const profile = useProfile();
  const [preview, setPreview] = useState<{ name: string; goal_type: ChallengeGoal; goal_value: number; starts_on: string; ends_on: string; members: number } | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return setPreview(null);
    void supabase.rpc('challenge_preview', { p_code: code }).then(({ data }) => setPreview((data as typeof preview[] | null)?.[0] ?? null));
  }, [code]);

  const join = async () => {
    setBusy(true);
    const { data } = await supabase.rpc('join_challenge', { p_code: code, p_name: firstName(profile?.name ?? '') });
    setBusy(false);
    if (data) navigate('/desafios', { replace: true });
    else setPreview(null);
  };

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate('/desafios', { replace: true })}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className="display">Convite</h1>
      </header>
      {preview === undefined ? (
        <p className="row body muted" role="status"><Loader2 size={18} className="spin" aria-hidden /> Abrindo convite…</p>
      ) : preview === null ? (
        <p className="card body" role="alert">Convite inválido ou expirado.</p>
      ) : (
        <section className="card stack">
          <h2 className="title-md">{preview.name}</h2>
          <p className="body">
            {GOAL_LABEL[preview.goal_type].title}: {fmtNum(preview.goal_value)} · {fmtShort(parseDay(preview.starts_on))} a {fmtShort(parseDay(preview.ends_on))}
          </p>
          <p className="label">{fmtNum(preview.members)} {preview.members === 1 ? 'participante' : 'participantes'}</p>
          <p className="label">Os outros participantes vão ver seu primeiro nome e seu progresso neste desafio (nada mais).</p>
          <button className="btn-primary" disabled={busy} onClick={() => void join()}>Entrar no desafio</button>
        </section>
      )}
    </main>
  );
}
