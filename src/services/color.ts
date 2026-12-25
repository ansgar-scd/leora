import { FastAverageColor } from 'fast-average-color';
import type { WardrobeItem } from '../types/wardrobe';

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface LAB {
  L: number;
  a: number;
  b: number;
}

const KNOWN_FASHION_COLORS: { name: string; hex: string }[] = [
  { name: 'Schwarz', hex: '#1A181B' },
  { name: 'Creme', hex: '#F2EAD9' },
  { name: 'Weiß', hex: '#FAF8F5' },
  { name: 'Weinrot', hex: '#5E1122' },
  { name: 'Camel', hex: '#C29B6F' },
  { name: 'Beige', hex: '#D8C5AA' },
  { name: 'Gold', hex: '#D4AF37' },
  { name: 'Silber', hex: '#C4C7CC' },
  { name: 'Oliv', hex: '#5B6244' },
  { name: 'Navy', hex: '#1E2942' },
  { name: 'Grau', hex: '#7A787D' },
  { name: 'Braun', hex: '#63412C' },
  { name: 'Rosé', hex: '#D8A3A9' },
];

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToLab({ r, g, b }: RGB): LAB {
  let sr = r / 255;
  let sg = g / 255;
  let sb = b / 255;

  sr = sr > 0.04045 ? Math.pow((sr + 0.055) / 1.055, 2.4) : sr / 12.92;
  sg = sg > 0.04045 ? Math.pow((sg + 0.055) / 1.055, 2.4) : sg / 12.92;
  sb = sb > 0.04045 ? Math.pow((sb + 0.055) / 1.055, 2.4) : sb / 12.92;

  const x = (sr * 0.4124 + sg * 0.3576 + sb * 0.1805) / 0.95047;
  const y = (sr * 0.2126 + sg * 0.7152 + sb * 0.0722) / 1.0;
  const z = (sr * 0.0193 + sg * 0.1192 + sb * 0.9505) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

/**
 * CIEDE2000 Delta-E Farbabstandsberechnung (0 = identisch, < 12 = eng verwandt).
 */
export function ciede2000(hex1: string, hex2: string): number {
  const lab1 = rgbToLab(hexToRgb(hex1));
  const lab2 = rgbToLab(hexToRgb(hex2));

  const avgL = (lab1.L + lab2.L) / 2;
  const C1 = Math.sqrt(lab1.a * lab1.a + lab1.b * lab1.b);
  const C2 = Math.sqrt(lab2.a * lab2.a + lab2.b * lab2.b);
  const avgC = (C1 + C2) / 2;

  const G = 0.5 * (1 - Math.sqrt(Math.pow(avgC, 7) / (Math.pow(avgC, 7) + Math.pow(25, 7))));
  const a1p = (1 + G) * lab1.a;
  const a2p = (1 + G) * lab2.a;

  const C1p = Math.sqrt(a1p * a1p + lab1.b * lab1.b);
  const C2p = Math.sqrt(a2p * a2p + lab2.b * lab2.b);
  const avgCp = (C1p + C2p) / 2;

  const h1p = Math.atan2(lab1.b, a1p) * (180 / Math.PI) + (lab1.b < 0 ? 360 : 0);
  const h2p = Math.atan2(lab2.b, a2p) * (180 / Math.PI) + (lab2.b < 0 ? 360 : 0);

  let dhp = h2p - h1p;
  if (Math.abs(dhp) > 180) {
    dhp += dhp > 180 ? -360 : 360;
  }

  const dLp = lab2.L - lab1.L;
  const dCp = C2p - C1p;
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * Math.PI) / 360);

  let avgHp = (h1p + h2p) / 2;
  if (Math.abs(h1p - h2p) > 180) {
    avgHp += avgHp < 180 ? 180 : -180;
  }

  const T =
    1 -
    0.17 * Math.cos(((avgHp - 30) * Math.PI) / 180) +
    0.24 * Math.cos((2 * avgHp * Math.PI) / 180) +
    0.32 * Math.cos(((3 * avgHp + 6) * Math.PI) / 180) -
    0.2 * Math.cos(((4 * avgHp - 63) * Math.PI) / 180);

  const SL = 1 + (0.015 * Math.pow(avgL - 50, 2)) / Math.sqrt(20 + Math.pow(avgL - 50, 2));
  const SC = 1 + 0.045 * avgCp;
  const SH = 1 + 0.015 * avgCp * T;

  const dTheta = 30 * Math.exp(-Math.pow((avgHp - 275) / 25, 2));
  const RC = 2 * Math.sqrt(Math.pow(avgCp, 7) / (Math.pow(avgCp, 7) + Math.pow(25, 7)));
  const RT = -RC * Math.sin((2 * dTheta * Math.PI) / 180);

  return Math.sqrt(
    Math.pow(dLp / SL, 2) +
      Math.pow(dCp / SC, 2) +
      Math.pow(dHp / SH, 2) +
      RT * (dCp / SC) * (dHp / SH)
  );
}

