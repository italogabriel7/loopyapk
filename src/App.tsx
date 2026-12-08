import { useEffect } from 'react';
import { Outlet, ScrollRestoration, useNavigate } from 'react-router-dom';
import { ConfirmProvider } from './components/ConfirmDialog';
import { InstallBanner } from './components/InstallBanner';
import { QuickActions } from './components/QuickActions';
import { ToastProvider } from './components/Toast';
import { UpdatePrompt } from './components/UpdatePrompt';
import { AuthGate } from './features/auth/AuthGate';
import { eventRepo } from './repos/eventRepo';
import { cancelEvent } from './services/notifications';

const TABS = new Set(['/', '/comida', '/treino', '/agenda', '/notas']);

/** Mensagens do service worker (ex.: "Concluir" tocado na notificação com o app aberto). */
function useServiceWorkerMessages() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMsg = async (e: MessageEvent) => {
      const data = e.data as { type?: string; eventId?: string; url?: string } | null;
      if (data?.type === 'EVENT_DONE' && data.eventId) {
        if (await eventRepo.get(data.eventId)) {
          await eventRepo.update(data.eventId, { done: true });
          await cancelEvent(data.eventId);
        }
      } else if (data?.type === 'NAVIGATE' && data.url) {
        navigate(data.url);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onMsg);
  }, [navigate]);
}

export default function App() {
  useServiceWorkerMessages();
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthGate>
          <QuickActions />
          <Outlet />
          {/* cada aba guarda a própria rolagem (chave = caminho) */}
          <ScrollRestoration getKey={(loc) => (TABS.has(loc.pathname) ? loc.pathname : loc.key)} />
          <InstallBanner />
        </AuthGate>
        <UpdatePrompt />
      </ConfirmProvider>
    </ToastProvider>
  );
}
