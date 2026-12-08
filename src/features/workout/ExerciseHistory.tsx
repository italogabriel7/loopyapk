import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft } from 'lucide-react';
import { LineChart } from '../../components/LineChart';
import { db } from '../../db/schema';
import { capitalize, fmtDayHeader, fmtNum, parseDay } from '../../domain/dates';
import { bests, epley, setsInWorkout } from '../../lib/workout/records';
import { alive } from '../../repos/base';

/** /treino/exercicio/:id — carga por sessão (maior peso) e recordes de um exercício. */
export default function ExerciseHistory() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const workouts = (await db.workouts.toArray()).filter(alive).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const name =
      (await db.exercises.get(id))?.name ?? workouts.flatMap((w) => w.items).find((i) => i.exerciseId === id)?.name ?? 'Exercício';
    const sessions = workouts
      .map((w) => ({ date: w.date, sets: setsInWorkout(w, id) }))
      .filter((s) => s.sets.length > 0)
      .map((s) => {
        const top = s.sets.reduce((a, b) => (b.weightKg > a.weightKg || (b.weightKg === a.weightKg && b.reps > a.reps) ? b : a));
        return { date: s.date, top, sets: s.sets.length };
      });
    return { name, sessions, all: sessions.length ? workouts.flatMap((w) => setsInWorkout(w, id)) : [] };
  }, [id]);

  if (!data) return null;
  const b = bests(data.all);
  // vários treinos no mesmo dia: fica o maior peso do dia
  const byDay = new Map<string, number>();
  for (const s of data.sessions) byDay.set(s.date, Math.max(byDay.get(s.date) ?? 0, s.top.weightKg));

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className="display ellipsis" style={{ fontSize: 22 }}>{data.name}</h1>
      </header>

      {data.sessions.length === 0 ? (
        <p className="card muted">Ainda não há séries com peso registradas para este exercício.</p>
      ) : (
        <>
          <div className="grid-2">
            <div className="card">
              <div className="label">Maior peso</div>
              <div className="num" style={{ fontSize: 22, fontWeight: 800 }}>{fmtNum(b.maxWeight, 1)} kg</div>
            </div>
            <div className="card">
              <div className="label">1RM estimado</div>
              <div className="num" style={{ fontSize: 22, fontWeight: 800 }}>{fmtNum(b.max1rm, 1)} kg</div>
            </div>
          </div>

          <section className="card stack" style={{ gap: 8 }} aria-label="Carga por sessão">
            <span className="label">Maior peso por sessão</span>
            {byDay.size > 1 ? (
              <LineChart points={[...byDay].map(([date, value]) => ({ date, value }))} unit="kg" />
            ) : (
              <p className="muted">O gráfico aparece a partir da segunda sessão.</p>
            )}
          </section>

          <section className="card" style={{ paddingTop: 4, paddingBottom: 4 }} aria-label="Sessões">
            <ul className="list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {[...data.sessions].reverse().map((s, i) => (
                <li key={i} className="list-item">
                  <span className="grow">{capitalize(fmtDayHeader(parseDay(s.date)))}</span>
                  <span className="num">
                    {fmtNum(s.top.weightKg, 1)} kg × {s.top.reps}
                    <span className="muted"> · 1RM {fmtNum(epley(s.top.weightKg, s.top.reps), 1)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
