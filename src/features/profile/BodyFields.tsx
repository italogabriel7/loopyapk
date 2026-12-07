import { Chips, DateInput, FormField, NumberInput, SelectInput } from '../../components/FormField';
import type { Activity, Goal, Sex } from '../../db/types';
import { ACTIVITY_LABEL, GOAL_LABEL } from '../../domain/calories';

export interface BodyForm {
  sex: Sex;
  birthDate: string;
  heightCm: number | null;
  weightKg: number | null;
  activity: Activity;
  goal: Goal;
}

export const bodyValid = (b: BodyForm) =>
  !!b.birthDate && !!b.heightCm && b.heightCm > 100 && b.heightCm < 250 && !!b.weightKg && b.weightKg > 25 && b.weightKg < 400;

export function BodyBasics({ value, onChange }: { value: BodyForm; onChange: (v: BodyForm) => void }) {
  return (
    <div className="form-stack">
      <FormField label="Sexo (para o cálculo de calorias)">
        <Chips
          options={[
            { value: 'M' as Sex, label: 'Masculino' },
            { value: 'F' as Sex, label: 'Feminino' }
          ]}
          value={value.sex}
          onChange={(v) => onChange({ ...value, sex: v as Sex })}
        />
      </FormField>
      <FormField label="Data de nascimento">
        <DateInput value={value.birthDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => onChange({ ...value, birthDate: e.target.value })} />
      </FormField>
      <div className="grid-2">
        <FormField label="Altura (cm)">
          <NumberInput value={value.heightCm} integer onChange={(v) => onChange({ ...value, heightCm: v })} placeholder="175" />
        </FormField>
        <FormField label="Peso (kg)">
          <NumberInput value={value.weightKg} onChange={(v) => onChange({ ...value, weightKg: v })} placeholder="70,5" />
        </FormField>
      </div>
    </div>
  );
}

export function BodyGoals({ value, onChange }: { value: BodyForm; onChange: (v: BodyForm) => void }) {
  return (
    <div className="form-stack">
      <FormField label="Nível de atividade">
        <SelectInput
          value={value.activity}
          onChange={(v) => onChange({ ...value, activity: v })}
          options={(Object.keys(ACTIVITY_LABEL) as Activity[]).map((k) => ({ value: k, label: ACTIVITY_LABEL[k] }))}
        />
      </FormField>
      <FormField label="Objetivo">
        <Chips
          options={(Object.keys(GOAL_LABEL) as Goal[]).map((k) => ({ value: k, label: GOAL_LABEL[k] }))}
          value={value.goal}
          onChange={(v) => onChange({ ...value, goal: v as Goal })}
        />
      </FormField>
    </div>
  );
}
