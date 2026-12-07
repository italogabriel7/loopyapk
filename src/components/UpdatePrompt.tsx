import { useRegisterSW } from 'virtual:pwa-register/react';
import styles from './UpdatePrompt.module.css';

/** Registra o service worker e avisa quando há uma versão nova esperando. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Verifica atualização a cada hora enquanto o app estiver aberto.
      if (registration) setInterval(() => registration.update(), 60 * 60 * 1000);
    }
  });

  if (!needRefresh) return null;

  return (
    <div className={styles.banner} role="status">
      <span className="body">Nova versão disponível.</span>
      <button className={styles.later} onClick={() => setNeedRefresh(false)}>
        Depois
      </button>
      <button className={styles.update} onClick={() => updateServiceWorker(true)}>
        Atualizar
      </button>
    </div>
  );
}
