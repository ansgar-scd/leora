import Dexie, { type Table } from 'dexie';
import type {
  WardrobeItem,
  PerfumeItem,
  Outfit,
  WearLog,
  VtonCacheEntry,
  UserProfile,
  ChatMessage,
} from '../types/wardrobe';

export class AtelierDatabase extends Dexie {
  items!: Table<WardrobeItem, string>;
  perfumes!: Table<PerfumeItem, string>;
  outfits!: Table<Outfit, string>;
  wearLogs!: Table<WearLog, string>;
  vtonCache!: Table<VtonCacheEntry, string>;
  profile!: Table<UserProfile, string>;
  chatMessages!: Table<ChatMessage, string>;

  constructor() {
    super('AtelierWardrobeDB');
    this.version(1).stores({
      items: 'id, section, category, status, colorName, lastWornAt, createdAt',
      perfumes: 'id, owned, brand, family',
      outfits: 'id, occasion, isFavorite, createdAt',
      wearLogs: 'id, outfitId, wornDate',
      vtonCache: 'cacheKey, outfitId, createdAt',
      profile: 'id',
      chatMessages: 'id, timestamp',
    });
  }
}

export const db = new AtelierDatabase();

/**
 * Fordert persistente Browser-Speicherung an (wichtig gegen iOS Safari 7-Tage-Eviction).
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}
