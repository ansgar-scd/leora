import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, requestPersistentStorage } from '../db/database';
import {
  INITIAL_CHAT_MESSAGES,
  INITIAL_PROFILE,
  SEED_OUTFITS,
  SEED_PERFUMES,
  SEED_WARDROBE_ITEMS,
  SEED_WEAR_LOGS,
} from '../db/seed';
import { fetchLiveWeather, fetchWeatherByGeolocation } from '../services/weather';
import type {
  ChatMessage,
  FloatingTaskStatus,
  LookModuleTab,
  Outfit,
  PerfumeItem,
  TabId,
  UserProfile,
  WardrobeItem,
  WearLog,
  WeatherInfo,
} from '../types/wardrobe';

interface AppContextValue {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  profile: UserProfile;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  items: WardrobeItem[];
  perfumes: PerfumeItem[];
  outfits: Outfit[];
  wearLogs: WearLog[];
  chatMessages: ChatMessage[];
  weather: WeatherInfo;
  refreshWeatherWithGeo: () => Promise<void>;

  // Push Screens & Modals (max. 3 Ebenen, 0 Sackgassen)
  selectedOutfit: Outfit | null;
  openOutfitDetail: (outfit: Outfit) => void;
  closeOutfitDetail: () => void;

  selectedItem: WardrobeItem | null;
  openItemDetail: (item: WardrobeItem) => void;
  closeItemDetail: () => void;

  lookCompleteContext: { outfit: Outfit; initialTab: LookModuleTab } | null;
  openLookComplete: (outfit: Outfit, initialTab: LookModuleTab) => void;
  closeLookComplete: () => void;

  builderOpen: boolean;
  builderInitialItemId: string | null;
  openBuilder: (lockedItemId?: string | null) => void;
  closeBuilder: () => void;

  stylistLockedItemId: string | null;
  styleWithItem: (item: WardrobeItem, target: 'stylist' | 'builder') => void;
  clearStylistLockedItem: () => void;

  // Data Actions
  addWardrobeItem: (item: WardrobeItem) => Promise<void>;
  updateWardrobeItem: (id: string, patch: Partial<WardrobeItem>) => Promise<void>;
  deleteWardrobeItem: (id: string) => Promise<void>;
  addPerfume: (perfume: PerfumeItem) => Promise<void>;
  saveOutfit: (outfit: Outfit) => Promise<void>;
  toggleFavoriteOutfit: (outfitId: string) => Promise<void>;
  wearOutfitToday: (outfit: Outfit) => Promise<void>;
  markItemWornToday: (item: WardrobeItem) => Promise<void>;
  addChatMessage: (msg: ChatMessage) => Promise<void>;
  toggleDemoInventory: (enabled: boolean) => Promise<void>;
  exportAllDataJson: () => Promise<string>;
  clearAllUserData: () => Promise<void>;

