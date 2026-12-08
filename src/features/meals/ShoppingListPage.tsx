import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Check, Plus, ShoppingCart, X } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { useToast } from '../../components/Toast';
import { fmtNum } from '../../domain/dates';
import { useUndoDelete } from '../../hooks/useUndoDelete';
import { shoppingRepo } from '../../repos/shoppingRepo';

/** "2 kg tomate" → { qty: 2, unit: 'kg', name: 'tomate' } */
function parseItem(text: string) {
  const m = text.trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|un|unid|cx|pct|dz)?\s+(.+)$/i);
  if (!m) return { name: text.trim(), qty: null, unit: null };
  return { qty: Number(m[1].replace(',', '.')), unit: m[2]?.toLowerCase() ?? null, name: m[3].trim() };
}

export default function ShoppingListPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const undoDelete = useUndoDelete();
  const items = useLiveQuery(() => shoppingRepo.list(), []);
  const [text, setText] = useState('');

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    await shoppingRepo.create({ ...parseItem(text), checked: false, fromRecipeId: null });
    setText('');
  };

  const clearChecked = async () => {
    const ids = await shoppingRepo.clearChecked();
    toast.show(`${ids.length} item(ns) removido(s)`, { undo: async () => { for (const id of ids) await shoppingRepo.restore(id); } });
  };

  const checkedCount = items?.filter((i) => i.checked).length ?? 0;

  return (
    <div className="screen stack">
      <header className="page-header">
        <button className="icon-btn" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} />
        </button>
        <h1 className="display">Lista de compras</h1>
        {checkedCount > 0 && (
          <button className="link-btn" onClick={clearChecked}>
            Limpar marcados
          </button>
        )}
      </header>

      <form className="row" onSubmit={add}>
        <input className="input" placeholder="Ex.: 2 kg tomate" aria-label="Novo item" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn-ghost" aria-label="Adicionar item" disabled={!text.trim()} style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)', height: 48 }}>
          <Plus size={20} />
        </button>
      </form>

      {items?.length === 0 ? (
        <EmptyState icon={ShoppingCart} text="Lista vazia. Adicione itens acima ou gere a partir das marmitas." actionLabel="Gerar das marmitas" onAction={() => navigate('/marmitas')} />
      ) : (
        <div className="card list" style={{ padding: '4px 16px' }}>
          {items?.map((it) => (
            <div key={it.id} className="list-item">
              <button
                aria-label={it.checked ? `Desmarcar ${it.name}` : `Marcar ${it.name}`}
                aria-pressed={it.checked}
                onClick={() => shoppingRepo.update(it.id, { checked: !it.checked })}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  flex: 'none',
                  display: 'grid',
                  placeItems: 'center',
                  border: it.checked ? 'none' : '2px solid var(--text-2)',
                  background: it.checked ? 'var(--accent-fill)' : 'transparent',
                  color: 'var(--on-accent)'
                }}
              >
                {it.checked && <Check size={18} />}
              </button>
              <span className="grow body-lg" style={{ textDecoration: it.checked ? 'line-through' : undefined, color: it.checked ? 'var(--text-2)' : undefined }}>
                {it.name}
              </span>
              {it.qty != null && (
                <span className="label num">
                  {fmtNum(it.qty, 1)} {it.unit ?? ''}
                </span>
              )}
              <button className="icon-btn" aria-label={`Excluir ${it.name}`} onClick={() => undoDelete(shoppingRepo, it.id, 'Item removido')}>
                <X size={18} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
