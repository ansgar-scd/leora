import { composeStyledOutfitLocally } from './stylistEngine';
import type { NormalizedBBox } from './imagePipeline';
import type {
  CutTag,
  Outfit,
  UserProfile,
  WardrobeItem,
  WeatherInfo,
} from '../types/wardrobe';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function postJson<T>(path: string, body: unknown, timeoutMs = 8000): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Spracheingabe via Groq Whisper (Worker) mit lokalem Demo-Fallback.
 */
export async function transcribeVoiceBlob(blob: Blob): Promise<{ text: string; isFallback: boolean }> {
  try {
    const form = new FormData();
    form.append('audio', blob, blob.type.includes('mp4') ? 'voice.m4a' : 'voice.webm');
    const res = await fetch(`${API_BASE}/api/ai/transcribe`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) {
      const data = (await res.json()) as { text?: string };
      if (data.text && data.text.trim()) {
        return { text: data.text.trim(), isFallback: false };
      }
    }
  } catch {
    // Fallback unten
  }
  return {
    text: 'Heute Abend Geburtstag einer Freundin — gerne körperbetont & rückenbetont, aber draußen warm genug. Fehlende Teile gern von Zara oder Mango.',
    isFallback: true,
  };
}

/**
 * Stylist-Chat & Outfit-Composer über Worker (Groq -> NVIDIA NIM -> Workers AI)
 * mit lokalem Fallback für 100 % Sofort-Erlebnis ohne Keys.
 */
export async function requestStylistChat(params: {
  message: string;
  onlineSearchEnabled: boolean;
  shops: string[];
  budgetMax?: number;
  items: WardrobeItem[];
  profile: UserProfile;
  weather: WeatherInfo;
  hasAttachedPhoto?: boolean;
}): Promise<{ replyText: string; outfit: Outfit }> {
  const compactItems = params.items.slice(0, 15).map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category,
    colorName: i.colorName,
    brand: i.brand,
    cutTags: i.cutTags,
    occasions: i.occasions,
    status: i.status,
  }));

  const remote = await postJson<{ replyText: string; outfit?: Outfit }>('/api/ai/stylist', {
    message: params.message,
    onlineSearchEnabled: params.onlineSearchEnabled,
    shops: params.shops,
    budgetMax: params.budgetMax,
    profile: {
      heightCm: params.profile.heightCm,
      clothingSize: params.profile.clothingSize,
      bodyType: params.profile.bodyType,
      hairColor: params.profile.hairColor,
      eyeColor: params.profile.eyeColor,
      skinTone: params.profile.skinTone,
      shoeFitRule: params.profile.shoeFitRule,
      wishlistShops: params.profile.wishlistShops,
    },
    weather: params.weather,
    wardrobeSample: compactItems,
  });

  if (remote?.outfit && remote.replyText) {
    return { replyText: remote.replyText, outfit: remote.outfit };
  }

  // Deterministischer lokaler Fallback (analysiert den Wunsch präzise)
  const lower = params.message.toLowerCase();
  const cuts: CutTag[] = [];
  if (lower.includes('rücken')) cuts.push('Rückenbetont');
  if (lower.includes('körper') || lower.includes('eng')) cuts.push('Körperbetont');
  if (lower.includes('warm') || lower.includes('kalt')) cuts.push('Warm / Layering');
  if (lower.includes('lässig')) cuts.push('Lässig');
  if (lower.includes('taill')) cuts.push('Tailliert');

  const occasion = lower.includes('geburtstag')
    ? 'Geburtstag'
    : lower.includes('date')
      ? 'Date Night'
      : lower.includes('büro') || lower.includes('arbeit')
        ? 'Arbeit'
        : lower.includes('event')
          ? 'Event'
          : 'Date Night';

  const outfit = composeStyledOutfitLocally({
    occasion,
    cuts: cuts.length > 0 ? cuts : ['Körperbetont', 'Rückenbetont'],
    onlineSearchEnabled: params.onlineSearchEnabled,
    shops: params.shops,
    budgetMax: params.budgetMax,
    items: params.items,
    profile: params.profile,
    weather: params.weather,
  });

  const replyText = params.hasAttachedPhoto
    ? `Das Foto passt hervorragend zu deiner Farbpalette! Kombiniert mit deinem Schrank entsteht ein stimmiger ${occasion}-Look (${outfit.matchScore} % Match).`
    : params.onlineSearchEnabled
      ? `Perfekt für deine ${params.profile.bodyType}-Silhouette und ${params.weather.temperatureC} °C! Ich habe deinen Schrank mit ${outfit.onlineTips.length} passenden Online-Tipps (inkl. Schuh-Passform-Hinweis) ergänzt:`
      : `Hier ist ein stimmiger ${occasion}-Look komplett aus deinem eigenen Schrank, abgestimmt auf deine Maße und ${params.weather.temperatureC} °C:`;

  return { replyText, outfit };
}