  // Floating Status Pill & Toast
  floatingTask: FloatingTaskStatus | null;
  setFloatingTask: (task: FloatingTaskStatus | null) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [selectedOutfit, setSelectedOutfit] = useState<Outfit | null>(null);
  const [selectedItem, setSelectedItem] = useState<WardrobeItem | null>(null);
  const [lookCompleteContext, setLookCompleteContext] = useState<{
    outfit: Outfit;
    initialTab: LookModuleTab;
  } | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderInitialItemId, setBuilderInitialItemId] = useState<string | null>(null);
  const [stylistLockedItemId, setStylistLockedItemId] = useState<string | null>(null);

  const [floatingTask, setFloatingTask] = useState<FloatingTaskStatus | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [weather, setWeather] = useState<WeatherInfo>({
    city: 'Düsseldorf',
    temperatureC: 11,
    condition: 'Sonnig',
    weatherCode: 0,
    isRainy: false,
    isCold: true,
    updatedAt: new Date().toISOString(),
  });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Initiales Seeding + Persistent Storage Request
  useEffect(() => {
    let mounted = true;
    (async () => {
      await requestPersistentStorage();
      const existingProfile = await db.profile.get('default-profile');
      if (!existingProfile) {
        await db.transaction(
          'rw',
          [db.profile, db.items, db.perfumes, db.outfits, db.wearLogs, db.chatMessages],
          async () => {
            await db.profile.put(INITIAL_PROFILE);
            await db.items.bulkPut(SEED_WARDROBE_ITEMS);
            await db.perfumes.bulkPut(SEED_PERFUMES);
            await db.outfits.bulkPut(SEED_OUTFITS);
            await db.wearLogs.bulkPut(SEED_WEAR_LOGS);
            await db.chatMessages.bulkPut(INITIAL_CHAT_MESSAGES);
          }
        );
      } else if (existingProfile.name === 'Leora' || !existingProfile.age || !localStorage.getItem('leora_copy_v2')) {
        await db.profile.put({
          ...existingProfile,
          name: existingProfile.name === 'Leora' ? 'Emily' : existingProfile.name,
          age: existingProfile.age || 21,
          shoeFitRule:
            existingProfile.shoeFitRule === 'Wide Fit → Gr. 40 | Schmal geschnitten → Gr. 41'
              ? 'Wide Fit → Gr. 40 | Schmaler Schnitt → Gr. 41'
              : existingProfile.shoeFitRule,
          preferredCuts: existingProfile.preferredCuts.map((c) =>
            (c as string) === 'Rückenbetont'
              ? 'Rückenfrei'
              : (c as string) === 'Dekolleté-betont'
                ? 'Dekolleté-Fokus'
                : c
          ),
        });
        await db.chatMessages.put(INITIAL_CHAT_MESSAGES[0]);
        await db.perfumes.bulkPut(SEED_PERFUMES);
        const existingItems = await db.items.toArray();
        for (const it of existingItems) {
          const nextCat = (it.category as string) === 'Halsketten' ? 'Ketten' : it.category;
          const nextCuts = it.cutTags.map((c) =>
            (c as string) === 'Rückenbetont'
              ? 'Rückenfrei'
              : (c as string) === 'Dekolleté-betont'
                ? 'Dekolleté-Fokus'
                : c
          );
          if (nextCat !== it.category || JSON.stringify(nextCuts) !== JSON.stringify(it.cutTags)) {
            await db.items.update(it.id, { category: nextCat as WardrobeItem['category'], cutTags: nextCuts });
          }
        }
        localStorage.setItem('leora_copy_v2', '1');
      }

      const liveWeather = await fetchLiveWeather(existingProfile?.city || 'Düsseldorf');
      if (mounted) setWeather(liveWeather);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const profile = useLiveQuery(() => db.profile.get('default-profile'), []) ?? INITIAL_PROFILE;
  const items = useLiveQuery(() => db.items.toArray(), []) ?? [];
  const perfumes = useLiveQuery(() => db.perfumes.toArray(), []) ?? [];
  const outfits = useLiveQuery(() => db.outfits.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const wearLogs = useLiveQuery(() => db.wearLogs.orderBy('wornDate').reverse().toArray(), []) ?? [];
  const chatMessages = useLiveQuery(() => db.chatMessages.toArray(), []) ?? INITIAL_CHAT_MESSAGES;

  const updateProfile = useCallback(async (patch: Partial<UserProfile>) => {
    const current = (await db.profile.get('default-profile')) ?? INITIAL_PROFILE;
    await db.profile.put({ ...current, ...patch });
  }, []);

  const refreshWeatherWithGeo = useCallback(async () => {
    const w = await fetchWeatherByGeolocation();
    setWeather(w);
    showToast(`Wetter aktualisiert: ${w.temperatureC} °C · ${w.condition}`);
  }, [showToast]);

  const addWardrobeItem = useCallback(async (item: WardrobeItem) => {
    await db.items.put(item);
  }, []);

  const updateWardrobeItem = useCallback(async (id: string, patch: Partial<WardrobeItem>) => {
    await db.items.update(id, patch);
    setSelectedItem((curr) => (curr && curr.id === id ? { ...curr, ...patch } : curr));
  }, []);

  const deleteWardrobeItem = useCallback(
    async (id: string) => {
      await db.items.delete(id);
      setSelectedItem((curr) => (curr && curr.id === id ? null : curr));
      showToast('Aus dem Schrank entfernt');
    },
    [showToast]
  );

  const addPerfume = useCallback(async (perfume: PerfumeItem) => {
    await db.perfumes.put(perfume);
  }, []);

  const saveOutfit = useCallback(
    async (outfit: Outfit) => {
      await db.outfits.put(outfit);
      showToast('Look im Lookbook gespeichert ✓');
    },
    [showToast]
  );

  const toggleFavoriteOutfit = useCallback(async (outfitId: string) => {
    const existing = await db.outfits.get(outfitId);
    if (existing) {
      await db.outfits.update(outfitId, { isFavorite: !existing.isFavorite });
    }
  }, []);

  const wearOutfitToday = useCallback(
    async (outfit: Outfit) => {
      const today = new Date().toISOString().slice(0, 10);
      await db.wearLogs.put({
        id: `log-${Date.now()}`,
        outfitId: outfit.id,
        outfitTitle: outfit.title,
        occasion: outfit.occasion,
        itemIds: outfit.itemIds,
        wornDate: today,
        positiveSignal: true,
      });

      for (const itemId of outfit.itemIds) {
        const it = await db.items.get(itemId);
        if (it) {
          await db.items.update(itemId, {
            wearCount: (it.wearCount || 0) + 1,
            lastWornAt: today,
          });
        }
      }
      showToast('Heute getragen ✓ · 7 Tage Pause aktiv');
    },
    [showToast]
  );

  const markItemWornToday = useCallback(
    async (item: WardrobeItem) => {
      const today = new Date().toISOString().slice(0, 10);
      await db.items.update(item.id, {
        wearCount: (item.wearCount || 0) + 1,
        lastWornAt: today,
      });
      await db.wearLogs.put({
        id: `log-${Date.now()}`,
        outfitId: 'single-item',
        outfitTitle: item.name,
        occasion: item.occasions[0] || 'Alltag',
        itemIds: [item.id],
        wornDate: today,
        positiveSignal: true,
      });
      showToast(`${item.name} für heute eingetragen ✓`);
    },
    [showToast]
  );

  const addChatMessage = useCallback(async (msg: ChatMessage) => {
    await db.chatMessages.put(msg);
  }, []);

  const toggleDemoInventory = useCallback(
    async (enabled: boolean) => {
      await updateProfile({ demoInventoryEnabled: enabled });
      if (enabled) {
        await db.items.bulkPut(SEED_WARDROBE_ITEMS);
        await db.outfits.bulkPut(SEED_OUTFITS);
        showToast('Beispiel-Garderobe aktiviert');
      } else {
        const seedIds = SEED_WARDROBE_ITEMS.map((i) => i.id);
        await db.items.bulkDelete(seedIds);
        showToast('Beispiel-Teile ausgeblendet — Platz für deinen Schrank');
      }
    },
    [updateProfile, showToast]
  );

  const exportAllDataJson = useCallback(async () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Leora',
      profile: await db.profile.toArray(),
      items: await db.items.toArray(),
      perfumes: await db.perfumes.toArray(),
      outfits: await db.outfits.toArray(),
      wearLogs: await db.wearLogs.toArray(),
    };
    return JSON.stringify(payload, null, 2);
  }, []);

  const clearAllUserData = useCallback(async () => {
    await db.transaction(
      'rw',
      [db.items, db.perfumes, db.outfits, db.wearLogs, db.vtonCache, db.chatMessages],
      async () => {
        await db.items.clear();
        await db.outfits.clear();
        await db.wearLogs.clear();
        await db.vtonCache.clear();
        await db.chatMessages.clear();
        await db.chatMessages.bulkPut(INITIAL_CHAT_MESSAGES);
      }
    );
    showToast('Alle lokalen Daten gelöscht');
  }, [showToast]);

  const styleWithItem = useCallback((item: WardrobeItem, target: 'stylist' | 'builder') => {
    setSelectedItem(null);
    if (target === 'builder') {
      setBuilderInitialItemId(item.id);
      setBuilderOpen(true);
    } else {
      setStylistLockedItemId(item.id);
      setActiveTab('stylist');
    }
  }, []);

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        profile,
        updateProfile,
        items,
        perfumes,
        outfits,
        wearLogs,
        chatMessages,
        weather,
        refreshWeatherWithGeo,
        selectedOutfit,
        openOutfitDetail: (outfit) => setSelectedOutfit(outfit),
        closeOutfitDetail: () => setSelectedOutfit(null),
        selectedItem,
        openItemDetail: (item) => setSelectedItem(item),
        closeItemDetail: () => setSelectedItem(null),
        lookCompleteContext,
        openLookComplete: (outfit, initialTab) => setLookCompleteContext({ outfit, initialTab }),
        closeLookComplete: () => setLookCompleteContext(null),
        builderOpen,
        builderInitialItemId,
        openBuilder: (lockedId = null) => {
          setBuilderInitialItemId(lockedId);
          setBuilderOpen(true);
        },
        closeBuilder: () => {
          setBuilderOpen(false);
          setBuilderInitialItemId(null);
        },
        stylistLockedItemId,
        styleWithItem,
        clearStylistLockedItem: () => setStylistLockedItemId(null),
        addWardrobeItem,
        updateWardrobeItem,
        deleteWardrobeItem,
        addPerfume,
        saveOutfit,
        toggleFavoriteOutfit,
        wearOutfitToday,
        markItemWornToday,
        addChatMessage,
        toggleDemoInventory,
        exportAllDataJson,
        clearAllUserData,
        floatingTask,
        setFloatingTask,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
