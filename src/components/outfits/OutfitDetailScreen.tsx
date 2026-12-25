import React from 'react';
import { ChevronLeft, Heart, ExternalLink, Check, Bookmark, Sparkles } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { LookCompleteBar } from './LookCompleteBar';
import type { WardrobeItem } from '../../types/wardrobe';

export const OutfitDetailScreen: React.FC = () => {
  const {
    selectedOutfit,
    closeOutfitDetail,
    items,
    outfits,
    saveOutfit,
    toggleFavoriteOutfit,
    wearOutfitToday,
    openItemDetail,
  } = useAppStore();

  if (!selectedOutfit) return null;

  const savedRecord = outfits.find((o) => o.id === selectedOutfit.id);
  const isFavorite = savedRecord?.isFavorite ?? selectedOutfit.isFavorite;

  const ownedItems = selectedOutfit.itemIds
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is WardrobeItem => Boolean(i));

  return (
    <div
      className="fixed inset-0 z-40 mx-auto w-full max-w-[430px] flex flex-col surface-burgundy"
      style={{ paddingTop: 'max(10px, var(--safe-top))' }}
    >
      {/* Header */}
      <header className="px-4 py-2 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={closeOutfitDetail}
          className="tap-scale w-9 h-9 rounded-full surface-satin flex items-center justify-center"
          aria-label="Zurück"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="text-center flex-1 min-w-0">
          <h2 className="font-display text-[22px] leading-tight truncate">Dein Look</h2>
          <p className="text-[12px] truncate" style={{ color: 'var(--text-on-dark-secondary)' }}>
            {selectedOutfit.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (!savedRecord) await saveOutfit({ ...selectedOutfit, isFavorite: true });
            else await toggleFavoriteOutfit(selectedOutfit.id);
          }}
          className="tap-scale w-9 h-9 rounded-full surface-satin flex items-center justify-center"
          aria-label="Favorit umschalten"
        >
          <Heart
            className="w-4 h-4"
            style={{
              color: isFavorite ? 'var(--accent-gold)' : 'var(--text-on-dark-secondary)',
              fill: isFavorite ? 'var(--accent-gold)' : 'none',
            }}
          />
        </button>
      </header>

      {/* Scrollable Lookbook Content */}
      <div className="flex-1 overflow-y-auto px-4 pb-28 space-y-4">
        {/* Große Creme-Lookbook-Karte */}
        <div className="surface-cream rounded-[24px] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1"
              style={{ color: 'var(--text-on-cream-bronze)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Empfehlung · {selectedOutfit.matchScore}% Match
            </span>
            <span className="text-[12px] font-semibold" style={{ color: 'var(--text-on-cream-primary)' }}>
              {selectedOutfit.title}
            </span>
          </div>

          {/* Teile aus dem Schrank */}
          <div className="grid grid-cols-2 gap-2.5">
            {ownedItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openItemDetail(item)}
                className="tap-scale rounded-2xl p-2.5 flex flex-col items-center text-center bg-white border"
                style={{ borderColor: 'var(--border-cream-subtle)' }}
              >
                <img
                  src={item.studioImage}
                  alt={item.name}
                  className="w-full h-28 object-contain mb-2"
                />
                <p
                  className="text-[12px] font-semibold leading-tight line-clamp-1"
                  style={{ color: 'var(--text-on-cream-primary)' }}
                >
                  {item.name}
                </p>
                <span
                  className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-burgundy)',
                    color: 'var(--text-on-dark-primary)',
                  }}
                >
                  <Check className="w-2.5 h-2.5" />
                  Im Schrank
                </span>
              </button>
            ))}
          </div>

          {/* Gold-gerahmte Shop-Tipp-Karten */}
          {selectedOutfit.onlineTips.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <p
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-on-cream-bronze)' }}
              >
                Passende Shop-Tipps
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {selectedOutfit.onlineTips.map((tip) => (
                  <div
                    key={tip.id}
                    className="rounded-2xl p-2.5 flex flex-col justify-between bg-white"
                    style={{ border: '1.5px solid var(--accent-gold)' }}
                  >
                    <div>
                      <span
                        className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full mb-1.5"
                        style={{
                          backgroundColor: 'var(--accent-gold)',
                          color: 'var(--text-on-gold)',
                        }}
                      >
                        Shop-Tipp
                      </span>
                      {tip.image && (
                        <img
                          src={tip.image}
                          alt={tip.name}
                          className="w-full h-24 object-contain my-1"
                        />
                      )}
                      <p
                        className="text-[12px] font-semibold leading-tight"
                        style={{ color: 'var(--text-on-cream-primary)' }}
                      >
                        {tip.name}
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-on-cream-secondary)' }}>
                        {tip.shop} · {tip.price}
                      </p>

                      {/* Zwingendes Passform-Badge bei Schuhen */}
                      {tip.fitBadge && (
                        <div
                          className="mt-1.5 px-2 py-1 rounded-lg text-[10px] font-semibold leading-tight"
                          style={{
                            backgroundColor: 'var(--bg-cream-muted)',
                            color: 'var(--text-on-cream-bronze)',
                          }}
                        >
                          {tip.fitBadge}
                        </div>
                      )}
                    </div>

                    <a
                      href={tip.shopUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-gold mt-2.5 w-full py-2 rounded-full text-[11px] inline-flex items-center justify-center gap-1"
                    >
                      Zum Shop
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Styling-Notiz */}
          <div
            className="rounded-2xl p-3 text-[12px] leading-relaxed"
            style={{
              backgroundColor: 'var(--bg-cream-muted)',
              color: 'var(--text-on-cream-primary)',
            }}
          >
            <span className="font-semibold" style={{ color: 'var(--text-on-cream-bronze)' }}>
              Styling-Notiz:{' '}
            </span>
            {selectedOutfit.stylingNote}
          </div>

          {/* Einheitliche 4er Look-Vollenden-Leiste */}
          <LookCompleteBar outfit={selectedOutfit} surface="cream" />
        </div>
      </div>

      {/* Fixierte Action-Leiste */}
      <footer
        className="shrink-0 px-4 pt-3 border-t flex gap-2"
        style={{
          backgroundColor: 'rgba(58, 11, 20, 0.96)',
          borderColor: 'var(--border-gold-hairline)',
          paddingBottom: 'max(14px, var(--safe-bottom))',
        }}
      >
        <button
          type="button"
          onClick={() => saveOutfit(selectedOutfit)}
          className="tap-scale px-4 py-3.5 rounded-full surface-satin text-[13px] font-semibold inline-flex items-center gap-1.5"
        >
          <Bookmark className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
          Speichern
        </button>
        <button
          type="button"
          onClick={() => wearOutfitToday(selectedOutfit)}
          className="btn-gold flex-1 py-3.5 rounded-full text-[14px] inline-flex items-center justify-center gap-2"
        >
          Heute tragen ✓
        </button>
      </footer>
    </div>
  );
};
