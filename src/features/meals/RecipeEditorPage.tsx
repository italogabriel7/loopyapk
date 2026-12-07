import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { FormField, NumberInput, TextInput } from '../../components/FormField';
import { PhotoPicker } from '../../components/PhotoPicker';
import type { PhotoRef, Recipe, RecipeItem } from '../../db/types';
import { fmtNum } from '../../domain/dates';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { newId } from '../../repos/base';
import { foodRepo } from '../../repos/foodRepo';
import { recipeNutrition, recipeRepo } from '../../repos/recipeRepo';
import { FoodSearch } from '../food/FoodSearch';

/** /marmitas/:id ("nova" cria). */
export default function RecipeEditorPage() {
  const { id = 'nova' } = useParams();
  const recipe = useLiveQuery(async () => (id === 'nova' ? null : (await recipeRepo.get(id)) ?? null), [id]);
  if (recipe === undefined) return null;
  return <Editor key={recipe?.id ?? 'nova'} recipe={recipe} />;
}

function Editor({ recipe }: { recipe: Recipe | null }) {
  const navigate = useNavigate();
  const undoDelete = useUndoDelete();
  const foods = useLiveQuery(() => foodRepo.map(), []);
  const [id] = useState(recipe?.id ?? newId());
  const [name, setName] = useState(recipe?.name ?? '');
  const [servings, setServings] = useState<number | null>(recipe?.servings ?? 1);
  const [items, setItems] = useState<RecipeItem[]>(recipe?.items ?? []);
  const [steps, setSteps] = useState(recipe?.steps ?? '');
  const [photos, setPhotos] = useState<PhotoRef[]>(recipe?.photos ?? []);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!recipe) setPicking(false);
  }, [recipe]);

  const n = foods ? recipeNutrition({ items, servings: servings ?? 1 }, foods) : null;
  const valid = name.trim() && servings && servings > 0 && items.length > 0;

  const save = async () => {
    if (!valid) return;
    const data = { name: name.trim(), servings: servings!, items, steps: steps.trim() || null, photos };
    if (recipe) await recipeRepo.update(recipe.id, data);
    else await recipeRepo.create({ id, ...data });
    navigate('/marmitas', { replace: true });
  };

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="title-lg">{recipe ? 'Editar receita' : 'Nova receita'}</h1>
        {recipe && (
          <button
            className="icon-btn text-danger"
            aria-label="Excluir receita"
            onClick={async () => {
              navigate('/marmitas', { replace: true });
              await undoDelete(recipeRepo, recipe.id, 'Receita excluída');
            }}
          >
            <Trash2 size={20} />
          </button>
        )}
      </header>

      <div className="form-stack">
        <FormField label="Nome">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Frango com batata-doce" />
        </FormField>
        <FormField label="Rende quantas porções (marmitas)?">
          <NumberInput value={servings} onChange={setServings} />
        </FormField>

        {n && (
          <section className="card stack" style={{ gap: 4 }}>
            <span className="label">Por porção</span>
            <span className="title-lg num" style={{ color: 'var(--calories)' }}>{fmtNum(n.perServing.kcal)} kcal</span>
            <span className="label num">
              P {fmtNum(n.perServing.protein, 1)} g · C {fmtNum(n.perServing.carb, 1)} g · G {fmtNum(n.perServing.fat, 1)} g · total {fmtNum(n.total.kcal)} kcal
            </span>
          </section>
        )}

        <section>
          <span className="label">Ingredientes (receita inteira)</span>
          <div className="list">
            {items.map((it, i) => (
              <div key={`${it.foodId}-${i}`} className="list-item">
                <span className="grow body ellipsis">{it.name}</span>
                <div style={{ width: 92 }}>
                  <NumberInput aria-label={`Gramas de ${it.name}`} value={it.grams} onChange={(g) => setItems(items.map((x, j) => (j === i ? { ...x, grams: g ?? 0 } : x)))} />
                </div>
                <span className="label">g</span>
                <button className="icon-btn" aria-label={`Remover ${it.name}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
                  <X size={18} />
                </button>
              </div>
            ))}
          </div>
          <button className="btn-ghost" style={{ width: '100%', marginTop: 8 }} onClick={() => setPicking(true)}>
            <Plus size={18} /> Adicionar ingrediente
          </button>
        </section>

        <FormField label="Modo de preparo">
          <textarea className="input" rows={4} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder="Opcional" />
        </FormField>
        <FormField label="Fotos">
          <PhotoPicker value={photos} onChange={setPhotos} table="recipes" recordId={id} />
        </FormField>
      </div>

      <button className="btn-primary" disabled={!valid} onClick={save}>
        Salvar
      </button>

      <FoodSearch
        open={picking}
        onClose={() => setPicking(false)}
        title="Adicionar ingrediente"
        onPick={(f, g) => setItems((cur) => [...cur, { foodId: f.id, name: f.name, grams: g }])}
      />
    </main>
  );
}
