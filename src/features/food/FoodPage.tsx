import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Copy, Plus, UtensilsCrossed } from 'lucide-react';
import { DayStrip } from '../../components/DayStrip';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { PhotoStrip } from '../../components/PhotoPicker';
import { useToast } from '../../components/Toast';
import type { Meal, MealType } from '../../db/types';
import { macroGoals, sumNutrients } from '../../domain/calories';
import { fmtNum, shiftDay } from '../../domain/dates';
import { useDay } from '../../hooks/useDay';
import { useProfile } from '../../hooks/useProfile';
import { MEAL_LABEL, MEAL_TYPES, mealRepo, mealTotals } from '../../repos/mealRepo';
import { MealSheet } from './MealSheet';

export default function FoodPage() {
  const [day, date, setDay] = useDay();
  const [params, setParams] = useSearchParams();
  const profile = useProfile();
  const toast = useToast();
  const meals = useLiveQuery(() => mealRepo.byDate(day), [day]);
  const yesterdayCount = useLiveQuery(async () => (await mealRepo.byDate(shiftDay(day, -1))).length, [day]) ?? 0;
  const [sheet, setSheet] = useState<{ meal?: Meal; type?: MealType } | null>(null);

  // atalho do manifest: /comida?novo=1
  useEffect(() => {
    if (params.get('novo') === '1') {
      setSheet({});
      setParams((p) => {
        const n = new URLSearchParams(p);
        n.delete('novo');
        return n;
      }, { replace: true });
    }
  }, [params, setParams]);

  const total = sumNutrients((meals ?? []).map(mealTotals));
  const goal = profile?.kcalGoal ?? 2000;
  const macros = macroGoals(goal);

  const repeatYesterday = async () => {
    const n = await mealRepo.copyDay(shiftDay(day, -1), day);
    toast.show(`${n} refeição(ões) copiada(s) de ontem`);
  };

  return (
    <div className="screen stack">
      <header className="page-header">
        <h1 className="title-lg">Comida</h1>
        {yesterdayCount > 0 && (
          <button className="link-btn row" onClick={repeatYesterday}>
            <Copy size={16} /> Repetir ontem
          </button>
        )}
      </header>

      <DayStrip selected={date} onSelect={setDay} />

      <section className="card stack" aria-label="Total do dia">
        <div className="row-between">
          <span className="title-lg num">
            {fmtNum(total.kcal)} <span className="label">/ {fmtNum(goal)} kcal</span>
          </span>
          <span className="label num">{fmtNum(Math.max(0, goal - total.kcal))} restantes</span>
        </div>
        <div className="grid-3">
          <MacroBar label="Proteína" value={total.protein} goal={macros.protein} color="var(--burned)" />
          <MacroBar label="Carbo" value={total.carb} goal={macros.carb} color="var(--accent)" />
          <MacroBar label="Gordura" value={total.fat} goal={macros.fat} color="var(--calories)" />
        </div>
      </section>

      {meals && meals.length === 0 && (
        <EmptyState icon={UtensilsCrossed} text="Nenhuma refeição neste dia." actionLabel="Registrar refeição" onAction={() => setSheet({})} />
      )}

      {meals &&
        meals.length > 0 &&
        MEAL_TYPES.map((t) => {
          const group = meals.filter((m) => m.type === t);
          const kcal = group.reduce((s, m) => s + mealTotals(m).kcal, 0);
          return (
            <section key={t} className="stack" style={{ gap: 8 }}>
              <div className="section-title">
                <h2 className="title-md">{MEAL_LABEL[t]}</h2>
                <div className="row">
                  <span className="label num">{fmtNum(kcal)} kcal</span>
                  <button className="icon-btn" aria-label={`Adicionar em ${MEAL_LABEL[t]}`} onClick={() => setSheet({ type: t })}>
                    <Plus size={20} color="var(--accent)" />
                  </button>
                </div>
              </div>
              {group.map((m) => (
                <button key={m.id} className="card" style={{ textAlign: 'left', color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: 8 }} onClick={() => setSheet({ meal: m })}>
                  <div className="row-between">
                    <span className="label">{m.time}</span>
                    <span className="body num" style={{ color: 'var(--calories)', fontWeight: 600 }}>{fmtNum(mealTotals(m).kcal)} kcal</span>
                  </div>
                  <span className="body">{m.items.map((i) => `${i.name} (${fmtNum(i.grams)} g)`).join(', ')}</span>
                  {m.note && <span className="label">{m.note}</span>}
                  <PhotoStrip photos={m.photos} />
                </button>
              ))}
            </section>
          );
        })}

      {meals && meals.length === 0 && yesterdayCount > 0 && (
        <button className="btn-ghost" onClick={repeatYesterday}>
          <Copy size={18} /> Repetir refeições de ontem
        </button>
      )}

      <Fab label="Registrar refeição" onClick={() => setSheet({})} />
      <MealSheet open={!!sheet} onClose={() => setSheet(null)} date={day} meal={sheet?.meal} defaultType={sheet?.type} />
    </div>
  );
}

export function MacroBar({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span className="label">{label}</span>
      <div className="bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemax={goal}>
        <span style={{ width: `${Math.min(100, (value / Math.max(goal, 1)) * 100)}%`, background: color }} />
      </div>
      <span className="label num">
        {fmtNum(value)}/{fmtNum(goal)} g
      </span>
    </div>
  );
}
