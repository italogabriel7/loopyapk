import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Droplets, Loader2, MapPin, Smile, Trash2, Upload } from 'lucide-react';
import { Chips, FormField, Switch, TextInput, TimeInput } from '../../components/FormField';
import { useToast } from '../../components/Toast';
import { db } from '../../db/schema';
import type { Profile, ProfileSettings } from '../../db/types';
import { fmtNum } from '../../domain/dates';
import { aiMessage } from '../../lib/ai';
import { isIOS, isStandalone } from '../../lib/install';
import { isSupabaseConfigured } from '../../lib/supabase';
import { profileRepo } from '../../repos/profileRepo';
import { importIcsFile, syncIcsUrl } from '../../services/icsSync';
import { scheduleWaterReminders, scheduleWorkoutReminder } from '../../services/notifications';
import { askLocation, resetWaterBonus } from '../../services/weather';

/** Lê o perfil atual do banco antes de salvar settings (duas mudanças seguidas não se sobrescrevem). */
async function saveSettings(patch: Partial<ProfileSettings>) {
  const cur = await profileRepo.get();
  if (!cur) return;
  return profileRepo.save({ settings: { ...cur.settings, ...patch } });
}

/** Aviso do iPhone: push só com o app na tela de início. */
export function IOSInstallHint() {
  if (isStandalone() || !isIOS()) return null;
  return (
    <p className="body" style={{ padding: 12, borderRadius: 12, background: 'var(--surface-2)' }}>
      No iPhone, os lembretes só chegam com o Loopy na tela de início. <Link to="/instalar" style={{ color: 'var(--accent)', fontWeight: 600 }}>Veja como instalar</Link>
    </p>
  );
}

export function MascotSettings({ profile }: { profile: Profile }) {
  return (
    <section className="card stack">
      <h2 className="title-md row"><Smile size={20} color="var(--accent)" aria-hidden /> Mascote</h2>
      <Switch label="Mostrar o Loopy" checked={profile.mascotEnabled !== false} onChange={(v) => void profileRepo.save({ mascotEnabled: v })} />
      <Switch label="Animações" checked={profile.animationsEnabled !== false} onChange={(v) => void profileRepo.save({ animationsEnabled: v })} />
      <p className="label">Com “reduzir movimento” ligado no sistema, o mascote já fica parado.</p>
    </section>
  );
}

export function ReminderSettings({ profile }: { profile: Profile }) {
  const water = profile.settings.waterReminderHours ?? 0;
  const workout = profile.settings.workoutReminderTime ?? '';
  return (
    <section className="card stack">
      <h2 className="title-md">Lembretes</h2>
      <FormField label="Água (08:00 às 22:00)">
        <Chips
          options={[{ value: 0, label: 'Desligado' }, { value: 1, label: 'A cada 1 h' }, { value: 2, label: '2 h' }, { value: 3, label: '3 h' }]}
          value={water}
          onChange={async (v) => {
            const p = await saveSettings({ waterReminderHours: (v as number) || null });
            if (p) await scheduleWaterReminders(p);
          }}
        />
      </FormField>
      <FormField label="Treino do dia (nos dias com ficha na rotina)" hint={workout ? undefined : 'Escolha um horário para ligar.'}>
        <div className="row">
          <TimeInput
            value={workout}
            onChange={async (e) => {
              const p = await saveSettings({ workoutReminderTime: e.target.value || null });
              if (p) await scheduleWorkoutReminder(p, (await db.templates.toArray()).filter((t) => !t.deletedAt));
            }}
            style={{ flex: 1 }}
            aria-label="Horário do lembrete de treino"
          />
          {workout && (
            <button
              className="icon-btn"
              aria-label="Desligar lembrete de treino"
              onClick={async () => {
                const p = await saveSettings({ workoutReminderTime: null });
                if (p) await scheduleWorkoutReminder(p, []);
              }}
            >
              <Trash2 size={18} aria-hidden />
            </button>
          )}
        </div>
      </FormField>
      <p className="label">Compromissos usam o lembrete de cada um. O resumo de domingo chega às 19:00.</p>
    </section>
  );
}

