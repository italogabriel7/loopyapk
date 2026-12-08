// Datas no fuso do usuário (as functions rodam em UTC).

const parts = (d: Date, timeZone: string) => {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
};

/** yyyy-MM-dd no fuso. */
export const localDate = (d: Date, timeZone: string) => {
  const p = parts(d, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
};

/** "+HH:MM"/"-HH:MM" do fuso naquele instante. */
export function utcOffset(d: Date, timeZone: string): string {
  const p = parts(d, timeZone);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  const mins = Math.round((asUtc - Math.floor(d.getTime() / 60000) * 60000) / 60000);
  const sign = mins < 0 ? '-' : '+';
  const a = Math.abs(mins);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

/** Texto do "agora" para o prompt: "segunda-feira, 07/12/2026 10:32 (America/Fortaleza, UTC-03:00)". */
export function nowText(d: Date, timeZone: string): string {
  const txt = new Intl.DateTimeFormat('pt-BR', {
    timeZone, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(d);
  return `${txt} (${timeZone}, UTC${utcOffset(d, timeZone)})`;
}

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Segunda-feira da semana de `day`. */
export const weekStart = (day: string) => {
  const wd = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return addDays(day, -((wd + 6) % 7));
};
