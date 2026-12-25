import type { WardrobeItem, WearLog } from '../types/wardrobe';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Prüft, ob ein Oberteil oder Kleid in den letzten 7 Tagen getragen wurde (Cooldown-Regel).
 */
export function isInSevenDayCooldown(item: WardrobeItem, wearLogs: WearLog[]): boolean {
  if (item.category !== 'Oberteile' && item.category !== 'Kleider') return false;
  const now = Date.now();
  return wearLogs.some((log) => {
    if (!log.itemIds.includes(item.id)) return false;
    const diff = now - new Date(log.wornDate).getTime();
    return diff >= 0 && diff < SEVEN_DAYS_MS;
  });
}

/**
 * Liefert passende Alternativen aus dem Schrank für 1-Tap-Item-Swap.
 */
export function getSwapAlternatives(
  targetItem: WardrobeItem,
  allItems: WardrobeItem[]
): WardrobeItem[] {
  return allItems.filter(
    (item) =>
      item.id !== targetItem.id &&
      item.status === 'available' &&
      item.category === targetItem.category
  );
}

/**
 * Typen für KI-Frisuren- und Make-up-Empfehlungen (befüllt über /api/ai/hair und /api/ai/makeup).
 */
export interface HairLookRecommendation {
  id: string;
  title: string;
  vibe: string;
  reason: string;
  stylingTip: string;
  tools: { name: string; priceHint: string; shopUrl: string }[];
}

export interface MakeupProductItem {
  type: string;
  shade: string;
  priceHint: string;
  shopUrl: string;
  howToUse: string;
}

export interface MakeupLookRecommendation {
  id: string;
  title: string;
  subtitle: string;
  reason: string;
  products: MakeupProductItem[];
}
