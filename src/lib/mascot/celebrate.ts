import { settings } from '../../db/settings';

const KEY = 'lastCelebrationAt';

/** Recorde ou marco de sequência: o mascote fica "comemorando" por 2 h. */
export const markCelebration = (at = Date.now()) => settings.set(KEY, at);
export const lastCelebration = () => settings.get<number | null>(KEY, null);
