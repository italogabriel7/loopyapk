import { useEffect, useRef } from 'react';

// Pilha de camadas (sheets, visualizador de fotos, diálogos) que o botão "voltar" do Android fecha
// antes de trocar de tela. Cada camada aberta empilha uma entrada no history.
type Entry = { id: number; close: () => void };
const stack: Entry[] = [];
let ignorePops = 0;
let seq = 0;
let installed = false;

function install() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('popstate', () => {
    if (ignorePops > 0) {
      ignorePops--;
      return;
    }
    stack.pop()?.close();
  });
}

/** Enquanto `open`, o botão voltar (e Esc) chama onClose em vez de navegar. */
export function useBackClose(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    install();
    const entry: Entry = { id: ++seq, close: () => closeRef.current() };
    stack.push(entry);
    history.pushState({ ...(history.state ?? {}), loopyLayer: entry.id }, '');

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === entry) closeRef.current();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      const i = stack.indexOf(entry);
      if (i !== -1) {
        // fechou pela interface: remove a entrada que empilhamos no history
        stack.splice(i, 1);
        if (history.state?.loopyLayer === entry.id) {
          ignorePops++;
          history.back();
        }
      }
    };
  }, [open]);
}
