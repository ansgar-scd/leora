import type {
  CutTag,
  Outfit,
  PerfumeItem,
  UserProfile,
  WardrobeItem,
  WearLog,
  WeatherInfo,
} from '../types/wardrobe';
import type { HairLookRecommendation, MakeupLookRecommendation } from './stylistEngine';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export interface DetectedWardrobeItemDTO {
  name: string;
  section: 'clothing' | 'jewelry';
  category: string;
  brand: string;
  colorName: string;
  colorSwatch: string;
  material: string;
  cutTags: string[];
  seasons: string[];
  occasions: string[];
  metalStyle?: string;
  flatlayPrompt: string;
}

async function postJsonStrict<T>(path: string, body: unknown, timeoutMs = 28000): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `KI-Anfrage fehlgeschlagen (HTTP ${res.status})`);
  }
  return data;
}

function compactProfile(profile: UserProfile) {
  return {
    name: profile.name,
    age: profile.age,
    heightCm: profile.heightCm,
    clothingSize: profile.clothingSize,
    bodyType: profile.bodyType,
    faceShape: profile.faceShape,
    hairColor: profile.hairColor,
    eyeColor: profile.eyeColor,
    skinTone: profile.skinTone,
    shoeSizeRange: profile.shoeSizeRange,
    shoeFitRule: profile.shoeFitRule,
    preferredCuts: profile.preferredCuts,
    wishlistShops: profile.wishlistShops,
    fragranceDirection: profile.fragranceDirection,
    makeupComfort: profile.makeupComfort,
  };
}

function compactItem(i: WardrobeItem) {
  return {
    id: i.id,
    section: i.section,
    category: i.category,
    name: i.name,
    brand: i.brand,
    colorName: i.colorName,
    material: i.material,
    cutTags: i.cutTags,
    seasons: i.seasons,
    occasions: i.occasions,
    metalStyle: i.metalStyle,
    status: i.status,
  };
}

/**
 * 1. Spracheingabe via Groq Whisper (`whisper-large-v3-turbo`) — ohne Fake-Demo-Text.
 */
export async function transcribeVoiceBlob(blob: Blob): Promise<{ text: string; provider: string }> {
  const form = new FormData();
  form.append('audio', blob, blob.type.includes('mp4') ? 'voice.m4a' : 'voice.webm');
  const res = await fetch(`${API_BASE}/api/ai/transcribe`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    text?: string;
    provider?: string;
    error?: string;
  };
  if (!res.ok || !data.text?.trim()) {
    throw new Error(data.error || 'Spracherkennung aktuell nicht verfügbar.');
  }
  return { text: data.text.trim(), provider: data.provider || 'groq-whisper' };
}

/**
 * 2. Tages-Looks (Tab 1: Heute) via NVIDIA NIM -> Groq Fallback.
 */
export async function requestDailyLooksAI(params: {
  occasion: string;
  weather: WeatherInfo;
  profile: UserProfile;
  items: WardrobeItem[];
  wearLogs: WearLog[];
}): Promise<{ looks: Outfit[]; provider: string }> {
  const available = params.items.filter((i) => i.status === 'available');
  if (available.length === 0) return { looks: [], provider: 'none' };

  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const recentWornItemIds = Array.from(
    new Set(
      params.wearLogs
        .filter((l) => {
          const diff = now - new Date(l.wornDate).getTime();
          return diff >= 0 && diff < sevenDaysMs;
        })
        .flatMap((l) => l.itemIds)
    )
  );

  const res = await postJsonStrict<{
    looks: Array<{
      id: string;
      title: string;
      subtitle: string;
      occasion: string;
      matchScore: number;
      stylingNote: string;
      itemIds: string[];
    }>;
    provider: string;
  }>('/api/ai/daily-looks', {
    occasion: params.occasion,
    weather: params.weather,
    profile: compactProfile(params.profile),
    wardrobeSample: available.map(compactItem),
    recentWornItemIds,
  });

  const today = new Date().toISOString().slice(0, 10);
  return {
    provider: res.provider,
    looks: res.looks.map((l) => ({
      ...l,
      onlineTips: [],
      isFavorite: false,
      createdAt: today,
    })),
  };
}

/**
 * 3. Stylist Chat & Schnell-Wizard via NVIDIA NIM -> Groq Fallback (inkl. optionaler Foto-Analyse).
 */