export function WeatherSettings({ profile }: { profile: Profile }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const on = profile.lat != null && profile.lon != null;
  return (
    <section className="card stack">
      <h2 className="title-md row"><Droplets size={20} color="var(--water)" aria-hidden /> Água pelo clima</h2>
      <p className="body muted">
        Em dia quente a meta sobe: máxima ≥ 32 °C, +{fmtNum(500)} ml; ≥ 35 °C, +{fmtNum(750)} ml. Usa sua localização aproximada (~1 km), guardada no seu perfil.
      </p>
      {!isSupabaseConfigured ? (
        <p className="label">Precisa da conta sincronizada (Supabase).</p>
      ) : on ? (
        <button
          className="btn-ghost"
          onClick={async () => {
            await profileRepo.save({ lat: null, lon: null });
            await resetWaterBonus();
            toast.show('Localização apagada. A meta volta a ser fixa.');
          }}
        >
          <Trash2 size={18} aria-hidden /> Parar de usar a localização
        </button>
      ) : (
        <button
          className="btn-ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const loc = await askLocation();
              await profileRepo.save(loc);
              await resetWaterBonus();
              toast.show('Pronto: a meta de água acompanha o clima.');
            } catch (e) {
              toast.show(e instanceof Error ? e.message : 'Não consegui a localização.');
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <Loader2 size={18} className="spin" aria-hidden /> : <MapPin size={18} aria-hidden />} Usar minha localização
        </button>
      )}
    </section>
  );
}

export function CalendarSettings({ profile }: { profile: Profile }) {
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const urls = profile.settings.icsUrls ?? [];
  const result = (r: { created: number; updated: number; removed?: number }) =>
    `${fmtNum(r.created)} novo(s), ${fmtNum(r.updated)} atualizado(s)${r.removed ? `, ${fmtNum(r.removed)} removido(s)` : ''}`;

  const addUrl = async () => {
    const u = url.trim();
    if (!/^(https|webcals?):\/\//i.test(u)) return toast.show('Use um link https:// ou webcal://');
    setBusy('url');
    try {
      const r = await syncIcsUrl(u);
      await saveSettings({ icsUrls: [...urls.filter((x) => x !== u), u] });
      setUrl('');
      toast.show(`Agenda assinada: ${result(r)}`);
    } catch (e) {
      toast.show(aiMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card stack">
      <h2 className="title-md row"><CalendarPlus size={20} color="var(--accent)" aria-hidden /> Importar agenda (.ics)</h2>
      <button className="btn-ghost" disabled={busy === 'file'} onClick={() => file.current?.click()}>
        {busy === 'file' ? <Loader2 size={18} className="spin" aria-hidden /> : <Upload size={18} aria-hidden />} Importar arquivo .ics
      </button>
      <input
        ref={file}
        type="file"
        accept=".ics,text/calendar"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy('file');
          try {
            toast.show(`Importado: ${result(await importIcsFile(f))}`);
          } catch {
            toast.show('Não consegui ler esse arquivo .ics.');
          } finally {
            setBusy(null);
          }
        }}
      />
      {isSupabaseConfigured && (
        <>
          <FormField label="Assinar por link (atualiza a cada 6 h)" hint="Ex.: o “endereço secreto no formato iCal” do Google Agenda.">
            <div className="row">
              <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… ou webcal://…" inputMode="url" style={{ flex: 1 }} />
              <button className="btn-ghost" disabled={!url.trim() || busy === 'url'} onClick={() => void addUrl()}>
                {busy === 'url' ? <Loader2 size={18} className="spin" aria-hidden /> : 'Assinar'}
              </button>
            </div>
          </FormField>
          {urls.map((u) => (
            <div key={u} className="row">
              <span className="label ellipsis grow">{u.replace(/^(https|webcals?):\/\//i, '')}</span>
              <button
                className="icon-btn"
                aria-label="Cancelar assinatura"
                onClick={async () => {
                  await saveSettings({ icsUrls: urls.filter((x) => x !== u) });
                  toast.show('Assinatura removida. Os eventos já importados continuam na agenda.');
                }}
              >
                <Trash2 size={18} aria-hidden />
              </button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
