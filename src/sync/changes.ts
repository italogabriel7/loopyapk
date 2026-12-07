// Aviso de "algo mudou localmente" para o sync agendar um envio (debounce de 2 s).
type Listener = () => void;
const listeners = new Set<Listener>();

export function notifyLocalChange() {
  listeners.forEach((l) => l());
}

export function onLocalChange(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
