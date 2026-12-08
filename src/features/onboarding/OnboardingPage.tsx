import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { FormField, NumberInput, TextInput } from '../../components/FormField';
import { LoopyLogo } from '../../components/brand/LoopyLogo';
import { MascotHero } from '../../components/brand/MascotProvisional';
import { heroSize } from '../../components/brand/mascotAssets';
import type { PhotoRef } from '../../db/types';
import { kcalGoal } from '../../domain/calories';
import { fmtNum } from '../../domain/dates';
import { DEFAULT_GLASSES, waterGoal } from '../../domain/water';
import { useProfile } from '../../hooks/useProfile';
import { profileRepo } from '../../repos/profileRepo';
import { requestPersistentStorage } from '../../services/media';
import { AvatarPicker } from '../profile/AvatarPicker';
import { BodyBasics, BodyGoals, bodyValid, type BodyForm } from '../profile/BodyFields';
import styles from './OnboardingPage.module.css';

const STEPS = ['Como você se chama?', 'Seu corpo', 'Atividade e objetivo', 'Suas metas'];

export default function OnboardingPage() {
  const navigate = useNavigate();
  const existing = useProfile();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<PhotoRef | null>(null);
  const [body, setBody] = useState<BodyForm>({ sex: 'M', birthDate: '', heightCm: null, weightKg: null, activity: 'moderado', goal: 'manter' });
  const [goals, setGoals] = useState<{ kcal: number | null; water: number | null }>({ kcal: null, water: null });
  const [saving, setSaving] = useState(false);

  if (existing) return <Navigate to="/" replace />;

  const computed = bodyValid(body)
    ? {
        kcal: kcalGoal({ ...body, heightCm: body.heightCm!, weightKg: body.weightKg! }),
        water: waterGoal(body.weightKg!)
      }
    : { kcal: 0, water: 0 };

  const canNext = step === 0 ? name.trim().length > 0 : step === 1 ? bodyValid(body) : true;

  const next = async () => {
    if (step === 2) setGoals({ kcal: computed.kcal, water: computed.water });
    if (step < 3) return setStep(step + 1);
    setSaving(true);
    await profileRepo.save({
      name: name.trim(),
      photo,
      sex: body.sex,
      birthDate: body.birthDate,
      heightCm: body.heightCm!,
      weightKg: body.weightKg!,
      activity: body.activity,
      goal: body.goal,
      kcalGoal: goals.kcal ?? computed.kcal,
      waterGoalMl: goals.water ?? computed.water,
      settings: { glassSizes: DEFAULT_GLASSES }
    });
    void requestPersistentStorage();
    navigate('/', { replace: true });
  };

  return (
    <main className={`screen screen--full ${styles.page}`}>
      <header className="page-header">
        {step > 0 ? (
          <button className="icon-btn" aria-label="Voltar" onClick={() => setStep(step - 1)}>
            <ArrowLeft size={24} />
          </button>
        ) : (
          <span style={{ width: 44 }} />
        )}
        <div className={styles.dots} aria-label={`Passo ${step + 1} de ${STEPS.length}`}>
          {STEPS.map((_, i) => (
            <span key={i} className={i <= step ? styles.dotOn : ''} />
          ))}
        </div>
        <span style={{ width: 44 }} />
      </header>

      {step === 0 && (
        <div className={styles.welcome}>
          <MascotHero size={heroSize()} />
          <LoopyLogo size="md" />
          <p className={styles.tagline}>Organize sua rotina, cuide da sua saúde e evolua todos os dias.</p>
        </div>
      )}

      <h1 className="display" style={{ margin: step === 0 ? '8px 0 20px' : '16px 0 24px' }}>{STEPS[step]}</h1>

      <div className={styles.body}>
        {step === 0 && (
          <div className="form-stack">
            <AvatarPicker name={name} value={photo} onChange={setPhoto} />
            <FormField label="Nome">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" placeholder="Seu nome" autoFocus />
            </FormField>
          </div>
        )}
        {step === 1 && <BodyBasics value={body} onChange={setBody} />}
        {step === 2 && <BodyGoals value={body} onChange={setBody} />}
        {step === 3 && (
          <div className="form-stack">
            <p className="body muted">Calculamos pelas fórmulas de Mifflin-St Jeor (calorias) e 35 ml/kg (água). Você pode ajustar.</p>
            <div className="card">
              <FormField label="Meta diária de calorias (kcal)" hint={`Sugerido: ${fmtNum(computed.kcal)} kcal`}>
                <NumberInput integer value={goals.kcal} onChange={(v) => setGoals({ ...goals, kcal: v })} />
              </FormField>
            </div>
            <div className="card">
              <FormField label="Meta diária de água (ml)" hint={`Sugerido: ${fmtNum(computed.water)} ml`}>
                <NumberInput integer value={goals.water} onChange={(v) => setGoals({ ...goals, water: v })} />
              </FormField>
            </div>
          </div>
        )}
      </div>

      <button className="btn-primary" disabled={!canNext || saving} onClick={next}>
        {step < 3 ? 'Continuar' : 'Começar'}
      </button>
    </main>
  );
}