export function closestFashionColorName(hex: string): { name: string; swatch: string } {
  let best = KNOWN_FASHION_COLORS[0];
  let minDelta = Infinity;
  for (const candidate of KNOWN_FASHION_COLORS) {
    const d = ciede2000(hex, candidate.hex);
    if (d < minDelta) {
      minDelta = d;
      best = candidate;
    }
  }
  return { name: best.name, swatch: best.hex };
}

export async function extractDominantGarmentColor(
  imageSrc: string
): Promise<{ name: string; swatch: string }> {
  const fac = new FastAverageColor();
  try {
    const color = await fac.getColorAsync(imageSrc, {
      algorithm: 'dominant',
      ignoredColor: [
        [255, 255, 255, 255, 20],
        [250, 246, 238, 255, 20],
        [0, 0, 0, 0, 255],
      ],
    });
    return closestFashionColorName(color.hex);
  } catch {
    return { name: 'Schwarz', swatch: '#1A181B' };
  } finally {
    fac.destroy();
  }
}

/**
 * Bewertet die Farbharmonie einer Outfit-Zusammenstellung ohne technische Hex-Codes.
 */
export function evaluateOutfitHarmony(items: WardrobeItem[]): {
  score: number;
  swatches: { name: string; swatch: string }[];
  explanation: string;
} {
  const seen = new Map<string, string>();
  for (const item of items) {
    if (!seen.has(item.colorName)) {
      seen.set(item.colorName, item.colorSwatch);
    }
  }
  const swatches = Array.from(seen.entries())
    .slice(0, 5)
    .map(([name, swatch]) => ({ name, swatch }));

  const colorNames = swatches.map((s) => s.name);
  const hasBurgundy = colorNames.includes('Weinrot');
  const hasCream = colorNames.includes('Creme');
  const hasCamel = colorNames.includes('Camel');
  const hasGold = colorNames.includes('Gold');
  const hasBlack = colorNames.includes('Schwarz');

  let score = 91;
  let explanation =
    'Eine weiche, ausbalancierte Palette, die deinen warmen Unterton und deine braunen Augen unterstreicht.';

  if (hasBurgundy && (hasCream || hasCamel) && hasGold) {
    score = 98;
    explanation =
      'Tiefes Weinrot gibt Creme und Camel eine ruhige, luxuriöse Tiefe — die Gold-Akzente ziehen alles zusammen.';
  } else if (hasBlack && hasBurgundy) {
    score = 97;
    explanation =
      'Klarer Abend-Kontrast aus Tiefschwarz und Weinrot; warmes Gold nimmt dem Look jede Strenge.';
  } else if (hasBlack && hasCream) {
    score = 95;
    explanation =
      'Zeitloses Hell-Dunkel mit sauberer Linie — wirkt im Büro genauso souverän wie danach in der Stadt.';
  } else if (swatches.length <= 2) {
    score = 94;
    explanation =
      'Monochrome Töne strecken deine 1,70 m Silhouette und lassen selbst schlichte Schnitte sofort edel wirken.';
  }

  return { score, swatches, explanation };
}