export async function requestStylistChat(params: {
  message: string;
  occasion?: string;
  cuts?: CutTag[];
  colorMood?: string;
  lockedItemId?: string;
  attachedPhoto?: string;
  onlineSearchEnabled: boolean;
  shops: string[];
  budgetMax?: number;
  items: WardrobeItem[];
  profile: UserProfile;
  weather: WeatherInfo;
}): Promise<{ replyText: string; outfit: Outfit; provider: string }> {
  const available = params.items.filter((i) => i.status === 'available');
  return postJsonStrict<{ replyText: string; outfit: Outfit; provider: string }>(
    '/api/ai/stylist',
    {
      message: params.message,
      occasion: params.occasion,
      cuts: params.cuts,
      colorMood: params.colorMood,
      lockedItemId: params.lockedItemId,
      attachedPhoto: params.attachedPhoto,
      onlineSearchEnabled: params.onlineSearchEnabled,
      shops: params.shops,
      budgetMax: params.budgetMax,
      profile: compactProfile(params.profile),
      weather: params.weather,
      wardrobeSample: available.map(compactItem),
    },
    32000
  );
}

/**
 * 4. Reine KI-Kleiderschrank-Fotoanalyse (erkennt alle Teile auf einem Foto ohne Ausschneiden).
 */
export async function analyzeWardrobePhotoAI(
  imageDataUrl: string
): Promise<{ items: DetectedWardrobeItemDTO[]; provider: string }> {
  return postJsonStrict<{ items: DetectedWardrobeItemDTO[]; provider: string }>(
    '/api/ai/wardrobe-analyze',
    { imageDataUrl },
    35000
  );
}

export type ClassifiedFlatlayDTO = Omit<DetectedWardrobeItemDTO, 'flatlayPrompt'>;

/**
 * 4b. Automatische Zuordnung eines einzelnen Flatlays (1 Produkt pro Bild, ohne Bildgenerierung).
 */
export async function classifyFlatlayPhotoAI(
  imageDataUrl: string,
  filenameHint?: string
): Promise<{ item: ClassifiedFlatlayDTO; provider: string }> {
  return postJsonStrict<{ item: ClassifiedFlatlayDTO; provider: string }>(
    '/api/ai/classify-flatlay',
    { imageDataUrl, filenameHint },
    25000
  );
}

/**
 * 5. KI-Studio-Flatlay-Generator für ein erkanntes Teil.
 */
export async function generateGarmentFlatlayAI(
  flatlayPrompt: string,
  ref?: {
    imageDataUrl?: string;
    imageUrl?: string;
    itemName?: string;
    colorName?: string;
    material?: string;
  }
): Promise<{ imageDataUrl: string; provider: string }> {
  return postJsonStrict<{ imageDataUrl: string; provider: string }>(
    '/api/ai/flatlay',
    { flatlayPrompt, ...ref },
    45000
  );
}

/**
 * 6. Modul B — KI-Frisuren-Empfehlungen
 */
export async function requestHairRecommendationsAI(params: {
  outfit: Outfit;
  outfitItems: WardrobeItem[];
  profile: UserProfile;
  weather: WeatherInfo;
}): Promise<{ looks: HairLookRecommendation[]; provider: string }> {
  return postJsonStrict<{ looks: HairLookRecommendation[]; provider: string }>('/api/ai/hair', {
    outfit: {
      title: params.outfit.title,
      occasion: params.outfit.occasion,
      stylingNote: params.outfit.stylingNote,
    },
    outfitItems: params.outfitItems.map(compactItem),
    profile: compactProfile(params.profile),
    weather: params.weather,
  });
}

/**
 * 7. Modul C — KI-Make-up-Empfehlungen
 */
export async function requestMakeupRecommendationsAI(params: {
  outfit: Outfit;
  outfitItems: WardrobeItem[];
  profile: UserProfile;
}): Promise<{ looks: MakeupLookRecommendation[]; provider: string }> {
  return postJsonStrict<{ looks: MakeupLookRecommendation[]; provider: string }>(
    '/api/ai/makeup',
    {
      outfit: {
        title: params.outfit.title,
        occasion: params.outfit.occasion,
        stylingNote: params.outfit.stylingNote,
      },
      outfitItems: params.outfitItems.map(compactItem),
      profile: compactProfile(params.profile),
    }
  );
}

/**
 * 8. Modul D — KI-Parfum-Match
 */
export async function requestPerfumeMatchAI(params: {
  outfit: Outfit;
  outfitItems: WardrobeItem[];
  perfumes: PerfumeItem[];
  weather: WeatherInfo;
  profile: UserProfile;
}): Promise<{
  ownedMatches: Array<{ perfumeId: string; reason: string }>;
  discoveryNotes: Array<{ perfumeId: string; reason: string }>;
  provider: string;
}> {
  const ownedPerfumes = params.perfumes
    .filter((p) => p.owned)
    .map((p) => ({
      id: p.id,
      brand: p.brand,
      name: p.name,
      family: p.family,
      intensity: p.intensity,
      topNotes: p.topNotes,
      heartNotes: p.heartNotes,
      baseNotes: p.baseNotes,
      occasions: p.occasions,
    }));

  const discoveryPerfumes = params.perfumes
    .filter((p) => !p.owned)
    .map((p) => ({
      id: p.id,
      brand: p.brand,
      name: p.name,
      family: p.family,
      baseNotes: p.baseNotes,
    }));

  return postJsonStrict('/api/ai/perfume-match', {
    outfit: { title: params.outfit.title, occasion: params.outfit.occasion },
    outfitItems: params.outfitItems.map(compactItem),
    ownedPerfumes,
    discoveryPerfumes,
    weather: params.weather,
    profile: compactProfile(params.profile),
  });
}

