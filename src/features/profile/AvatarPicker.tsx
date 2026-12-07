import { useState } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import type { PhotoRef } from '../../db/types';
import { cropSquare, pickImage } from '../../services/media';
import { photoSync } from '../../sync';

/** Avatar grande; tocar abre opções Câmera / Galeria / Remover. Recorte quadrado de 512 px. */
export function AvatarPicker({ name, value, onChange }: { name: string; value: PhotoRef | null | undefined; onChange: (v: PhotoRef | null) => void }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();

  const pick = async (source: 'camera' | 'gallery') => {
    setOpen(false);
    try {
      const blob = await cropSquare(await pickImage(source));
      onChange(await photoSync.save(blob, 'profiles', 'me'));
    } catch (e) {
      if (e instanceof Error && e.message !== 'cancelado' && e.message !== 'Nenhuma foto escolhida') toast.show('Não foi possível usar essa foto');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <Avatar name={name} photo={value} size={96} onClick={() => setOpen(true)} />
      <button type="button" className="link-btn" onClick={() => setOpen(true)}>
        {value ? 'Trocar foto' : 'Adicionar foto'}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Foto do perfil">
        <div className="list">
          <button className="list-item" onClick={() => pick('camera')}>
            <Camera size={20} /> Tirar foto
          </button>
          <button className="list-item" onClick={() => pick('gallery')}>
            <ImagePlus size={20} /> Escolher da galeria
          </button>
          {value && (
            <button
              className="list-item text-danger"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              <Trash2 size={20} /> Remover foto
            </button>
          )}
        </div>
      </Sheet>
    </div>
  );
}
