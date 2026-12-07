import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { settings } from '../db/settings';
import { useProfile } from '../hooks/useProfile';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** "Instalar Loopy": só depois do onboarding, com "Agora não". */
export function InstallBanner() {
  const profile = useProfile();
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    void settings.get('installDismissed', false).then(setDismissed);
    const on = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);

  if (!evt || dismissed || !profile) return null;

  const close = () => {
    setDismissed(true);
    void settings.set('installDismissed', true);
  };

  return (
    <div
      className="card row"
      role="dialog"
      aria-label="Instalar Loopy"
      style={{
        position: 'fixed',
        left: 'var(--screen-x)',
        right: 'var(--screen-x)',
        top: 'calc(12px + var(--safe-top))',
        zIndex: 45,
        background: 'var(--surface-2)',
        boxShadow: '0 8px 24px rgba(0,0,0,.4)'
      }}
    >
      <Download size={20} color="var(--accent)" aria-hidden />
      <span className="body grow">Instalar o Loopy na tela inicial?</span>
      <button className="link-btn muted" onClick={close}>
        Agora não
      </button>
      <button
        className="link-btn"
        onClick={async () => {
          await evt.prompt();
          await evt.userChoice;
          setEvt(null);
          close();
        }}
      >
        Instalar
      </button>
      <button className="icon-btn" aria-label="Fechar" onClick={close}>
        <X size={18} />
      </button>
    </div>
  );
}
