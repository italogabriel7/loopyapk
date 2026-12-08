import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { FormField, TextInput } from '../../components/FormField';
import { supabase } from '../../lib/supabase';
import { LoopyLogo } from '../../components/brand/LoopyLogo';
import { MascotHero } from '../../components/brand/MascotProvisional';
import { heroSize } from '../../components/brand/mascotAssets';
import styles from './LoginPage.module.css';

type Mode = 'entrar' | 'criar' | 'esqueci';

const ERRORS: Record<string, string> = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'Email not confirmed': 'Confirme o e-mail pelo link que enviamos antes de entrar.',
  'User already registered': 'Esse e-mail já tem conta. Use "Entrar".',
  'Password should be at least 6 characters.': 'A senha precisa ter pelo menos 6 caracteres.',
  'Signups not allowed for this instance': 'Novos cadastros estão desativados neste projeto.'
};
const translate = (m: string) => ERRORS[m] ?? (navigator.onLine ? m : 'Sem internet. O login precisa de conexão.');

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'erro' | 'ok'; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'criar') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
        if (error) throw error;
        if (!data.session) setMsg({ kind: 'ok', text: 'Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.' });
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
        if (error) throw error;
        setMsg({ kind: 'ok', text: 'Se o e-mail tiver conta, enviamos um link para criar uma nova senha.' });
      }
    } catch (err) {
      setMsg({ kind: 'erro', text: translate(err instanceof Error ? err.message : String(err)) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={`screen screen--full ${styles.page}`}>
      <MascotHero size={heroSize()} />
      <h1 className={styles.title}>
        <LoopyLogo size="md" />
      </h1>
      <p className="label" style={{ marginBottom: 24 }}>Sua rotina, no celular e no PC.</p>

      <form className="stack" onSubmit={submit} style={{ width: '100%' }}>
        <FormField label="E-mail">
          <TextInput type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </FormField>
        {mode !== 'esqueci' && (
          <FormField label="Senha">
            <TextInput
              type="password"
              autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </FormField>
        )}

        {msg && (
          <p className="body" role="alert" style={{ color: msg.kind === 'erro' ? 'var(--danger)' : 'var(--success)' }}>
            {msg.text}
          </p>
        )}

        <button className="btn-primary" type="submit" disabled={busy}>
          {busy && <Loader2 size={18} className={styles.spin} />}
          {mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Enviar link'}
        </button>
      </form>

      <div className={styles.links}>
        {mode !== 'entrar' && <button onClick={() => { setMode('entrar'); setMsg(null); }}>Já tenho conta</button>}
        {mode !== 'criar' && <button onClick={() => { setMode('criar'); setMsg(null); }}>Criar conta</button>}
        {mode !== 'esqueci' && <button onClick={() => { setMode('esqueci'); setMsg(null); }}>Esqueci a senha</button>}
      </div>
    </main>
  );
}

/** Depois de abrir o link de recuperação: define a nova senha. */
export function NewPasswordPage({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <main className={`screen screen--full ${styles.page}`}>
      <h1 className="title-lg" style={{ marginBottom: 16 }}>Nova senha</h1>
      <form
        className="stack"
        style={{ width: '100%' }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const { error: err } = await supabase.auth.updateUser({ password });
          setBusy(false);
          if (err) setError(translate(err.message));
          else onDone();
        }}
      >
        <FormField label="Nova senha">
          <TextInput type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </FormField>
        {error && <p className="body" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
        <button className="btn-primary" disabled={busy}>Salvar senha</button>
      </form>
    </main>
  );
}
