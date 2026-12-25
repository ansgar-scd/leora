import React, { useMemo, useState } from 'react';
import { Plus, Calendar, Search, Heart } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { OutfitCollage } from '../components/outfits/OutfitCollage';
import { WearCalendarSheet } from '../components/outfits/WearCalendarSheet';
import type { WardrobeItem } from '../types/wardrobe';

const FILTER_PILLS = [
  'Alle',
  'Favoriten',
  'Date Night',
  'Arbeit',
  'Freizeit',
  'Wochenende / Packliste',
] as const;

export const OutfitsTab: React.FC = () => {
  const { outfits, items, openOutfitDetail, openBuilder, toggleFavoriteOutfit } = useAppStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string>('Alle');
  const [calendarOpen, setCalendarOpen] = useState(false);

  const filteredOutfits = useMemo(() => {
    return outfits.filter((o) => {
      if (filter === 'Favoriten' && !o.isFavorite) return false;
      if (filter !== 'Alle' && filter !== 'Favoriten') {
        const matchOcc =
          o.occasion.toLowerCase() === filter.toLowerCase() ||
          o.subtitle.toLowerCase().includes(filter.toLowerCase());
        if (!matchOcc) return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        const hay = `${o.title} ${o.subtitle} ${o.occasion} ${o.stylingNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [outfits, filter, query]);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <header className="px-4 pt-2 pb-2.5 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-[32px] leading-tight">Outfits</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCalendarOpen(true)}
              className="tap-scale w-9 h-9 rounded-full surface-satin flex items-center justify-center"
              aria-label="Tragekalender öffnen"
            >
              <Calendar className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            </button>
            <button
              type="button"
              onClick={() => openBuilder(null)}
              className="btn-gold px-3.5 py-2 rounded-full text-[13px] inline-flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              Selbst bauen
            </button>
          </div>
        </div>

        {/* Suchleiste */}
        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-on-dark-secondary)' }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Gespeicherte Looks durchsuchen…"
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl surface-satin text-[#FAF6EE] placeholder:text-[#D9C2C7]/60 outline-none"
          />
        </div>

        {/* Filter-Pills */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4">
          {FILTER_PILLS.map((pill) => {
            const active = filter === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setFilter(pill)}
                className="tap-scale shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-semibold border"
                style={{
                  backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                  color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                  borderColor: active ? 'var(--accent-gold)' : 'var(--border-gold-hairline)',
                }}
              >
                {pill}
              </button>
            );
          })}
        </div>
      </header>

      {/* 2-Spalten-Grid mit Outfit-Collagen */}
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        {filteredOutfits.length === 0 ? (
          <div className="surface-satin rounded-2xl p-6 text-center space-y-2 mt-2">
            <p className="font-display text-[19px]">Keine Outfits in dieser Ansicht</p>
            <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
              Erstelle deinen nächsten Look über „+ Selbst bauen“ oder den KI-Stylist.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pt-1">
            {filteredOutfits.map((outfit) => {
              const outfitItems = outfit.itemIds
                .map((id) => items.find((i) => i.id === id))
                .filter((i): i is WardrobeItem => Boolean(i));

              return (
                <article
                  key={outfit.id}
                  className="surface-cream rounded-[20px] p-2.5 flex flex-col justify-between gap-2 relative"
                >
                  <button
                    type="button"
                    onClick={() => toggleFavoriteOutfit(outfit.id)}
                    className="absolute top-3 right-3 z-10 w-7 h-7 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: 'rgba(250, 246, 238, 0.9)' }}
                    aria-label="Favorit umschalten"
                  >
                    <Heart
                      className="w-3.5 h-3.5"
                      style={{
                        color: outfit.isFavorite
                          ? 'var(--text-on-cream-bronze)'
                          : 'var(--text-on-cream-secondary)',
                        fill: outfit.isFavorite ? 'var(--accent-gold)' : 'none',
                      }}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => openOutfitDetail(outfit)}
                    className="tap-scale text-left space-y-2 w-full"
                  >
                    <OutfitCollage items={outfitItems} compact />
                    <div className="px-0.5">
                      <p
                        className="text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: 'var(--text-on-cream-bronze)' }}
                      >
                        {outfit.occasion} · {outfit.matchScore}%
                      </p>
                      <h3
                        className="font-display text-[15px] leading-tight line-clamp-1"
                        style={{ color: 'var(--text-on-cream-primary)' }}
                      >
                        {outfit.title}
                      </h3>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <WearCalendarSheet open={calendarOpen} onClose={() => setCalendarOpen(false)} />
    </div>
  );
};
