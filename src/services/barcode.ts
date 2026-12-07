import type { Food } from '../db/types';
import { foodRepo } from '../repos/foodRepo';

// ---------------------------------------------------------------------------
// Leitura pela câmera: BarcodeDetector nativo; se não houver, @zxing/browser
// ---------------------------------------------------------------------------

interface DetectorLike {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: {
      new (opts: { formats: string[] }): DetectorLike;
      getSupportedFormats(): Promise<string[]>;
    };
  }
}

const FORMATS = ['ean_13', 'ean_8', 'upc_a'];

export interface ScanSession {
  /** Resolve com o código lido. */
  result: Promise<string>;
  stop: () => void;
  /** null = o aparelho não tem lanterna controlável */
  torch: ((on: boolean) => Promise<void>) | null;
}

/** Abre a câmera traseira no <video> e começa a ler. */
export async function scan(video: HTMLVideoElement): Promise<ScanSession> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', 'true');
  video.muted = true;
  await video.play();

  const track = stream.getVideoTracks()[0];
  const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
  const torch = caps.torch
    ? async (on: boolean) => {
        await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      }
    : null;

  let stopped = false;
  let zxingStop: (() => void) | null = null;
  const stop = () => {
    stopped = true;
    zxingStop?.();
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };

  const result = new Promise<string>((resolve, reject) => {
    const useNative = async () => {
      const BD = window.BarcodeDetector;
      if (!BD) return false;
      const supported = await BD.getSupportedFormats().catch(() => [] as string[]);
      const formats = FORMATS.filter((f) => supported.includes(f));
      if (!formats.length) return false;
      const detector = new BD({ formats });
      const loop = async () => {
        if (stopped) return reject(new Error('cancelado'));
        try {
          const codes = await detector.detect(video);
          if (codes[0]?.rawValue) return resolve(codes[0].rawValue);
        } catch {
          /* frame ainda não pronto */
        }
        setTimeout(loop, 200);
      };
      void loop();
      return true;
    };

    void useNative().then(async (ok) => {
      if (ok) return;
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromVideoElement(video, (res) => {
          if (res) {
            controls.stop();
            resolve(res.getText());
          }
        });
        zxingStop = () => controls.stop();
        if (stopped) controls.stop();
      } catch (e) {
        reject(e);
      }
    });
  });

  return { result, stop, torch };
}

// ---------------------------------------------------------------------------
// Dados nutricionais: banco local primeiro, depois Open Food Facts
// ---------------------------------------------------------------------------

export type FoodDraft = Partial<Pick<Food, 'name' | 'kcalPer100' | 'proteinPer100' | 'carbPer100' | 'fatPer100' | 'portionName' | 'portionGrams' | 'barcode'>>;

export type LookupResult =
  | { source: 'local'; food: Food }
  | { source: 'off'; draft: FoodDraft }
  | { source: 'none'; draft: FoodDraft };

const num = (v: unknown) => (typeof v === 'number' ? Math.round(v * 10) / 10 : typeof v === 'string' && v ? Math.round(Number(v) * 10) / 10 : undefined);

export async function lookup(barcode: string): Promise<LookupResult> {
  const local = await foodRepo.byBarcode(barcode);
  if (local) return { source: 'local', food: local };
  if (!navigator.onLine) return { source: 'none', draft: { barcode } };
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,product_name_pt,brands,nutriments,serving_quantity`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return { source: 'none', draft: { barcode } };
    const data = (await res.json()) as { status?: number; product?: Record<string, unknown> };
    const p = data.product;
    if (data.status !== 1 || !p) return { source: 'none', draft: { barcode } };
    const n = (p.nutriments ?? {}) as Record<string, unknown>;
    const name = [p.product_name_pt || p.product_name, p.brands ? String(p.brands).split(',')[0] : '']
      .filter(Boolean)
      .join(' · ');
    const serving = num(p.serving_quantity);
    return {
      source: 'off',
      draft: {
        barcode,
        name: String(name || ''),
        kcalPer100: num(n['energy-kcal_100g']),
        proteinPer100: num(n.proteins_100g),
        carbPer100: num(n.carbohydrates_100g),
        fatPer100: num(n.fat_100g),
        ...(serving ? { portionName: 'porção', portionGrams: serving } : {})
      }
    };
  } catch {
    return { source: 'none', draft: { barcode } };
  }
}
