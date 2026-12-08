import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Camera, Loader2, Minus, Plus, X } from 'lucide-react';
import { useUndoToast } from '../../components/ui/UndoToast';
import type { MealType } from '../../db/types';
import { mealPrep, photoNutrients, photoToMealItem, stepGrams, type PhotoAnalysis, type PhotoItem } from '../../domain/aiFood';
import { sumNutrients } from '../../domain/calories';
import { fmtNum, nowTime } from '../../domain/dates';
import { useDay } from '../../hooks/useDay';
import { aiMessage, invokeAI } from '../../lib/ai';
import { MEAL_LABEL, MEAL_TYPES, mealRepo, mealTypeFor } from '../../repos/mealRepo';
import { PhotoCapture } from './PhotoCapture';
import styles from './PhotoReviewPage.module.css';

export interface PhotoState {
  base64: string;
  dataUrl: string;
}

/**
 * /comida/foto?refeicao=almoco — a foto (já reduzida) chega pelo state da navegação.
 * Nada é salvo sem o "Salvar"; a foto não é guardada em lugar nenhum.
 */
export default function PhotoReviewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [day] = useDay();
  const undoToast = useUndoToast();
  const raw = params.get('refeicao') as MealType | null;
  const mealType: MealType = raw && MEAL_TYPES.includes(raw) ? raw : mealTypeFor(nowTime());
  const label = MEAL_LABEL[mealType];

  const [photo, setPhoto] = useState<PhotoState | null>((location.state as PhotoState | null) ?? null);
  const [items, setItems] = useState<PhotoItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!photo || sent.current === photo.base64) return; // StrictMode roda o efeito 2x
    sent.current = photo.base64;
    setItems(null);
    setError(null);
    invokeAI<PhotoAnalysis>('analyze-food-photo', { image_base64: photo.base64, media_type: 'image/jpeg', meal_type: mealType })
      .then((r) => setItems(r.items))
      .catch((e) => setError(aiMessage(e)));
  }, [photo, mealType]);

  const patch = (i: number, p: Partial<PhotoItem>) => setItems((cur) => cur && cur.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const total = sumNutrients((items ?? []).map(photoNutrients));
  const valid = !!items?.length && items.every((it) => it.nome.trim() && it.gramas > 0);

  const save = async () => {
    if (!items || !valid) return;
    setSaving(true);
    const undos: (() => Promise<void>)[] = [];
    for (const it of items) undos.push((await mealRepo.addItem(day, mealType, photoToMealItem(it), nowTime())).undo);
    navigate(-1);
    undoToast.show(`${fmtNum(items.length)} ${items.length === 1 ? 'item salvo' : 'itens salvos'} ${mealPrep(mealType)} ${label.toLowerCase()}`, async () => {
      for (const u of undos.reverse()) await u();
    });
  };

  return (
    <main className="screen screen--full stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} aria-hidden />
        </button>
        <h1 className="title-md">Foto do prato</h1>
      </header>

      {!photo ? (
        <div className="card stack">
          <p className="body">Tire uma foto do prato para a IA estimar os alimentos e as porções.</p>
          <PhotoCapture className="btn-primary" onPhoto={setPhoto}>
            <Camera size={18} aria-hidden /> Tirar foto
          </PhotoCapture>
        </div>
      ) : (
        <>
          <img src={photo.dataUrl} alt="Foto do prato" className={styles.photo} />

          {error ? (
            <div className="card stack" role="alert">
              <p className="body">{error}</p>
              <div className="row">
                <button
                  className="btn-ghost"
                  style={{ flex: 1 }}
                  onClick={() => {
                    sent.current = null;
                    setPhoto({ ...photo });
                  }}
                >
                  Tentar de novo
                </button>
                <PhotoCapture className="btn-ghost" style={{ flex: 1 }} onPhoto={setPhoto}>
                  <Camera size={18} aria-hidden /> Outra foto
                </PhotoCapture>
              </div>
            </div>
          ) : items === null ? (
            <p className={`card row ${styles.loading}`} role="status">
              <Loader2 size={20} className="spin" aria-hidden /> Analisando a foto…
            </p>
          ) : items.length === 0 ? (
            <div className="card stack">
              <p className="body">Não reconheci alimentos nesta foto.</p>
              <PhotoCapture className="btn-ghost" onPhoto={setPhoto}>
                <Camera size={18} aria-hidden /> Outra foto
              </PhotoCapture>
            </div>
          ) : (
            <>
              <p className={styles.warning} role="note">
                <AlertTriangle size={18} aria-hidden /> Estimativa: confira as porções
              </p>

              <ul className={`card ${styles.list}`} aria-label="Alimentos encontrados">
                {items.map((it, i) => {
                  const n = photoNutrients(it);
                  return (
                    <li key={i} className={styles.item}>
                      <div className="row" style={{ gap: 4 }}>
                        <input
                          className={`input ${styles.name}`}
                          value={it.nome}
                          aria-label={`Nome do item ${i + 1}`}
                          onChange={(e) => patch(i, { nome: e.target.value })}
                        />
                        <button className="icon-btn" aria-label={`Remover ${it.nome}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
                          <X size={18} aria-hidden />
                        </button>
                      </div>
                      <div className="row" style={{ gap: 8 }}>
                        <div className={styles.stepper}>
                          <button className="icon-btn" aria-label={`Menos 10 g de ${it.nome}`} disabled={it.gramas <= 10} onClick={() => patch(i, { gramas: stepGrams(it.gramas, -1) })}>
                            <Minus size={18} aria-hidden />
                          </button>
                          <span className={styles.grams} aria-live="polite">{fmtNum(it.gramas)} g</span>
                          <button className="icon-btn" aria-label={`Mais 10 g de ${it.nome}`} onClick={() => patch(i, { gramas: stepGrams(it.gramas, 1) })}>
                            <Plus size={18} aria-hidden />
                          </button>
                        </div>
                        <span className="grow" />
                        <span className={styles.kcal}>{fmtNum(n.kcal)} kcal</span>
                      </div>
                      <span className="label">
                        {it.source === 'taco' ? `TACO: ${it.taco_nome}` : 'Valores estimados pela IA'} · P {fmtNum(n.protein, 1)} g · C {fmtNum(n.carb, 1)} g · G {fmtNum(n.fat, 1)} g
                      </span>
                    </li>
                  );
                })}
              </ul>

              <p className={styles.total} aria-live="polite">
                Total: <strong>{fmtNum(total.kcal)} kcal</strong> · P {fmtNum(total.protein, 1)} g
              </p>

              <button className="btn-primary" disabled={!valid || saving} onClick={() => void save()}>
                Salvar {mealPrep(mealType)} {label.toLowerCase()}
              </button>
            </>
          )}
        </>
      )}
    </main>
  );
}
