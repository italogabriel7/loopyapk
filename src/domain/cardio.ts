/** Atalhos de "Outra atividade" na aba Treino. */
export type CardioKind = 'corrida' | 'caminhada' | 'bike' | 'outro';

/** Exercício do seed usado para cada atalho (o MET vem dele; o valor aqui é só o reserva). */
export const CARDIO: Record<CardioKind, { label: string; exercise: string; met: number }> = {
  corrida: { label: 'Corrida', exercise: 'Corrida (8 km/h)', met: 8.3 },
  caminhada: { label: 'Caminhada', exercise: 'Caminhada (5 km/h)', met: 3.5 },
  bike: { label: 'Bike', exercise: 'Bicicleta moderada', met: 7.5 },
  outro: { label: 'Outro', exercise: '', met: 5 }
};
