/** Resposta de voice-note. */
export interface VoiceResult {
  transcricao: string;
  tipo: 'nota' | 'compromisso';
  titulo: string;
  conteudo_markdown: string;
  /** Início do compromisso em ISO UTC; null quando a fala não trouxe data/hora. */
  data_hora_iso: string | null;
}

/**
 * Formato de gravação: o Safari/iOS só grava audio/mp4; os demais preferem webm/opus.
 * `isTypeSupported` vem por parâmetro para dar para testar.
 */
export function pickAudioMime(isTypeSupported: (t: string) => boolean): string {
  for (const t of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac']) if (isTypeSupported(t)) return t;
  return '';
}

export const audioExt = (mime: string) => (mime.includes('mp4') || mime.includes('aac') ? 'm4a' : 'webm');

export const MAX_RECORD_SEC = 120;
