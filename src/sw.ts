/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkOnly } from 'workbox-strategies';
import { swGet, type SwAuth } from './lib/swStore';

declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<PrecacheEntry | string> };

// Ativa a nova versão quando o usuário toca em "Atualizar".
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Precache de todo o build.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Supabase nunca vai para cache (dados vêm do Dexie; a rede é só para sync).
const isSupabase = ({ url }: { url: URL }) => url.hostname.endsWith('.supabase.co');
for (const method of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'] as const) {
  registerRoute(isSupabase, new NetworkOnly(), method);
}

// SPA: qualquer navegação cai no index.html (em dev só a raiz é pré-cacheada).
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('index.html'), {
    allowlist: import.meta.env.DEV ? [/^\/$/] : undefined
  })
);

// ---------------------------------------------------------------------------
// Push
// ---------------------------------------------------------------------------

interface PushData {
  title?: string;
  body?: string;
  url?: string;
  eventId?: string;
}

const isAgenda = (url?: string) => !!url && url.startsWith('/agenda/');

self.addEventListener('push', (event) => {
  let data: PushData = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    data = { title: 'Loopy', body: event.data?.text() };
  }
  const title = data.title || 'Loopy';
  const options: NotificationOptions & { actions?: { action: string; title: string }[]; renotify?: boolean } = {
    body: data.body ?? '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.eventId ?? 'loopy',
    renotify: true,
    data: { url: data.url ?? '/', eventId: data.eventId, title, body: data.body },
    actions: isAgenda(data.url)
      ? [
          { action: 'done', title: 'Concluir' },
          { action: 'snooze', title: 'Adiar 10 min' }
        ]
      : []
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

async function focusOrOpen(url: string, message?: unknown) {
  const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const client = all[0] as WindowClient | undefined;
  if (client) {
    await client.focus();
    if (message) client.postMessage(message);
    else client.postMessage({ type: 'NAVIGATE', url });
    return;
  }
  await self.clients.openWindow(url);
}

/** "Adiar 10 min" sem abrir o app: insere um reminder via REST com o token salvo pelo app. */
async function snooze(eventId: string, title: string, body: string, url: string): Promise<boolean> {
  const auth = await swGet<SwAuth>('auth').catch(() => undefined);
  if (!auth || auth.expiresAt * 1000 < Date.now() + 30_000) return false;
  const res = await fetch(`${auth.url}/rest/v1/reminders`, {
    method: 'POST',
    headers: {
      apikey: auth.anonKey,
      Authorization: `Bearer ${auth.accessToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({
      id: crypto.randomUUID(),
      event_id: eventId,
      fire_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      title,
      body: `Adiado 10 min${body ? ` · ${body}` : ''}`,
      url,
      updated_at: new Date().toISOString()
    })
  }).catch(() => null);
  return !!res?.ok;
}

self.addEventListener('notificationclick', (event) => {
  const n = event.notification;
  const d = (n.data ?? {}) as { url?: string; eventId?: string; title?: string; body?: string };
  n.close();
  const url = d.url ?? '/';

  event.waitUntil(
    (async () => {
      if (event.action === 'done' && d.eventId) {
        const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (all.length) return focusOrOpen(url, { type: 'EVENT_DONE', eventId: d.eventId });
        return void (await self.clients.openWindow(`/agenda/${d.eventId}?concluir=1`));
      }
      if (event.action === 'snooze' && d.eventId) {
        const ok = await snooze(d.eventId, d.title ?? n.title, d.body ?? '', url);
        if (!ok) await self.clients.openWindow(`/agenda/${d.eventId}?adiar=10`);
        return;
      }
      return focusOrOpen(url);
    })()
  );
});
