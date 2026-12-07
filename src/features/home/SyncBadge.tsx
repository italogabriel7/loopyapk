import { useState } from 'react';
import { AlertTriangle, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { Sheet } from '../../components/Sheet';
import { engine } from '../../sync';
import { useSyncStatus } from '../../sync/useSyncStatus';

/** ✓ sincronizado · ↻ sincronizando · nuvem riscada (offline + pendentes) · ⚠ erro (toque para detalhes). */
export function SyncBadge() {
  const s = useSyncStatus();
  const [open, setOpen] = useState(false);
  if (!s.enabled) return null;

  let icon = <Cloud size={20} color="var(--success)" />;
  let label = 'Sincronizado';
  if (s.error) {
    icon = <AlertTriangle size={20} color="var(--danger)" />;
    label = 'Erro ao sincronizar';
  } else if (!s.online) {
    icon = (
      <span className="row" style={{ gap: 2 }}>
        <CloudOff size={20} color="var(--text-2)" />
        {s.pending > 0 && <span className="label num">{s.pending}</span>}
      </span>
    );
    label = `Offline, ${s.pending} pendente(s)`;
  } else if (s.syncing) {
    icon = <RefreshCw size={20} color="var(--text-2)" className="spin" />;
    label = 'Sincronizando';
  } else if (s.pending > 0) {
    icon = <RefreshCw size={20} color="var(--text-2)" />;
    label = `${s.pending} pendente(s)`;
  }

  return (
    <>
      <button className="icon-btn" aria-label={label} title={label} onClick={() => setOpen(true)}>
        {icon}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Sincronização">
        <div className="form-stack">
          <p className="body">{label}</p>
          {s.error && <p className="body text-danger">{s.error}</p>}
          {s.lastSyncAt && (
            <p className="label">Último sync: {new Date(s.lastSyncAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>
          )}
          {!s.online && <p className="label">Tudo continua salvo no aparelho e sobe sozinho quando a internet voltar.</p>}
          <button className="btn-primary" disabled={!s.online || s.syncing} onClick={() => void engine.sync().catch(() => undefined)}>
            <RefreshCw size={18} className={s.syncing ? 'spin' : ''} /> Tentar de novo
          </button>
        </div>
      </Sheet>
    </>
  );
}
