import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Loader2, Share2, X } from 'lucide-react';
import { Mascot } from '../../components/mascot/Mascot';
import { useToast } from '../../components/Toast';
import { db } from '../../db/schema';
import { fmtMonth, fmtNum, shiftDay, today } from '../../domain/dates';
import { currentStreak, mascotStage } from '../../domain/streak';
import { monthStats } from '../../domain/wrapped';
import { useProfile } from '../../hooks/useProfile';
import { goalDays } from '../../repos/streakRepo';
import { alive } from '../../repos/base';
import styles from './WrappedPage.module.css';

const monthOf = (d: string) => d.slice(0, 7);
const shiftMonth = (m: string, n: number) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** /retrospectiva?mes=yyyy-MM — cards em tela cheia com o resumo do mês e compartilhar como imagem. */
export default function WrappedPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const profile = useProfile();
  const [params, setParams] = useSearchParams();
  const month = /^\d{4}-\d{2}$/.test(params.get('mes') ?? '') ? params.get('mes')! : monthOf(today());
  const [i, setI] = useState(0);
  const [sharing, setSharing] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const data = useLiveQuery(async () => {
    const [meals, water, workouts] = await Promise.all([db.meals.toArray(), db.water.toArray(), db.workouts.toArray()]);
    const stats = monthStats(month, meals.filter(alive), water.filter(alive), workouts.filter(alive));
    const days = await goalDays(shiftDay(today(), -400), today(), profile?.waterGoalMl ?? 0);
    return { stats, streak: currentStreak(days, today()) };
  }, [month, profile?.waterGoalMl]);

  if (!data || !profile) return null;
  const { stats, streak } = data;
  const animate = profile.animationsEnabled !== false;
  const label = fmtMonth(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1));

  const cards: { title: string; big: string; sub: string; mascot?: boolean }[] = [
    { title: label, big: 'Seu mês no Loopy', sub: 'Toque nas setas para ver os destaques.', mascot: true },
    { title: 'Treinos feitos', big: fmtNum(stats.workouts), sub: stats.workoutMinutes ? `${fmtNum(stats.workoutMinutes)} minutos se mexendo` : 'Bora começar o próximo mês forte.' },
    { title: 'Água', big: `${fmtNum(stats.waterLiters, 1)} L`, sub: 'bebidos no mês' },
    { title: 'Refeição mais repetida', big: stats.topMeal?.name ?? 'Nada registrado', sub: stats.topMeal ? `${fmtNum(stats.topMeal.times)} vezes` : '' },
    {
      title: stats.topLift?.isPR ? 'Maior recorde' : 'Maior carga',
      big: stats.topLift ? `${fmtNum(stats.topLift.weightKg, 1)} kg` : 'Sem cargas',
      sub: stats.topLift?.exercise ?? 'Registre peso e repetições na sessão de treino.'
    },
    { title: 'Loopy agora', big: streak ? `${fmtNum(streak)} ${streak === 1 ? 'dia seguido' : 'dias seguidos'}` : 'Nova sequência começa hoje', sub: ['Estágio inicial', 'Antena maior', 'Antena brilhante', 'Coroa de folhas'][mascotStage(streak)], mascot: true }
  ];
  const card = cards[Math.min(i, cards.length - 1)];

  const share = async () => {
    if (!cardRef.current) return;
    setSharing(true);
    try {
      const { toBlob } = await import('html-to-image');
      const blob = await toBlob(cardRef.current, { pixelRatio: 2, backgroundColor: '#0B0B0C' });
      if (!blob) throw new Error('imagem');
      const file = new File([blob], `loopy-${month}-${i + 1}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Meu ${label} no Loopy` });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        toast.show('Imagem salva');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast.show('Não consegui gerar a imagem.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <main className={styles.page}>
      <div className={styles.top}>
        <div className={styles.dots} aria-hidden>
          {cards.map((_, k) => <span key={k} className={k <= i ? styles.on : ''} />)}
        </div>
        <button className="icon-btn" aria-label="Fechar" onClick={() => navigate(-1)}>
          <X size={24} aria-hidden />
        </button>
      </div>

      <div ref={cardRef} className={styles.card} aria-live="polite">
        <span className={styles.kicker}>{card.title}</span>
        {card.mascot && <Mascot state="celebrate" stage={mascotStage(streak)} size={120} animate={animate} label="" />}
        <span className={styles.big}>{card.big}</span>
        {card.sub && <span className={styles.sub}>{card.sub}</span>}
        <span className={styles.brand}>Loopy · {label}</span>
      </div>

      <div className={styles.nav}>
        <button className="icon-btn" aria-label="Card anterior" disabled={i === 0} onClick={() => setI(i - 1)}>
          <ChevronLeft size={28} aria-hidden />
        </button>
        <button className="btn-primary" style={{ flex: 1 }} disabled={sharing} onClick={() => void share()}>
          {sharing ? <Loader2 size={18} className="spin" aria-hidden /> : <Share2 size={18} aria-hidden />} Compartilhar
        </button>
        <button className="icon-btn" aria-label="Próximo card" disabled={i === cards.length - 1} onClick={() => setI(i + 1)}>
          <ChevronRight size={28} aria-hidden />
        </button>
      </div>
      <div className="row" style={{ justifyContent: 'center' }}>
        <button className="link-btn" onClick={() => { setI(0); setParams({ mes: shiftMonth(month, -1) }, { replace: true }); }}>Mês anterior</button>
        {month < monthOf(today()) && (
          <button className="link-btn" onClick={() => { setI(0); setParams({ mes: shiftMonth(month, 1) }, { replace: true }); }}>Mês seguinte</button>
        )}
      </div>
    </main>
  );
}
