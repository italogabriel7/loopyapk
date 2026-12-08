import type { MascotMood } from '../../lib/mascot/rules';

/** Estados do mascote (nomes dos arquivos em public/mascot/{estado}.webp). */
export const MASCOT_STATES = [
  'feliz', 'focado', 'treinando', 'comendo', 'hidratando', 'dormindo',
  'conquista', 'planejando', 'motivado', 'sonolento', 'concluido'
] as const;
export type MascotState = (typeof MASCOT_STATES)[number];

/**
 * Arquivos finais que JÁ existem em public/mascot/ (512×512, fundo transparente,
 * `{estado}.webp` e `{estado}@2x.webp`). Ao adicionar uma arte, inclua o estado aqui:
 * assim o app não pede arquivos que não existem (nem gera 404).
 * Lista vazia = todas as telas usam o fallback (símbolo de infinito).
 */
export const AVAILABLE_MASCOTS: readonly MascotState[] = [];

export const MASCOT_LABEL: Record<MascotState, string> = {
  feliz: 'Loopy feliz',
  focado: 'Loopy focado',
  treinando: 'Loopy treinando',
  comendo: 'Loopy comendo',
  hidratando: 'Loopy bebendo água',
  dormindo: 'Loopy dormindo',
  conquista: 'Loopy comemorando',
  planejando: 'Loopy planejando',
  motivado: 'Loopy animado',
  sonolento: 'Loopy com sono',
  concluido: 'Loopy com tudo concluído'
};

/** Humor calculado pelas regras do dia → estado visual. */
export function moodToState(mood: MascotMood): MascotState {
  switch (mood) {
    case 'sleepy':
      return 'sonolento';
    case 'celebrate':
      return 'conquista';
    case 'sad':
      return 'hidratando';
    default:
      return 'feliz';
  }
}

/** Mascote das boas-vindas: 220px, menor em telas baixas para o formulário continuar visível. */
export const heroSize = () => (typeof window === 'undefined' ? 220 : Math.max(140, Math.min(220, Math.round(window.innerHeight * 0.26))));
