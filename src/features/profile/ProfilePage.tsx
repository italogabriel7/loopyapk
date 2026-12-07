import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Settings } from 'lucide-react';
import { FormField, NumberInput, TextInput } from '../../components/FormField';
import { useToast } from '../../components/Toast';
import type { PhotoRef, Profile } from '../../db/types';
import { bmr, kcalGoal, tdee } from '../../domain/calories';
import { fmtNum } from '../../domain/dates';
import { waterGoal } from '../../domain/water';
import { useProfile } from '../../hooks/useProfile';
import { profileRepo } from '../../repos/profileRepo';
import { AvatarPicker } from './AvatarPicker';
import { BodyBasics, BodyGoals, bodyValid, type BodyForm } from './BodyFields';

export default function ProfilePage() {
  const profile = useProfile();
  if (!profile) return null;
  return <ProfileForm profile={profile} />;
}

function ProfileForm({ profile }: { profile: Profile }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [name, setName] = useState(profile.name);
  const [body, setBody] = useState<BodyForm>({
    sex: profile.sex,
    birthDate: profile.birthDate,
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    activity: profile.activity,
    goal: profile.goal
  });
  const [kcal, setKcal] = useState<number | null>(profile.kcalGoal);
  const [water, setWater] = useState<number | null>(profile.waterGoalMl);
  const [initial] = useState(() => JSON.stringify([profile.name, body, profile.kcalGoal, profile.waterGoalMl]));
  const [savedAs, setSavedAs] = useState(initial);
  const dirty = JSON.stringify([name, body, kcal, water]) !== savedAs;

  const valid = name.trim() && bodyValid(body) && kcal && water;
  const full = valid ? { ...body, heightCm: body.heightCm!, weightKg: body.weightKg! } : null;

  const save = async () => {
    if (!valid) return;
    await profileRepo.save({ name: name.trim(), ...full!, kcalGoal: kcal!, waterGoalMl: water! });
    setSavedAs(JSON.stringify([name, body, kcal, water]));
    toast.show('Perfil salvo');
  };

  const setPhoto = async (photo: PhotoRef | null) => {
    await profileRepo.save({ photo });
  };

  return (
    <div className="screen stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="title-lg">Perfil</h1>
        <button className="icon-btn" aria-label="Configurações" onClick={() => navigate('/configuracoes')}>
          <Settings size={22} />
        </button>
      </header>

      <AvatarPicker name={name} value={profile.photo} onChange={setPhoto} />

      <section className="card form-stack">
        <FormField label="Nome">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <BodyBasics value={body} onChange={setBody} />
        <BodyGoals value={body} onChange={setBody} />
      </section>

      <section className="card form-stack">
        <div className="row-between">
          <h2 className="title-md">Metas</h2>
          <button
            className="link-btn"
            disabled={!full}
            onClick={() => {
              if (!full) return;
              setKcal(kcalGoal(full));
              setWater(waterGoal(full.weightKg));
              toast.show('Metas recalculadas. Toque em Salvar para manter.');
            }}
          >
            Recalcular
          </button>
        </div>
        {full && (
          <p className="label">
            TMB {fmtNum(bmr(full))} kcal · gasto diário estimado {fmtNum(tdee(full))} kcal
          </p>
        )}
        <div className="grid-2">
          <FormField label="Calorias (kcal)">
            <NumberInput integer value={kcal} onChange={setKcal} />
          </FormField>
          <FormField label="Água (ml)">
            <NumberInput integer value={water} onChange={setWater} />
          </FormField>
        </div>
      </section>

      <button className="btn-primary" disabled={!valid || !dirty} onClick={save}>
        Salvar
      </button>

      <button className="card list-item" onClick={() => navigate('/configuracoes')} style={{ padding: '8px 16px' }}>
        <Settings size={20} color="var(--accent)" />
        <span className="grow body-lg">Configurações</span>
        <ChevronRight size={20} color="var(--text-2)" />
      </button>
    </div>
  );
}
