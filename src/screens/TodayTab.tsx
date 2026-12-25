import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Check, Sparkles, ChevronRight } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatGermanTodayDate } from '../services/weather';
import { buildDailyLooks, getSwapAlternatives } from '../services/stylistEngine';
import { OutfitCollage } from '../components/outfits/OutfitCollage';
import { LookCompleteBar } from '../components/outfits/LookCompleteBar';
import { ItemSwapSheet } from '../components/wardrobe/ItemSwapSheet';
import type { Outfit, WardrobeItem } from '../types/wardrobe';

const OCCASIONS = ['Alltag', 'Arbeit', 'Date Night', 'Geburtstag', 'Event'] as const;

export const TodayTab: React.FC = () => {
  const {
    items,
    profile,
    weather,
    wearLogs,
    refreshWeatherWithGeo,
    wearOutfitToday,
    openOutfitDetail,
    showToast,
  } = useAppStore();

  const [selectedOccasion, setSelectedOccasion] = useState<string>('Alltag');
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const [swappedOverrides, setSwappedOverrides] = useState<Record<string, string[]>>({});
  const [swapContext, setSwapContext] = useState<{
    lookId: string;
    item: WardrobeItem;
  } | null>(null);

  const computedLooks = useMemo(
    () => buildDailyLooks(items, selectedOccasion, weather, profile, wearLogs),
    [items, selectedOccasion, weather, profile, wearLogs]
  );

  // Wendet lokale 1-Tap-Swaps auf die berechneten Tages-Looks an
  const dailyLooks: Outfit[] = useMemo(
    () =>
      computedLooks.map((look) => ({
        ...look,
        itemIds: swappedOverrides[look.id] ?? look.itemIds,
      })),
    [computedLooks, swappedOverrides]
  );

  useEffect(() => {
    setActiveCardIdx(0);
  }, [selectedOccasion]);

  const swapAlternatives = useMemo(() => {
    if (!swapContext) return [];
    return getSwapAlternatives(swapContext.item, items);
  }, [swapContext, items]);

  const handleConfirmSwap = (replacement: WardrobeItem) => {
    if (!swapContext) return;
    const currentLook = dailyLooks.find((l) => l.id === swapContext.lookId);
    if (!currentLook) return;
    const nextIds = currentLook.itemIds.map((id) =>
      id === swapContext.item.id ? replacement.id : id
    );
    setSwappedOverrides((prev) => ({ ...prev, [currentLook.id]: nextIds }));
    setSwapContext(null);
    showToast(`${replacement.name} eingewechselt ✓`);
  };

  const todayFormatted = formatGermanTodayDate();

  return (
    <div className="h-full overflow-y-auto px-4 pb-6 space-y-4">
      {/* Header: Leora Brand Lockup + Serif-Titel + Live-Wetterzeile */}
      <header className="pt-2 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/leora-logo.png"
              alt="Leora Logo"
              className="w-8 h-8 rounded-xl border object-cover shrink-0"
              style={{ borderColor: 'var(--border-gold-hairline)' }}
            />
            <div>
              <p
                className="text-[10px] font-semibold uppercase tracking-[0.22em] leading-none"
                style={{ color: 'var(--accent-gold)' }}
              >
                Leora
              </p>
              <h1 className="font-display text-[30px] leading-none mt-0.5">Heute</h1>
            </div>
          </div>
          <button
            type="button"
            onClick={refreshWeatherWithGeo}
            className="tap-scale inline-flex items-center gap-1 text-[12px] px-2.5 py-1 rounded-full surface-satin"
            title="Standort & Wetter aktualisieren"
          >
            <MapPin className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
            <span>{weather.city}</span>
          </button>
        </div>
        <p className="text-[13px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
          Hallo {profile.name} · {todayFormatted} · {weather.temperatureC} °C · {weather.condition}
        </p>
      </header>

      {/* Anlass-Quick-Pills (horizontal scrollbar) */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 py-0.5">
        {OCCASIONS.map((occ) => {
          const active = selectedOccasion === occ;
          return (
            <button
              key={occ}
              type="button"
              onClick={() => setSelectedOccasion(occ)}
              className="tap-scale shrink-0 px-4 py-2 rounded-full text-[13px] font-semibold border transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                borderColor: active ? 'var(--accent-gold)' : 'var(--border-gold-hairline)',
              }}
            >
              {occ}
            </button>
          );
        })}
      </div>

      {/* 3 horizontal wischbare Tages-Look-Karten */}
      {dailyLooks.length === 0 ? (
        <div className="surface-satin rounded-[22px] p-6 text-center space-y-2">
          <p className="font-display text-[20px]">Dein Schrank ist noch leer</p>
          <p className="text-[13px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
            Füge im Tab „Schrank“ deine ersten Teile hinzu oder aktiviere das Demo-Inventar im Profil.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div
            className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-4 pb-1"
            onScroll={(e) => {
              const el = e.currentTarget;
              const idx = Math.round(el.scrollLeft / (el.clientWidth - 32));
              setActiveCardIdx(Math.max(0, Math.min(dailyLooks.length - 1, idx)));
            }}
          >
            {dailyLooks.map((look, idx) => {
              const lookItems = look.itemIds
                .map((id) => items.find((i) => i.id === id))
                .filter((i): i is WardrobeItem => Boolean(i));

              return (
                <article
                  key={look.id}
                  className="snap-center shrink-0 w-[calc(100%-6px)] surface-cream rounded-[24px] p-4 flex flex-col gap-3.5"
                >
                  {/* Card Top Meta */}
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p
                        className="text-[11px] font-bold uppercase tracking-wider"
                        style={{ color: 'var(--text-on-cream-bronze)' }}
                      >
                        Look {idx + 1} von {dailyLooks.length} · {look.matchScore}% Match
                      </p>
                      <h2
                        className="font-display text-[20px] leading-tight"
                        style={{ color: 'var(--text-on-cream-primary)' }}
                      >
                        {look.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => openOutfitDetail(look)}
                      className="tap-scale inline-flex items-center gap-0.5 text-[12px] font-semibold px-2.5 py-1 rounded-full"
                      style={{
                        backgroundColor: 'var(--bg-cream-muted)',
                        color: 'var(--text-on-cream-bronze)',
                      }}
                    >
                      Details
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Studio Collage mit 1-Tap-Item-Swap */}
                  <div className="space-y-1">
                    <OutfitCollage
                      items={lookItems}
                      showSwapHint
                      onTapItem={(item) => setSwapContext({ lookId: look.id, item })}
                    />
                    <p
                      className="text-[11px] text-center"
                      style={{ color: 'var(--text-on-cream-secondary)' }}
                    >
                      Tippe auf ein Teil für 1-Tap-Tausch aus deinem Schrank
                    </p>
                  </div>

                  {/* Kompakte 1-Satz-Styling-Notiz */}
                  <div
                    className="rounded-xl px-3 py-2.5 flex items-start gap-2 text-[12px] leading-snug"
                    style={{
                      backgroundColor: 'var(--bg-cream-muted)',
                      color: 'var(--text-on-cream-primary)',
                    }}
                  >
                    <Sparkles
                      className="w-3.5 h-3.5 shrink-0 mt-0.5"
                      style={{ color: 'var(--text-on-cream-bronze)' }}
                    />
                    <span>{look.stylingNote}</span>
                  </div>

                  {/* Look-Vollenden-Leiste (4 kompakte Icon-Chips) */}
                  <LookCompleteBar outfit={look} surface="cream" />

                  {/* Primär-Button: Dieses Outfit tragen ✓ (Burgund-Vollfläche, Creme-Schrift) */}
                  <button
                    type="button"
                    onClick={() => wearOutfitToday(look)}
                    className="btn-burgundy w-full py-3.5 rounded-full text-[14px] inline-flex items-center justify-center gap-2"
                  >
                    <span>Dieses Outfit tragen</span>
                    <Check className="w-4 h-4" />
                  </button>
                </article>
              );
            })}
          </div>

          {/* Pagination Dots */}
          <div className="flex items-center justify-center gap-1.5">
            {dailyLooks.map((l, idx) => (
              <span
                key={l.id}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: activeCardIdx === idx ? '22px' : '6px',
                  backgroundColor:
                    activeCardIdx === idx ? 'var(--accent-gold)' : 'rgba(217, 194, 199, 0.35)',
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* 1-Tap-Item-Swap Bottom Sheet */}
      <ItemSwapSheet
        targetItem={swapContext?.item ?? null}
        alternatives={swapAlternatives}
        onClose={() => setSwapContext(null)}
        onSelectReplacement={handleConfirmSwap}
      />
    </div>
  );
};
