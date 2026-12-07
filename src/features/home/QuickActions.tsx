import { useNavigate } from 'react-router-dom';
import { CalendarPlus, Droplet, Dumbbell, StickyNote, UtensilsCrossed } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { today } from '../../domain/dates';
import { waterRepo } from '../../repos/waterRepo';

/** Chips roláveis de atalho. */
export function QuickActions({ day }: { day: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const dayParam = day === today() ? '' : `&dia=${day}`;
  return (
    <nav className="scroll-x" aria-label="Atalhos rápidos">
      <button className="pill" onClick={() => navigate(`/comida?novo=1${dayParam}`)}>
        <UtensilsCrossed size={16} color="var(--calories)" /> Refeição
      </button>
      <button
        className="pill"
        onClick={async () => {
          const e = await waterRepo.add(250, day);
          toast.show('+250 ml de água', { undo: () => waterRepo.remove(e.id) });
        }}
      >
        <Droplet size={16} color="var(--water)" /> Água 250ml
      </button>
      <button className="pill" onClick={() => navigate(`/treino?novo=1${dayParam}`)}>
        <Dumbbell size={16} color="var(--burned)" /> Treino
      </button>
      <button className="pill" onClick={() => navigate(`/agenda/novo?data=${day}`)}>
        <CalendarPlus size={16} color="var(--accent)" /> Compromisso
      </button>
      <button className="pill" onClick={() => navigate('/notas/nova')}>
        <StickyNote size={16} color="var(--blk-faculdade)" /> Nota
      </button>
    </nav>
  );
}
