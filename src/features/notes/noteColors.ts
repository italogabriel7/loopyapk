import type { NoteColor } from '../../db/types';

export const NOTE_COLORS: { value: NoteColor; label: string }[] = [
  { value: 'default', label: 'Padrão' },
  { value: 'lime', label: 'Limão' },
  { value: 'orange', label: 'Laranja' },
  { value: 'blue', label: 'Azul' },
  { value: 'purple', label: 'Roxo' },
  { value: 'green', label: 'Verde' }
];

export const noteBg = (c: NoteColor) => `var(--note-${c})`;
