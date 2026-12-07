import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { parseDay, toDay, today } from '../domain/dates';

/** Dia selecionado guardado na URL (?dia=yyyy-MM-dd), para o voltar e o recarregar manterem o dia. */
export function useDay(): [string, Date, (d: Date) => void] {
  const [params, setParams] = useSearchParams();
  const day = params.get('dia') ?? today();
  const setDay = useCallback(
    (d: Date) =>
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          if (toDay(d) === today()) n.delete('dia');
          else n.set('dia', toDay(d));
          return n;
        },
        { replace: true }
      ),
    [setParams]
  );
  return [day, parseDay(day), setDay];
}
