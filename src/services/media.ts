// Fotos: escolher (câmera/galeria), comprimir em WebP e recortar avatar.

/** Abre a câmera traseira ou a galeria e devolve o arquivo escolhido. */
export function pickImage(source: 'camera' | 'gallery'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (source === 'camera') input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    document.body.appendChild(input);
    const cleanup = () => input.remove();
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      cleanup();
      if (file) resolve(file);
      else reject(new Error('Nenhuma foto escolhida'));
    });
    input.addEventListener('cancel', () => {
      cleanup();
      reject(new Error('cancelado'));
    });
    input.click();
  });
}

async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch {
      /* cai no <img> */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b && b.type === 'image/webp') return resolve(b);
        // navegador sem WebP no canvas (ex.: Safari antigo): JPEG
        canvas.toBlob((j) => (j ? resolve(j) : reject(new Error('Falha ao comprimir'))), 'image/jpeg', quality);
      },
      'image/webp',
      quality
    );
  });
}

/** Redimensiona para caber em maxSide e salva em WebP. */
export async function compress(blob: Blob, maxSide = 1280, quality = 0.8): Promise<Blob> {
  const img = await loadBitmap(blob);
  const w = img.width;
  const h = img.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  if ('close' in img) img.close();
  return canvasToBlob(canvas, quality);
}

/** Recorte quadrado central (avatar). */
export async function cropSquare(blob: Blob, size = 512, quality = 0.85): Promise<Blob> {
  const img = await loadBitmap(blob);
  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = (img.height - side) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(size, side);
  canvas.getContext('2d')!.drawImage(img, sx, sy, side, side, 0, 0, canvas.width, canvas.height);
  if ('close' in img) img.close();
  return canvasToBlob(canvas, quality);
}

/** Pede ao navegador para não apagar os dados locais. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
