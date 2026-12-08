import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { db } from '../db/schema';
import { fmtNum } from '../domain/dates';
import { plannedTemplate } from '../domain/weeklyPlan';
import { useProfile } from '../hooks/useProfile';
import { parseQuickAction, stripQuickParams } from '../lib/quickActions';
import { waterRepo } from '../repos/waterRepo';
import { useUndoToast } from './ui/UndoToast';

/**
 * Executa atalhos da URL (?add=agua500, ?start=treino, ?open=foto) uma vez por navegação
 * e limpa a URL (replace), mesmo com o StrictMode rodando o efeito 2x.
 */
export function QuickActions() {
  const location = useLocation();
  const navigate = useNavigate();
  const profile = useProfile();
  const undoToast = useUndoToast();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!profile || handled.current === location.key) return;
    const action = parseQuickAction(location.search);
    if (!action) return;
    handled.current = location.key;
    const clean = stripQuickParams(new URL(location.pathname + location.search + location.hash, window.location.origin));

    if (action.kind === 'water') {
      navigate(clean, { replace: true });
      void waterRepo.add(action.ml).then((e) => undoToast.show(`+${fmtNum(action.ml)} ml de água`, () => waterRepo.remove(e.id)));
    } else if (action.kind === 'openPhoto') {
      navigate('/comida/foto', { replace: true });
    } else {
      void db.templates.toArray().then((all) => {
        const t = plannedTemplate(profile, new Date().getDay(), all.filter((x) => !x.deletedAt));
        navigate(t ? `/treino/sessao/${t.id}` : '/treino', { replace: true });
      });
    }
  }, [location, navigate, profile, undoToast]);

  return null;
}
