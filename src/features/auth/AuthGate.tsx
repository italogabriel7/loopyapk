import { useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { db } from '../../db/schema';
import { settings } from '../../db/settings';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { swSet, type SwAuth } from '../../lib/swStore';
import { startIcsScheduler } from '../../services/icsSync';
import { armLocalTimers, refreshRecurringReminders } from '../../services/notifications';
import { engine, startSync } from '../../sync';
import { startRealtime, stopRealtime } from '../../sync/realtime';
import LoginPage, { NewPasswordPage } from './LoginPage';

type State = 'loading' | 'out' | 'syncing' | 'in' | 'recovery';

async function saveSwAuth(session: Session | null) {
  const value: SwAuth | undefined = session
    ? {
        url: import.meta.env.VITE_SUPABASE_URL,
        anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        accessToken: session.access_token,
        expiresAt: session.expires_at ?? 0,
        userId: session.user.id
      }
    : undefined;
  await swSet('auth', value).catch(() => undefined);
}

/** Apaga os dados locais (troca de conta ou "sair"). Recria o seed. */
export async function wipeLocalData() {
  await db.delete();
  await db.open();
}

/**
 * Sem sessão: tela de login. Com sessão: na primeira vez neste aparelho faz o pull completo.
 * Offline com sessão salva: abre direto com o cache.
 * Sem Supabase no .env: app só local.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(isSupabaseConfigured ? 'loading' : 'in');

  useEffect(() => {
    const afterIn = () => {
      startSync();
      armLocalTimers();
      void refreshRecurringReminders().catch(() => undefined);
      startIcsScheduler();
    };

    if (!isSupabaseConfigured) {
      afterIn();
      return;
    }

    let current: string | null = null;
    const handle = async (session: Session | null) => {
      void saveSwAuth(session);
      if (!session) {
        current = null;
        void stopRealtime();
        setState('out');
        return;
      }
      const uid = session.user.id;
      if (current === uid) return;
      current = uid;
      engine.setUserId(uid);

      // Outra conta neste aparelho: não mistura dados.
      const owner = await settings.get<string | null>('ownerUserId', null);
      if (owner && owner !== uid) await wipeLocalData();
      await settings.set('ownerUserId', uid);

      const pulled = await settings.get<boolean>('initialPullDone', false);
      if (!pulled && navigator.onLine) {
        setState('syncing');
        try {
          await engine.sync();
          await settings.set('initialPullDone', true);
        } catch {
          /* segue com o que tiver; o próximo sync tenta de novo */
        }
      }
      setState('in');
      afterIn();
      startRealtime(uid, () => void engine.sync().catch(() => undefined));
    };

    void supabase.auth.getSession().then(({ data }) => handle(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setState('recovery');
        return;
      }
      if (event === 'TOKEN_REFRESHED') {
        void saveSwAuth(session);
        return;
      }
      // fora do callback para não travar o cliente do Supabase
      setTimeout(() => void handle(session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (state === 'loading' || state === 'syncing') {
    return (
      <main className="screen screen--full" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <Loader2 size={32} color="var(--accent)" style={{ animation: 'spin 1s linear infinite' }} />
          <p className="label">{state === 'syncing' ? 'Baixando seus dados…' : 'Abrindo…'}</p>
        </div>
        <style>{'@keyframes spin { to { transform: rotate(360deg); } }'}</style>
      </main>
    );
  }
  if (state === 'out') return <LoginPage />;
  if (state === 'recovery') return <NewPasswordPage onDone={() => setState('in')} />;
  return <>{children}</>;
}
