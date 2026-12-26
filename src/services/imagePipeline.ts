import imageCompression from 'browser-image-compression';

/**
 * Komprimiert ein Foto im Browser auf max. 1024 px WebP für schnellen KI-Vision-Upload.
 */
export async function compressToWebP(file: File | Blob): Promise<File> {
  const inputFile =
    file instanceof File
      ? file
      : new File([file], 'garment.webp', { type: file.type || 'image/jpeg' });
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
 * Entfernt den Studio-Hintergrund eines KI-generierten Flatlays sauber und präzise:
 * 1. Bestimmt die exakte Hintergrundfarbe aus den 4 Bildecken.
 * 2. Flood-Fill (BFS) von allen 4 Rändern entfernt ausschließlich den äußeren Hintergrund
 *    — weiße oder cremefarbene Kleidungsstücke bleiben im Inneren 100 % deckend!
 * 3. Weiche Alpha-Kantenglättung gegen weiße Ränder.
 * 4. Automatisches Trimmen auf die exakte Kontur + 6 % Studio-Rand für perfektes Flatlay-Framing.
 */
export async function stripFlatlayBackground(imageDataUrl: string): Promise<string> {
  const img = await loadImage(imageDataUrl);
  const w = img.naturalWidth || 512;
  const h = img.naturalHeight || 512;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return imageDataUrl;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Durchschnittliche Hintergrundfarbe aus den 4 Ecken berechnen
  const corners = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const idx of corners) {
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const colorDist = (pIdx: number): number => {
    const i = pIdx * 4;
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const BG_HARD_THRESH = 34;
  const BG_SOFT_THRESH = 62;

  const tryEnqueue = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    visited[p] = 1;
    if (colorDist(p) <= BG_HARD_THRESH) {
      isBg[p] = 1;
      queue[tail++] = p;
    }
  };

  // Alle 4 Bildränder als Saatpunkte für Flood-Fill
  for (let x = 0; x < w; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }

  // 4-Nachbarschaft BFS
  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x < w - 1) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y < h - 1) tryEnqueue(x, y + 1);
  }

  // Hintergrund transparent setzen + sanfte Kanten-Federung für angrenzende Pixel
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      if (isBg[p]) {
        data[i + 3] = 0;
        continue;
      }

      // Prüfe ob Pixel direkt an Hintergrund grenzt -> weiche Kante
      const touchesBg =
        (x > 0 && isBg[p - 1]) ||
        (x < w - 1 && isBg[p + 1]) ||
        (y > 0 && isBg[p - w]) ||
        (y < h - 1 && isBg[p + w]);

      if (touchesBg) {
        const d = colorDist(p);
        if (d < BG_SOFT_THRESH) {
          const ratio = Math.max(0, (d - BG_HARD_THRESH) / (BG_SOFT_THRESH - BG_HARD_THRESH));
          data[i + 3] = Math.round(data[i + 3] * ratio);
        }
      }

      if (data[i + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Automatisches Studio-Framing (zentriert auf quadratischer transparenter Fläche)
  if (maxX <= minX || maxY <= minY) {
    return canvas.toDataURL('image/png');
  }

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const pad = Math.round(Math.max(bw, bh) * 0.08);
  const outSize = Math.min(768, Math.max(bw, bh) + pad * 2);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outSize;
  outCanvas.height = outSize;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return canvas.toDataURL('image/png');

  const scale = (outSize - pad * 2) / Math.max(bw, bh);
  const drawW = bw * scale;
  const drawH = bh * scale;
  const dx = (outSize - drawW) / 2;
  const dy = (outSize - drawH) / 2;

  outCtx.drawImage(canvas, minX, minY, bw, bh, dx, dy, drawW, drawH);
  return outCanvas.toDataURL('image/png');
}

/**
 * Entfernt reine Screenshot-/Kamera-Ränder (fast einfarbig schwarze oder weiße Balken,
 * Statusleisten, Schließen-Buttons) rund um das eigentliche Foto, damit weder die
 * Foto-Analyse noch das Flatlay-Modell von diesen Balken irregeführt werden
 * (z. B. Farbe "Schwarz" wegen schwarzer Ränder). Der Bildinhalt selbst bleibt unverändert.
 */
export async function trimDeadBorders(dataUrl: string): Promise<string> {
  try {
    const img = await loadImage(dataUrl);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return dataUrl;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);

    const isDead = (x: number, y: number): boolean => {
      const i = (y * w + x) * 4;
      const l = (data[i] + data[i + 1] + data[i + 2]) / 3;
      return l < 30 || l > 245;
    };
    const rowDead = (y: number, x0: number, x1: number): boolean => {
      let dead = 0;
      let n = 0;
      for (let x = x0; x < x1; x += 2) {
        n++;
        if (isDead(x, y)) dead++;
      }
      return n > 0 && dead / n > 0.9;
    };
    const colDead = (x: number, y0: number, y1: number): boolean => {
      let dead = 0;
      let n = 0;
      for (let y = y0; y < y1; y += 2) {
        n++;
        if (isDead(x, y)) dead++;
      }
      return n > 0 && dead / n > 0.9;
    };

    let top = 0;
    let bottom = h;
    let left = 0;
    let right = w;
    while (top < bottom - 1 && rowDead(top, left, right)) top++;
    while (bottom - 1 > top && rowDead(bottom - 1, left, right)) bottom--;
    while (left < right - 1 && colDead(left, top, bottom)) left++;
    while (right - 1 > left && colDead(right - 1, top, bottom)) right--;

    const cw = right - left;
    const ch = bottom - top;
    // nur zuschneiden, wenn sinnvoll viel übrig bleibt und tatsächlich Rand entfernt wurde
    if (cw < w * 0.3 || ch < h * 0.2 || (cw >= w - 4 && ch >= h - 4)) return dataUrl;

    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    out.getContext('2d')!.drawImage(canvas, left, top, cw, ch, 0, 0, cw, ch);
    return out.toDataURL('image/jpeg', 0.92);
  } catch {
    return dataUrl;
  }
}

/**
 * Bereitet Personen- oder Kleidungs-Flatlay-Bilder für das Bild+Text-zu-Bild Try-On-Modell
 * (`@cf/black-forest-labs/flux-2-klein-9b`) vor:
 * - Rastert auch SVG-Fallback-Grafiken oder transparente PNGs sauber auf reinem weißem Studio-Grund
 * - Skaliert strikt unter 512x512 px (max. 504 px Kantenlänge), wie von FLUX.2 Multi-Reference gefordert.
 */
export async function prepareImageForVton(imageSrc: string, maxDim = 504): Promise<string> {
  try {
    const img = await loadImage(imageSrc);
    const natW = img.naturalWidth || 504;
    const natH = img.naturalHeight || 504;
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const w = Math.max(64, Math.round(natW * scale));
    const h = Math.max(64, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return imageSrc;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return imageSrc;
  }
}
