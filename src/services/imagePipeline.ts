import imageCompression from 'browser-image-compression';
import { extractDominantGarmentColor } from './color';

export interface NormalizedBBox {
  left: number; // 0..1000
  top: number; // 0..1000
  right: number; // 0..1000
  bottom: number; // 0..1000
  label: string;
  category: string;
}

/**
 * Strikt sequentielle Queue (Concurrency = 1) gegen iOS Safari OOM-Crashes
 * beim lokalen WASM-Background-Removal.
 */
class SequentialImageQueue {
  private chain: Promise<unknown> = Promise.resolve();

  enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.chain.then(task, task);
    this.chain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }
}

const bgRemovalQueue = new SequentialImageQueue();

/**
 * Komprimiert ein Foto im Browser auf max. 1024 px WebP.
 */
export async function compressToWebP(file: File | Blob): Promise<File> {
  const inputFile =
    file instanceof File ? file : new File([file], 'garment.webp', { type: file.type || 'image/jpeg' });
  try {
    return await imageCompression(inputFile, {
      maxWidthOrHeight: 1024,
      maxSizeMB: 0.7,
      fileType: 'image/webp',
      useWebWorker: true,
    });
  } catch {
    return inputFile;
  }
}

export function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Schneidet eine normalisierte BBox (0..1000) präzise über <canvas> aus.
 */
export async function cropImageByBBox(
  imageDataUrl: string,
  bbox: Pick<NormalizedBBox, 'left' | 'top' | 'right' | 'bottom'>
): Promise<Blob> {
  const img = await loadImage(imageDataUrl);
  const sx = Math.max(0, Math.round((bbox.left / 1000) * img.naturalWidth));
  const sy = Math.max(0, Math.round((bbox.top / 1000) * img.naturalHeight));
  const sw = Math.max(32, Math.round(((bbox.right - bbox.left) / 1000) * img.naturalWidth));
  const sh = Math.max(32, Math.round(((bbox.bottom - bbox.top) / 1000) * img.naturalHeight));

  const canvas = document.createElement('canvas');
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas crop failed'));
      },
      'image/webp',
      0.9
    );
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Lokale Freistellung im Browser via @imgly/background-removal (isnet_quint8)
 * in strikt sequentieller Queue (Concurrency = 1) mit sofortigem URL.revokeObjectURL().
 */
export async function removeBackgroundSequentially(
  blob: Blob,
  onProgress?: (pct: number) => void
): Promise<{ studioDataUrl: string; colorName: string; colorSwatch: string }> {
  return bgRemovalQueue.enqueue(async () => {
    const objectUrl = URL.createObjectURL(blob);
    try {
      onProgress?.(20);
      let resultBlob: Blob = blob;

      try {
        const { removeBackground } = await import('@imgly/background-removal');
        resultBlob = await removeBackground(objectUrl, {
          model: 'isnet_quint8',
          output: { format: 'image/webp', quality: 0.9 },
          progress: (_key, current, total) => {
            if (total > 0) {
              onProgress?.(Math.min(90, 20 + Math.round((current / total) * 70)));
            }
          },
        });
      } catch {
        // Fallback: falls WASM-Modelle offline nicht geladen werden können, komprimiertes Original behalten
        resultBlob = blob;
      }

      const studioDataUrl = await fileToDataUrl(resultBlob);
      const color = await extractDominantGarmentColor(studioDataUrl);
      onProgress?.(100);

      return {
        studioDataUrl,
        colorName: color.name,
        colorSwatch: color.swatch,
      };
    } finally {
      // Sofortige Speicherfreigabe gegen iOS Safari OOM
      URL.revokeObjectURL(objectUrl);
    }
  });
}
