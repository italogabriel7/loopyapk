import type { LucideIcon } from 'lucide-react';
import { Plus } from 'lucide-react';

/** Toda lista vazia tem um botão de criar. */
export function EmptyState({ icon: Icon, text, actionLabel, onAction }: { icon: LucideIcon; text: string; actionLabel: string; onAction: () => void }) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '28px 16px', textAlign: 'center' }}>
      <Icon size={32} color="var(--text-2)" aria-hidden />
      <p className="body" style={{ color: 'var(--text-2)' }}>{text}</p>
      <button className="btn-ghost" onClick={onAction} style={{ color: 'var(--accent)' }}>
        <Plus size={18} /> {actionLabel}
      </button>
    </div>
  );
}
