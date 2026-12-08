import { useEffect, useState } from 'react';
import { startOfWeek } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ChefHat, ListChecks, ShoppingCart } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { NumberInput } from '../../components/FormField';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { usePhotoURL } from '../../components/usePhotoURL';
import type { Recipe } from '../../db/types';
import { fmtNum, toDay } from '../../domain/dates';
import { settings } from '../../db/settings';
import { foodRepo } from '../../repos/foodRepo';
import { recipeNutrition, recipeRepo } from '../../repos/recipeRepo';
import { shoppingRepo } from '../../repos/shoppingRepo';

export default function RecipesPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const recipes = useLiveQuery(() => recipeRepo.list(), []);
  const foods = useLiveQuery(() => foodRepo.map(), []);
  const [gen, setGen] = useState(false);
  const [qty, setQty] = useState<Record<string, number | null>>({});
  // plano de marmitas da semana (seg–dom): fica salvo para reabrir e ajustar
  const planKey = `mealPrepPlan:${toDay(startOfWeek(new Date(), { weekStartsOn: 1 }))}`;
  useEffect(() => {
    if (gen) void settings.get<Record<string, number | null>>(planKey, {}).then(setQty);
  }, [gen, planKey]);
  const changeQty = (id: string, v: number | null) => {
    const next = { ...qty, [id]: v };
    setQty(next);
    void settings.set(planKey, next);
  };

  const generate = async () => {
    const selections = (recipes ?? []).filter((r) => (qty[r.id] ?? 0) > 0).map((r) => ({ recipe: r, marmitas: qty[r.id]! }));
    const n = await shoppingRepo.addFromRecipes(selections);
    setGen(false);
    toast.show(`${n} ingrediente(s) na lista de compras`);
    navigate('/compras');
  };

  return (
    <div className="screen stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="display">Marmitas</h1>
        <button className="icon-btn" aria-label="Lista de compras" onClick={() => navigate('/compras')}>
          <ShoppingCart size={22} />
        </button>
      </header>

      {recipes && recipes.length > 0 && (
        <button className="btn-ghost" onClick={() => setGen(true)}>
          <ListChecks size={18} /> Gerar lista de compras
        </button>
      )}

      {recipes?.length === 0 && <EmptyState icon={ChefHat} text="Nenhuma receita ou marmita." actionLabel="Nova receita" onAction={() => navigate('/marmitas/nova')} />}

      {recipes?.map((r) => {
        const n = foods ? recipeNutrition(r, foods).perServing : null;
        return <RecipeCard key={r.id} recipe={r} kcal={n?.kcal} macros={n ? `P ${fmtNum(n.protein)} · C ${fmtNum(n.carb)} · G ${fmtNum(n.fat)} g` : ''} onOpen={() => navigate(`/marmitas/${r.id}`)} />;
      })}

      <Fab label="Nova receita" onClick={() => navigate('/marmitas/nova')} />

      <Sheet
        open={gen}
        onClose={() => setGen(false)}
        title="Marmitas da semana"
        tall
        footer={
          <button className="btn-primary" disabled={!Object.values(qty).some((v) => (v ?? 0) > 0)} onClick={generate}>
            Gerar lista
          </button>
        }
      >
        <div className="list">
          {recipes?.map((r) => (
            <div key={r.id} className="list-item">
              <div className="grow">
                <div className="body-lg ellipsis">{r.name}</div>
                <div className="label">Receita rende {fmtNum(r.servings, 1)} porção(ões)</div>
              </div>
              <div style={{ width: 90 }}>
                <NumberInput integer aria-label={`Marmitas de ${r.name}`} placeholder="0" value={qty[r.id] ?? null} onChange={(v) => changeQty(r.id, v)} />
              </div>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function RecipeCard({ recipe, kcal, macros, onOpen }: { recipe: Recipe; kcal?: number; macros: string; onOpen: () => void }) {
  const url = usePhotoURL(recipe.photos[0]?.path);
  return (
    <button className="card row" style={{ textAlign: 'left', color: 'var(--text)' }} onClick={onOpen}>
      <div style={{ width: 56, height: 56, borderRadius: 12, overflow: 'hidden', background: 'var(--surface-2)', flex: 'none', display: 'grid', placeItems: 'center' }}>
        {url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <ChefHat size={22} color="var(--text-2)" />}
      </div>
      <div className="grow">
        <div className="title-md ellipsis">{recipe.name}</div>
        <div className="label">{fmtNum(recipe.servings, 1)} porção(ões) · {macros}</div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div className="title-md num" style={{ color: 'var(--calories)' }}>{kcal != null ? fmtNum(kcal) : '–'}</div>
        <div className="label">kcal/porção</div>
      </div>
    </button>
  );
}
