import { useNavigate } from 'react-router-dom';
import type { PhotoRef } from '../db/types';
import { usePhotoURL } from './usePhotoURL';

/** Foto do perfil ou a inicial do nome. Tocar abre o Perfil (se onClick não for passado). */
export function Avatar({ name, photo, size = 44, onClick }: { name?: string; photo?: PhotoRef | null; size?: number; onClick?: () => void }) {
  const navigate = useNavigate();
  const url = usePhotoURL(photo?.path);
  const initial = (name?.trim()[0] ?? '?').toUpperCase();
  return (
    <button
      type="button"
      aria-label="Abrir perfil"
      onClick={onClick ?? (() => navigate('/perfil'))}
      style={{
        width: size,
        height: size,
        flex: 'none',
        borderRadius: '50%',
        overflow: 'hidden',
        display: 'grid',
        placeItems: 'center',
        background: url ? 'var(--surface-2)' : 'var(--accent-fill)',
        color: 'var(--on-accent)',
        fontSize: size * 0.42,
        fontWeight: 700
      }}
    >
      {url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initial}
    </button>
  );
}