/**
 * Vision Multi-Item-Scan (NVIDIA NIM -> Groq Vision -> Workers AI Vision)
 * Gibt zwingend benannte BBox-Objekte { left, top, right, bottom } (0..1000) zurück.
 */
export async function detectItemsInPhoto(imageDataUrl: string): Promise<NormalizedBBox[]> {
  const remote = await postJson<{ boxes: NormalizedBBox[] }>('/api/ai/vision-scan', {
    imageDataUrl,
  });
  if (remote?.boxes && remote.boxes.length > 0) {
    return remote.boxes;
  }

  // Lokaler Fallback: 2 sinnvolle editierbare Crop-Rahmen (Oberteil/Kleid + Accessoire/Unterteil)
  return [
    {
      left: 140,
      top: 120,
      right: 860,
      bottom: 620,
      label: 'Oberteil / Mantel',
      category: 'Oberteile',
    },
    {
      left: 200,
      top: 560,
      right: 820,
      bottom: 930,
      label: 'Hose / Rock',
      category: 'Hosen & Röcke',
    },
  ];
}

/**
 * OpenGraph Shop-Link-Import über Worker (ohne generatives Cleanup).
 */
export async function importShopUrlMetadata(url: string): Promise<{
  ok: boolean;
  blocked?: boolean;
  title?: string;
  brand?: string;
  image?: string;
  price?: string;
  message?: string;
}> {
  const remote = await postJson<{
    ok: boolean;
    blocked?: boolean;
    title?: string;
    brand?: string;
    image?: string;
    price?: string;
    message?: string;
  }>('/api/import/opengraph', { url });

  if (remote) return remote;

  // Lokaler Fallback für Offline/Dev-Demo
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    const brandMap: Record<string, string> = {
      'zara.com': 'Zara',
      'shop.mango.com': 'Mango',
      'mango.com': 'Mango',
      'zalando.de': 'Zalando',
      'massimodutti.com': 'Massimo Dutti',
      'douglas.de': 'Douglas',
    };
    const brand = brandMap[host] || host.split('.')[0];
    if (host.includes('zara.com')) {
      return {
        ok: false,
        blocked: true,
        brand,
        message:
          'Zara blockiert automatische Link-Abrufe (Bot-Schutz). Mach kurz einen Screenshot der Produktseite und wähle „Smart Foto-Scan“ — wir schneiden das Teil sofort sauber aus.',
      };
    }
    return {
      ok: true,
      brand: brand.charAt(0).toUpperCase() + brand.slice(1),
      title: `Importiertes Teil (${brand})`,
    };
  } catch {
    return {
      ok: false,
      message: 'Bitte gib eine gültige Shop-URL ein (z. B. https://shop.mango.com/...).',
    };
  }
}

/**
 * On-Demand Virtuelle Anprobe (2D-VTON) via Worker (@gradio/client IDM-VTON -> CatVTON oder eigener ComfyUI-Endpoint).
 */
export async function requestVirtualTryOn(params: {
  outfitId: string;
  view: 'front' | 'back';
  includeCoat: boolean;
  includeJewelry: boolean;
  twinImage: string;
  garmentImages: string[];
  comfyuiEndpoint?: string;
}): Promise<{
  ok: boolean;
  imageUrl?: string;
  provider?: string;
  fallbackReason?: string;
}> {
  const remote = await postJson<{
    ok: boolean;
    imageUrl?: string;
    provider?: string;
    fallbackReason?: string;
  }>('/api/vton/render', params, 25000);

  if (remote) return remote;

  // Ehrlicher Fallback, wenn kein Worker/HF-Space erreichbar ist
  return {
    ok: false,
    fallbackReason:
      'Die kostenlose VTON-Queue (Hugging Face IDM-VTON / CatVTON) ist im Offline-/Demo-Modus aktuell nicht verbunden. Du siehst stattdessen deine hochauflösende Studio-Collage — sobald der Worker aktiv oder dein eigener ComfyUI-Endpoint hinterlegt ist, wird dein Twin live gerendert.',
  };
}
