import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, BellOff, Cloud, Download, LogOut, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useConfirm } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import { downloadJSON, exportBackup, importBackup } from '../../db/backup';
import { db, SYNC_STORES } from '../../db/schema';
import { settings } from '../../db/settings';
import { today } from '../../domain/dates';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import {
  notificationPermission,
  pushSupported,
  requestPermission,
  subscribe,
  testNotification,
  unsubscribe
} from '../../services/notifications';
import { engine } from '../../sync';
import { useSyncStatus } from '../../sync/useSyncStatus';
import { wipeLocalData } from '../auth/AuthGate';
import { useProfile } from '../../hooks/useProfile';
import { CalendarSettings, IOSInstallHint, MascotSettings, ReminderSettings, WeatherSettings } from './Fase4Settings';

const VERSION = __APP_VERSION__;

export default function SettingsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const status = useSyncStatus();
  const profile = useProfile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [perm, setPerm] = useState(notificationPermission());
  const [pushOn, setPushOn] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    void settings.get('pushEnabled', false).then(setPushOn);
    if (isSupabaseConfigured) void supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Algo deu errado');
    } finally {
      setBusy(null);
    }
  };

  const enable = () =>
    run('push', async () => {
      const p = await requestPermission();
      setPerm(p);
      if (p !== 'granted') {
        toast.show('Permissão negada. Libere as notificações do Loopy nas configurações do navegador.');
        return;
      }
      const r = await subscribe();
      if (r === 'ok') {
        setPushOn(true);
        toast.show('Lembretes ativados neste aparelho');
      } else if (r === 'sem-vapid') {
        toast.show('Notificações locais ativas. Para receber com o app fechado, falta a chave VAPID (etapa 10).');
      } else {
        toast.show('Notificações locais ativas (sem Supabase configurado).');
      }
    });

  const exportAll = () =>
    run('export', async () => {
      downloadJSON(await exportBackup(db), `loopy-backup-${today()}.json`);
    });

  const importFile = (file: File) =>
    run('import', async () => {
      const ok = await confirm({
        title: 'Importar backup?',
        message: 'Os dados deste aparelho serão substituídos pelos do arquivo e enviados para a nuvem.',
        confirmLabel: 'Importar',
        danger: true
      });
      if (!ok) return;
      await importBackup(db, JSON.parse(await file.text()));
      toast.show('Backup importado');
      void engine.sync().catch(() => undefined);
    });

  const eraseAll = () =>
    run('erase', async () => {
      const a = await confirm({ title: 'Apagar tudo?', message: 'Todos os seus registros, notas e fotos serão apagados, aqui e na nuvem.', confirmLabel: 'Continuar', danger: true });
      if (!a) return;
      const b = await confirm({ title: 'Tem certeza mesmo?', message: 'Não dá para desfazer. Faça um backup antes, se quiser.', confirmLabel: 'Apagar tudo', danger: true });
      if (!b) return;
      // exclusão "antiga" (fora da janela do desfazer) para o sync propagar já
      const past = new Date(Date.now() - 60_000).toISOString();
      for (const s of SYNC_STORES) {
        await db.table(s).toCollection().modify((r: { userId?: string | null; deletedAt?: string | null; updatedAt: string; dirty: number }) => {
          if (r.userId === null) return; // seed global
          r.deletedAt = past;
          r.updatedAt = new Date().toISOString();
          r.dirty = 1;
        });
      }
      await db.photoCache.clear();
      await db.settings.where('key').startsWith('reminders:').delete();
      if (isSupabaseConfigured && navigator.onLine) {
        await engine.sync().catch(() => undefined);
        await supabase.from('reminders').delete().eq('sent', false);
      }
      navigate('/boas-vindas', { replace: true });
    });

  const logout = () =>
    run('logout', async () => {
      const pending = await engine.pendingCount();
      const ok = await confirm({
        title: 'Sair da conta?',
        message: pending
          ? `Há ${pending} alteração(ões) ainda não sincronizada(s) que serão perdidas neste aparelho.`
          : 'Os dados deste aparelho serão removidos. Eles continuam salvos na nuvem.',
        confirmLabel: 'Sair',
        danger: pending > 0
      });
      if (!ok) return;
      await unsubscribe().catch(() => undefined);
      await supabase.auth.signOut();
      await wipeLocalData();
    });

  return (
    <div className="screen stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="display">Configurações</h1>
      </header>

      <section className="card stack">
        <h2 className="title-md row"><Bell size={20} color="var(--accent)" /> Notificações</h2>
        <IOSInstallHint />
        {!pushSupported() ? (
          <p className="body muted">Este navegador não suporta notificações. No Android, use o Chrome e instale o app.</p>
        ) : (
          <>
            <p className="body muted">
              {perm === 'granted'
                ? pushOn
                  ? 'Ativadas: os lembretes chegam mesmo com o app fechado.'
                  : 'Permitidas, mas este aparelho ainda não está inscrito para lembretes com o app fechado.'
                : perm === 'denied'
                  ? 'Bloqueadas. Libere nas configurações do site no navegador.'
                  : 'Desativadas.'}
            </p>
            <div className="row wrap">
              {(!pushOn || perm !== 'granted') && (
                <button className="btn-ghost" onClick={enable} disabled={busy === 'push'}>
                  <Bell size={18} /> Ativar lembretes
                </button>
              )}
              {perm === 'granted' && (
                <button className="btn-ghost" onClick={() => run('test', testNotification)}>
                  Testar
                </button>
              )}
              {pushOn && (
                <button
                  className="btn-ghost"
                  onClick={() =>
                    run('off', async () => {
                      await unsubscribe();
                      setPushOn(false);
                      toast.show('Lembretes desativados neste aparelho');
                    })
                  }
                >
                  <BellOff size={18} /> Desativar
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {profile && (
        <>
          <ReminderSettings profile={profile} />
          <WeatherSettings profile={profile} />
          <CalendarSettings profile={profile} />
          <MascotSettings profile={profile} />
        </>
      )}

      <section className="card stack">
        <h2 className="title-md row"><Cloud size={20} color="var(--accent)" /> Sincronização</h2>
        {isSupabaseConfigured ? (
          <>
            <p className="body muted">
              {email && <>Conta: {email}<br /></>}
              {status.error
                ? `Erro: ${status.error}`
                : !status.online
                  ? `Offline · ${status.pending} pendente(s)`
                  : status.lastSyncAt
                    ? `Sincronizado às ${new Date(status.lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Aguardando primeiro sync'}
            </p>
            <div className="row wrap">
              <button className="btn-ghost" onClick={() => run('sync', () => engine.sync())} disabled={busy === 'sync'}>
                <RefreshCw size={18} className={busy === 'sync' ? 'spin' : ''} /> Sincronizar agora
              </button>
              <button className="btn-ghost" onClick={logout}>
                <LogOut size={18} /> Sair
              </button>
            </div>
          </>
        ) : (
          <p className="body muted">Supabase não configurado: os dados ficam só neste aparelho. Use o backup para copiá-los.</p>
        )}
      </section>

      <section className="card stack">
        <h2 className="title-md">Backup</h2>
        <p className="body muted">Arquivo JSON com todos os dados e fotos (cópia extra além da nuvem).</p>
        <div className="row wrap">
          <button className="btn-ghost" onClick={exportAll} disabled={busy === 'export'}>
            <Download size={18} /> Exportar
          </button>
          <button className="btn-ghost" onClick={() => fileRef.current?.click()} disabled={busy === 'import'}>
            <Upload size={18} /> Importar
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importFile(f);
            }}
          />
        </div>
      </section>

      <section className="card stack">
        <h2 className="title-md text-danger">Zona de perigo</h2>
        <button className="btn-ghost text-danger" onClick={eraseAll} disabled={busy === 'erase'}>
          <Trash2 size={18} /> Apagar tudo
        </button>
      </section>

      <p className="label" style={{ textAlign: 'center' }}>Loopy v{VERSION}</p>
    </div>
  );
}
