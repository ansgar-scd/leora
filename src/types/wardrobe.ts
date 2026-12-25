export type TabId = 'today' | 'wardrobe' | 'stylist' | 'outfits' | 'profile';

export type WardrobeSection = 'clothing' | 'jewelry' | 'perfumes';

export type ClothingCategory =
  | 'Oberteile'
  | 'Hosen & Röcke'
  | 'Kleider'
  | 'Mäntel & Jacken'
  | 'Schuhe';

export type JewelryCategory =
  | 'Halsketten'
  | 'Ohrringe'
  | 'Ringe & Armbänder'
  | 'Uhren'
  | 'Taschen'
  | 'Gürtel';

export type ItemStatus = 'available' | 'laundry' | 'archived';

export type Season = 'Frühling' | 'Sommer' | 'Herbst' | 'Winter';

export type Occasion =
  | 'Alltag'
  | 'Arbeit'
  | 'Date Night'
  | 'Geburtstag'
  | 'Event'
  | 'Freizeit'
  | 'Wochenende / Packliste';

export type CutTag =
  | 'Körperbetont'
  | 'Lässig'
  | 'Rückenbetont'
  | 'Dekolleté-betont'
  | 'Tailliert'
  | 'Oversized'
  | 'Warm / Layering';

export type MetalStyle =
  | 'Gelbgold'
  | 'Silber'
  | 'Roségold'
  | 'Perlen'
  | 'Statement'
  | 'Alltag';

export interface WardrobeItem {
  id: string;
  section: 'clothing' | 'jewelry';
  category: ClothingCategory | JewelryCategory;
  name: string;
  brand: string;
  size: string;
  colorName: string;
  colorSwatch: string; // Interner Farbwert für Swatch-Kreis (niemals als Hex-Text anzeigen!)
  metalStyle?: MetalStyle;
  cutTags: CutTag[];
  material: string;
  seasons: Season[];
  occasions: Occasion[];
  status: ItemStatus;
  studioImage: string;
  originalImage?: string;
  sourceUrl?: string;
  wearCount: number;
  lastWornAt?: string; // ISO date YYYY-MM-DD
  createdAt: string;
}

export interface PerfumeItem {
  id: string;
  name: string;
  brand: string;
  owned: boolean;
  family: string;
  intensity: 'Leicht' | 'Mittel' | 'Intensiv';
  topNotes: string[];
  heartNotes: string[];
  baseNotes: string[];
  seasons: Season[];
  occasions: Occasion[];
  image: string;
  priceHint?: string;
  shopUrl?: string;
  description: string;
}

export interface OnlineTipItem {
  id: string;
  name: string;
  category: ClothingCategory | JewelryCategory;
  shop: string;
  price: string;
  fitBadge?: string; // Zwingend bei Schuhen, z. B. "Wide Fit · Gr. 40" oder "Schmaler Schnitt · Gr. 41 empfohlen"
  image: string;
  shopUrl: string;
  reason?: string;
}

export interface CanvasPosition {
  itemId: string;
  x: number;
  y: number;
  scale: number;
  zIndex: number;
}

export interface Outfit {
  id: string;
  title: string;
  subtitle: string;
  occasion: string;
  matchScore: number;
  stylingNote: string;
  itemIds: string[];
  onlineTips: OnlineTipItem[];
  isFavorite: boolean;
  canvasLayout?: CanvasPosition[];
  createdAt: string;
}

export interface WearLog {
  id: string;
  outfitId: string;
  outfitTitle: string;
  occasion: string;
  itemIds: string[];
  wornDate: string; // YYYY-MM-DD
  positiveSignal: boolean;
}

export interface VtonCacheEntry {
  cacheKey: string; // `${outfitId}_${view}_${layersKey}`
  outfitId: string;
  view: 'front' | 'back';
  layersKey: string;
  resultImage: string;
  provider: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  age: number;
  heightCm: number;
  clothingSize: string;
  bodyType: string;
  optionalMeasurements: {
    bustCm?: number;
    waistCm?: number;
    hipCm?: number;
    isEstimatedFromSize: boolean;
  };
  faceShape: string;
  hairColor: string;
  eyeColor: string;
  skinTone: string;
  recommendedPalette: { name: string; swatch: string }[];
  shoeSizeRange: string;
  shoeWidthNote: string;
  shoeFitRule: string;
  preferredShoeLines: string[];
  preferredCuts: CutTag[];
  wishlistShops: string[];
  fragranceDirection: string;
  makeupComfort: 'Natürlich' | 'Soft Glam' | 'Abend-Glam';
  twinFrontImage?: string;
  twinBackImage?: string;
  twinPrivacyAccepted: boolean;
  city: string;
  morningReminderTime: string;
  morningReminderEnabled: boolean;
  comfyuiEndpoint: string;
  pairingToken: string;
  demoInventoryEnabled: boolean;
  showGridBadges: boolean;
}

export interface WeatherInfo {
  city: string;
  temperatureC: number;
  condition: string;
  weatherCode: number;
  isRainy: boolean;
  isCold: boolean;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  isVoice?: boolean;
  voiceDurationSec?: number;
  attachedPhoto?: string;
  suggestedOutfit?: Outfit;
}

export type LookModuleTab = 'vton' | 'hair' | 'makeup' | 'perfume';

export interface FloatingTaskStatus {
  id: string;
  label: string;
  progress?: number; // 0..100
  tone?: 'gold' | 'success';
}
