/**
 * Atalhos por URL (Siri, tela de bloqueio, ícone): ?add=agua250 · ?add=agua500 · ?start=treino · ?open=foto
 * O app lê ao abrir, executa e limpa a URL com history.replaceState.
 */
export type QuickAction = { kind: 'water'; ml: number } | { kind: 'startWorkout' } | { kind: 'openPhoto' };

const WATER = /^agua(\d{2,4})$/;

export function parseQuickAction(search: string): QuickAction | null {
  const p = new URLSearchParams(search);
  const add = p.get('add');
  const w = add ? WATER.exec(add) : null;
  if (w) {
    const ml = Number(w[1]);
    return ml >= 50 && ml <= 2000 ? { kind: 'water', ml } : null;
  }
  // compatibilidade com o atalho antigo do manifest: /?agua=250
  const legacy = Number(p.get('agua'));
  if (legacy >= 50 && legacy <= 2000) return { kind: 'water', ml: legacy };
  if (p.get('start') === 'treino') return { kind: 'startWorkout' };
  if (p.get('open') === 'foto') return { kind: 'openPhoto' };
  return null;
}

/** A URL sem os parâmetros de atalho (para o replaceState). */
export function stripQuickParams(url: URL): string {
  for (const k of ['add', 'agua', 'start', 'open']) url.searchParams.delete(k);
  const q = url.searchParams.toString();
  return url.pathname + (q ? `?${q}` : '') + url.hash;
}

export const SHORTCUT_LINKS: { path: string; label: string }[] = [
  { path: '/?add=agua250', label: 'Beber 250 ml de água' },
  { path: '/?add=agua500', label: 'Beber 500 ml de água' },
  { path: '/?start=treino', label: 'Começar o treino do dia' },
  { path: '/?open=foto', label: 'Registrar refeição por foto' }
];