/**
 * 9. Outfit-Builder — KI-Harmoniebewertung
 */
export async function requestOutfitHarmonyAI(params: {
  occasion: string;
  selectedItems: WardrobeItem[];
  profile: UserProfile;
  weather: WeatherInfo;
}): Promise<{ score: number; explanation: string; provider: string }> {
  return postJsonStrict('/api/ai/harmony', {
    occasion: params.occasion,
    selectedItems: params.selectedItems.map(compactItem),
    profile: compactProfile(params.profile),
    weather: params.weather,
  });
}

/**
 * 10. Outfit-Builder — KI ergänzt freie Slots
 */
export async function requestBuilderFillAI(params: {
  occasion: string;
  lockedSlots: Record<string, string | null>;
  unlockedSlots: Array<{ key: string; label: string; candidateIds: string[] }>;
  availableItems: WardrobeItem[];
  profile: UserProfile;
  weather: WeatherInfo;
}): Promise<{ slotSelection: Record<string, string | null>; note: string; provider: string }> {
  return postJsonStrict('/api/ai/builder-fill', {
    occasion: params.occasion,
    lockedSlots: params.lockedSlots,
    unlockedSlots: params.unlockedSlots,
    wardrobeSample: params.availableItems.map(compactItem),
    profile: compactProfile(params.profile),
    weather: params.weather,
  });
}

/**
 * 11. Schrank -> Schmuck — KI-Schmuck-Tipp
 */
export async function requestJewelryTipAI(params: {
  jewelryItems: WardrobeItem[];
  clothingColors: string[];
  profile: UserProfile;
  weather: WeatherInfo;
}): Promise<{ tip: string; provider: string }> {
  return postJsonStrict('/api/ai/jewelry-tip', {
    jewelryItems: params.jewelryItems.map(compactItem),
    clothingColors: params.clothingColors,
    profile: compactProfile(params.profile),
    weather: params.weather,
  });
}

/**
 * 12. Parfum-Import — KI-Duftprofil-Anreicherung
 */
export async function requestPerfumeEnrichAI(query: string): Promise<{
  brand: string;
  name: string;
  family: string;
  intensity: 'Leicht' | 'Mittel' | 'Intensiv';
  topNotes: string[];
  heartNotes: string[];
  baseNotes: string[];
  seasons: string[];
  occasions: string[];
  description: string;
  provider: string;
}> {
  return postJsonStrict('/api/ai/perfume-enrich', { query });
}

/**
 * 13. Shop-Link-Import — KI-Klassifizierung
 */
export async function requestItemEnrichAI(params: {
  title: string;
  brand: string;
  url: string;
}): Promise<{
  name: string;
  section: 'clothing' | 'jewelry';
  category: string;
  colorName: string;
  colorSwatch: string;
  material: string;
  cutTags: string[];
  seasons: string[];
  occasions: string[];
  flatlayPrompt: string;
  provider: string;
}> {
  return postJsonStrict('/api/ai/item-enrich', params);
}

/**
 * OpenGraph Shop-Link-Import über Worker.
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
  try {
    return await postJsonStrict('/api/import/opengraph', { url }, 12000);
  } catch {
    return {
      ok: false,
      blocked: true,
      message:
        'Shop-Seite aktuell nicht direkt erreichbar. Speichere einfach das Produktbild und lade es manuell als Flatlay hoch.',
    };
  }
}

export interface VtonGarmentPayload {
  image: string;
  name: string;
  category: string;
  colorName?: string;
  material?: string;
}

/**
 * On-Demand Virtuelle Anprobe (Bild+Text-zu-Bild VTON via FLUX.2 klein-9b + Pollinations.ai Fallback).
 */
export async function requestVirtualTryOn(params: {
  outfitId: string;
  view: 'front' | 'back';
  includeCoat: boolean;
  includeJewelry: boolean;
  twinImage: string;
  garmentImages: string[];
  garments?: VtonGarmentPayload[];
  profileSummary?: {
    heightCm?: number;
    clothingSize?: string;
    bodyType?: string;
    hairColor?: string;
    skinTone?: string;
  };
  forceRefresh?: boolean;
  comfyuiEndpoint?: string;
}): Promise<{
  ok: boolean;
  imageUrl?: string;
  provider?: string;
  fallbackReason?: string;
}> {
  try {
    return await postJsonStrict('/api/vton/render', params, 45000);
  } catch {
    return {
      ok: false,
      fallbackReason:
        'Die Live-Anprobe ist aktuell nicht erreichbar. Du siehst solange deine Studio-Collage.',
    };
  }
}
