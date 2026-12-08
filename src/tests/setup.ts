import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// jsdom troca o AbortSignal global, mas o Request continua sendo o do Node (undici)
// e recusa o signal do jsdom. O React Router cria Requests ao navegar: tira o signal só nos testes.
if (typeof window !== 'undefined' && typeof globalThis.Request === 'function') {
  const NodeRequest = globalThis.Request;
  globalThis.Request = class extends NodeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      const { signal: _signal, ...rest } = init ?? {};
      void _signal;
      super(input, rest);
    }
  } as typeof Request;
}

// jsdom não implementa scrollTo (usado pelo ScrollRestoration)
if (typeof window !== 'undefined') window.scrollTo = (() => undefined) as typeof window.scrollTo;
