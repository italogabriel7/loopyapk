/** Utilitários da agenda sem dependência de tela (importáveis sem puxar as páginas sob demanda). */
export const fmtHour = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Paleta das cores de compromisso (a primeira é o padrão). */
export const EVENT_COLORS = ['#A78BFA', '#E2FF1F', '#FF5A1F', '#5B8DEF', '#2EC5FF', '#3DDC84', '#8E7CFF', '#FF4D4F'];
