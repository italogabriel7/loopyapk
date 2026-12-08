import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { checkinInsights, MIN_DAYS_FOR_INSIGHTS, type CheckinDay } from '../../domain/checkins';
import { fmtNum } from '../../domain/dates';
import { alive } from '../../repos/base';
import { checkinRepo } from '../../repos/checkinRepo';

/** Energia e sono: médias e, com 21+ dias, relações simples com o treino. */
export function BodyInsights() {
  const data = useLiveQuery(async () => {
    const checkins = await checkinRepo.list();
    const workouts = (await db.workouts.toArray()).filter(alive);
    const byDay = new Map<string, { volume: number; minutes: number }>();
    for (const w of workouts) {
      const d = byDay.get(w.date) ?? { volume: 0, minutes: 0 };
      for (const it of w.items) {
        d.minutes += it.minutes || 0;
        for (const s of it.setLog ?? []) if (s.weightKg && s.reps) d.volume += s.weightKg * s.reps;
        if (!it.setLog?.length && it.weightKg && it.reps) d.volume += it.weightKg * it.reps * (it.sets || 1);
      }
      byDay.set(w.date, d);
    }
    const days: CheckinDay[] = checkins.map((c) => ({ date: c.date, sleep: c.sleep, energy: c.energy, ...(byDay.get(c.date) ?? { volume: 0, minutes: 0 }) }));
    return { days, insights: checkinInsights(days) };
  }, []);
  if (!data || data.days.length === 0) return null;
  const last7 = data.days.slice(-7);
  const avg = (k: 'sleep' | 'energy') => last7.reduce((s, d) => s + d[k], 0) / last7.length;

  return (
    <section className="card stack" style={{ gap: 10 }} aria-label="Energia e sono">
      <h2 className="title-md">Energia e sono</h2>
      <p className="body">
        Últimos {fmtNum(last7.length)} check-ins: energia {fmtNum(avg('energy'), 1)} e sono {fmtNum(avg('sleep'), 1)} (de 5).
      </p>
      {data.insights.length ? (
        <ul className="body" style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {data.insights.map((t) => <li key={t}>{t}</li>)}
        </ul>
      ) : (
        <p className="label">
          {data.days.length < MIN_DAYS_FOR_INSIGHTS
            ? `Com ${fmtNum(MIN_DAYS_FOR_INSIGHTS)} dias de check-in aparecem relações com o treino (faltam ${fmtNum(MIN_DAYS_FOR_INSIGHTS - data.days.length)}).`
            : 'Ainda sem diferença clara entre dias de sono bom e ruim.'}
        </p>
      )}
    </section>
  );
}
