import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Camera, Loader2, Plus, ScanBarcode, Search, Star } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { useUndoToast } from '../../components/ui/UndoToast';
import type { Food, MealType } from '../../db/types';
import { itemNutrients } from '../../domain/calories';
import { fmtNum, nowTime } from '../../domain/dates';
import { useDay } from '../../hooks/useDay';
import { favoriteRepo, foodRepo } from '../../repos/foodRepo';
import { MEAL_LABEL, MEAL_TYPES, mealRepo, mealTypeFor } from '../../repos/mealRepo';
import { lookup, type FoodDraft } from '../../services/barcode';
import { BarcodeScanner } from './BarcodeScanner';
import { CustomFoodSheet } from './CustomFoodSheet';
import { toMealItem } from './MealSheet';
import { PhotoCapture } from './PhotoCapture';
import { PortionSheet } from './PortionSheet';
import styles from './FoodSearchPage.module.css';

type Tab = 'recentes' | 'favoritos' | 'buscar';

/** /comida/adicionar?refeicao=almoco[&dia=yyyy-MM-dd] — adicionar alimentos a uma refeição. */
export default function FoodSearchPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [day] = useDay();
  const raw = params.get('refeicao') as MealType | null;
  const mealType: MealType = raw && MEAL_TYPES.includes(raw) ? raw : mealTypeFor(nowTime());
  const label = MEAL_LABEL[mealType];
  const toast = useToast();
  const undoToast = useUndoToast();

  const recents = useLiveQuery(() => foodRepo.recents(20), []);
  const lastGrams = useLiveQuery(async () => new Map((await foodRepo.recents(500)).map((r) => [r.food.id, r.grams])), []);
  const favorites = useLiveQuery(() => favoriteRepo.list(), []);
  const favIds = useMemo(() => new Set((favorites ?? []).map((f) => f.food.id)), [favorites]);

  const [tab, setTab] = useState<Tab | null>(null);
  const activeTab: Tab = tab ?? (recents === undefined ? 'recentes' : recents.length ? 'recentes' : 'buscar');
  const [query, setQuery] = useState('');
  const results = useLiveQuery(() => (activeTab === 'buscar' ? foodRepo.search(query, 60) : Promise.resolve([] as Food[])), [activeTab, query]) ?? [];

  const [portion, setPortion] = useState<{ food: Food; grams: number } | null>(null);
  const [editing, setEditing] = useState<{ food?: Food | null; draft?: FoodDraft | null; note?: string } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [looking, setLooking] = useState(false);
  const [added, setAdded] = useState(0);

  const gramsFor = (f: Food, fallback?: number | null) => fallback ?? lastGrams?.get(f.id) ?? f.portionGrams ?? 100;

  const add = async (food: Food, grams: number) => {
    const { undo } = await mealRepo.addItem(day, mealType, toMealItem(food, grams), nowTime());
    setAdded((n) => n + 1);
    undoToast.show(`${food.name} (${fmtNum(grams)} g) no ${label.toLowerCase()}`, async () => {
      await undo();
      setAdded((n) => Math.max(0, n - 1));
    });
  };

  const toggleFav = async (food: Food) => {
    const on = await favoriteRepo.toggle(food.id, lastGrams?.get(food.id));
    toast.show(on ? `${food.name} nos favoritos` : `${food.name} saiu dos favoritos`);
  };

  const onCode = async (code: string) => {
    setScanning(false);
    setLooking(true);
    const r = await lookup(code);
    setLooking(false);
    if (r.source === 'local') return setPortion({ food: r.food, grams: gramsFor(r.food) });
    if (r.source === 'off') return setEditing({ draft: r.draft, note: 'Encontrado no Open Food Facts. Confira os valores e salve.' });
    toast.show(navigator.onLine ? 'Produto não encontrado. Cadastre os dados.' : 'Sem internet: cadastre os dados à mão.');
    setEditing({ draft: r.draft });
  };

  const rows: { food: Food; grams: number }[] =
    activeTab === 'recentes'
      ? recents ?? []
      : activeTab === 'favoritos'
        ? (favorites ?? []).map(({ food, fav }) => ({ food, grams: gramsFor(food, fav.defaultGrams) }))
        : results.map((food) => ({ food, grams: gramsFor(food) }));

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className={`${styles.title} ellipsis`}>{label}</h1>
        <PhotoCapture
          className="icon-btn"
          ariaLabel="Registrar por foto"
          onPhoto={(p) => {
            const q = new URLSearchParams(params);
            q.set('refeicao', mealType);
            navigate(`/comida/foto?${q}`, { state: p });
          }}
        >
          <Camera size={22} aria-hidden />
        </PhotoCapture>
        {added > 0 && (
          <button className="link-btn" onClick={() => navigate(-1)}>
            Concluir
          </button>
        )}
      </header>

      <SegmentedControl
        ariaLabel="Origem dos alimentos"
        options={[
          { value: 'recentes', label: 'Recentes' },
          { value: 'favoritos', label: 'Favoritos' },
          { value: 'buscar', label: 'Buscar' }
        ]}
        value={activeTab}
        onChange={setTab}
      />

      {activeTab === 'buscar' && (
        <>
          <div style={{ position: 'relative' }}>
            <Search size={18} className={styles.searchIcon} aria-hidden />
            <input
              className="input"
              style={{ paddingLeft: 40 }}
              placeholder="Buscar alimento"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Buscar alimento"
              type="search"
              autoFocus
            />
          </div>
          <div className="row">
            <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setEditing({ draft: { name: query } })}>
              <Plus size={18} aria-hidden /> Criar alimento
            </button>
            <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setScanning(true)} disabled={looking}>
              {looking ? <Loader2 size={18} className="spin" aria-hidden /> : <ScanBarcode size={18} aria-hidden />} Código de barras
            </button>
          </div>
        </>
      )}

      <section className="card" style={{ paddingTop: 4, paddingBottom: 4 }} aria-label="Alimentos">
        {rows.length === 0 ? (
          <p className="muted" style={{ padding: '16px 0' }}>
            {activeTab === 'recentes'
              ? 'Os alimentos que você registrar aparecem aqui.'
              : activeTab === 'favoritos'
                ? 'Toque na estrela de um alimento para guardá-lo aqui.'
                : query
                  ? `Nada encontrado para “${query}”. Toque em “Criar alimento”.`
                  : 'Digite para buscar.'}
          </p>
        ) : (
          <ul className={styles.list}>
            {rows.map(({ food, grams }) => {
              const fav = favIds.has(food.id);
              return (
                <li key={food.id} className={styles.row}>
                  <button className={styles.main} onClick={() => setPortion({ food, grams })}>
                    <span className={`${styles.name} ellipsis`}>{food.name}</span>
                    <span className={styles.sub}>
                      {fmtNum(grams)} g · {fmtNum(itemNutrients(food, grams).kcal)} kcal
                    </span>
                  </button>
                  <button
                    className={styles.star}
                    aria-pressed={fav}
                    aria-label={fav ? `Tirar ${food.name} dos favoritos` : `Favoritar ${food.name}`}
                    onClick={() => void toggleFav(food)}
                  >
                    <Star size={20} fill={fav ? 'currentColor' : 'none'} aria-hidden />
                  </button>
                  <button className={styles.add} aria-label={`Adicionar ${fmtNum(grams)} g de ${food.name}`} onClick={() => void add(food, grams)}>
                    <Plus size={20} strokeWidth={2.4} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <PortionSheet
        food={portion?.food ?? null}
        initialGrams={portion?.grams ?? 100}
        onClose={() => setPortion(null)}
        onAdd={(f, g) => {
          setPortion(null);
          void add(f, g);
        }}
      />
      <CustomFoodSheet
        open={!!editing}
        onClose={() => setEditing(null)}
        food={editing?.food}
        draft={editing?.draft}
        note={editing?.note}
        onSaved={(f) => setPortion({ food: f, grams: f.portionGrams ?? 100 })}
      />
      <BarcodeScanner open={scanning} onClose={() => setScanning(false)} onCode={onCode} />
    </main>
  );
}
