import React, { useState } from 'react';
import { ChevronLeft, Sparkles, Layers, Trash2, Check } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { CutTag, ItemStatus, Occasion, Season } from '../../types/wardrobe';

const ALL_SEASONS: Season[] = ['Frühling', 'Sommer', 'Herbst', 'Winter'];
const ALL_OCCASIONS: Occasion[] = ['Alltag', 'Arbeit', 'Date Night', 'Geburtstag', 'Event', 'Freizeit'];
const ALL_CUTS: CutTag[] = [
  'Körperbetont',
  'Lässig',
  'Rückenbetont',
  'Dekolleté-betont',
  'Tailliert',
  'Oversized',
  'Warm / Layering',
];
const COLOR_OPTIONS = [
  { name: 'Schwarz', swatch: '#1A181B' },
  { name: 'Weinrot', swatch: '#5E1122' },
  { name: 'Creme', swatch: '#EFE6D5' },
  { name: 'Camel', swatch: '#C29B6F' },
  { name: 'Gold', swatch: '#D4AF37' },
  { name: 'Silber', swatch: '#C4C7CC' },
  { name: 'Oliv', swatch: '#5B6244' },
];

export const ItemDetailScreen: React.FC = () => {
  const {
    selectedItem,
    closeItemDetail,
    updateWardrobeItem,
    deleteWardrobeItem,
    styleWithItem,
    showToast,
  } = useAppStore();

  const [photoMode, setPhotoMode] = useState<'studio' | 'original'>('studio');
  const [editingColor, setEditingColor] = useState(false);

  if (!selectedItem) return null;

  const toggleSeason = (season: Season) => {
    const exists = selectedItem.seasons.includes(season);
    const next = exists
      ? selectedItem.seasons.filter((s) => s !== season)
      : [...selectedItem.seasons, season];
    updateWardrobeItem(selectedItem.id, { seasons: next });
  };

  const toggleOccasion = (occ: Occasion) => {
    const exists = selectedItem.occasions.includes(occ);
    const next = exists
      ? selectedItem.occasions.filter((o) => o !== occ)
      : [...selectedItem.occasions, occ];
    updateWardrobeItem(selectedItem.id, { occasions: next });
  };

  const toggleCut = (cut: CutTag) => {
    const exists = selectedItem.cutTags.includes(cut);
    const next = exists
      ? selectedItem.cutTags.filter((c) => c !== cut)
      : [...selectedItem.cutTags, cut];
    updateWardrobeItem(selectedItem.id, { cutTags: next });
  };

  const setStatus = (status: ItemStatus) => {
    updateWardrobeItem(selectedItem.id, { status });
    const label =
      status === 'available'
        ? 'Als verfügbar markiert'
        : status === 'laundry'
          ? 'In die Wäsche gelegt'
          : 'Ins Saison-Archiv verschoben';
    showToast(label);
  };

  const shownImage =
    photoMode === 'original' && selectedItem.originalImage
      ? selectedItem.originalImage
      : selectedItem.studioImage;

  return (
    <div
      className="fixed inset-0 z-40 mx-auto w-full max-w-[430px] flex flex-col surface-burgundy"
      style={{ paddingTop: 'max(10px, var(--safe-top))' }}
    >
      {/* Top Nav */}
      <header className="px-4 py-2 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={closeItemDetail}
          className="tap-scale w-9 h-9 rounded-full surface-satin flex items-center justify-center"
          aria-label="Zurück"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="text-center flex-1 min-w-0">
          <h2 className="font-display text-[20px] truncate">{selectedItem.name}</h2>
          <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
            {selectedItem.brand} · {selectedItem.size} · {selectedItem.category}
          </p>
        </div>
        <button
          type="button"
          onClick={() => deleteWardrobeItem(selectedItem.id)}
          className="tap-scale w-9 h-9 rounded-full surface-satin flex items-center justify-center"
          aria-label="Teil löschen"
        >
          <Trash2 className="w-4 h-4" style={{ color: 'var(--state-danger)' }} />
        </button>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 pb-28 space-y-4">
        {/* Großbild auf Creme mit Studio / Original Toggle */}
        <div
          className="relative rounded-[22px] p-5 flex flex-col items-center justify-center"
          style={{ backgroundColor: 'var(--bg-cream)', minHeight: '260px' }}
        >
          <img
            src={shownImage}
            alt={selectedItem.name}
            className="w-full max-h-[210px] object-contain"
          />
          <div
            className="mt-3 inline-flex rounded-full p-0.5"
            style={{
              backgroundColor: 'var(--bg-cream-muted)',
              border: '1px solid var(--border-cream-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setPhotoMode('studio')}
              className="px-3 py-1 rounded-full text-[12px] font-semibold"
              style={{
                backgroundColor: photoMode === 'studio' ? 'var(--bg-burgundy)' : 'transparent',
                color:
                  photoMode === 'studio'
                    ? 'var(--text-on-dark-primary)'
                    : 'var(--text-on-cream-secondary)',
              }}
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => setPhotoMode('original')}
              className="px-3 py-1 rounded-full text-[12px] font-semibold"
              style={{
                backgroundColor: photoMode === 'original' ? 'var(--bg-burgundy)' : 'transparent',
                color:
                  photoMode === 'original'
                    ? 'var(--text-on-dark-primary)'
                    : 'var(--text-on-cream-secondary)',
              }}
            >
              Originalfoto
            </button>
          </div>
        </div>

        {/* Status-Toggle: Verfügbar / In der Wäsche / Saison-Archiv */}
        <div className="space-y-2">
          <p className="text-[12px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
            Status
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'available', label: 'Verfügbar' },
                { value: 'laundry', label: 'In der Wäsche' },
                { value: 'archived', label: 'Saison-Archiv' },
              ] as const
            ).map((opt) => {
              const active = selectedItem.status === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatus(opt.value)}
                  className="tap-scale py-2.5 px-2 rounded-2xl text-[12px] font-semibold text-center border"
                  style={{
                    backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                    color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                    borderColor: 'var(--border-gold-hairline)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Farbe & Material (1-Tap korrigierbar) */}
        <div className="surface-satin rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
              Farbe & Material
            </span>
            <button
              type="button"
              onClick={() => setEditingColor((v) => !v)}
              className="text-[12px] font-semibold"
              style={{ color: 'var(--accent-gold)' }}
            >
              {editingColor ? 'Fertig' : 'Farbe anpassen'}
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] bg-[#3A0B14]">
              <span
                className="w-3.5 h-3.5 rounded-full border border-white/30"
                style={{ backgroundColor: selectedItem.colorSwatch }}
              />
              {selectedItem.colorName}
            </span>
            <span className="px-3 py-1.5 rounded-full text-[13px] bg-[#3A0B14]">
              {selectedItem.material}
            </span>
            <span className="px-3 py-1.5 rounded-full text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
              {selectedItem.wearCount}× getragen
            </span>
          </div>

          {editingColor && (
            <div className="flex flex-wrap gap-2 pt-1">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => {
                    updateWardrobeItem(selectedItem.id, {
                      colorName: c.name,
                      colorSwatch: c.swatch,
                    });
                    setEditingColor(false);
                  }}
                  className="tap-scale inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] border"
                  style={{
                    backgroundColor:
                      selectedItem.colorName === c.name ? 'var(--accent-gold)' : '#3A0B14',
                    color:
                      selectedItem.colorName === c.name
                        ? 'var(--text-on-gold)'
                        : 'var(--text-on-dark-primary)',
                    borderColor: 'var(--border-gold-hairline)',
                  }}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-black/20"
                    style={{ backgroundColor: c.swatch }}
                  />
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 1-Tap korrigierbare Tag-Pills: Schnitt, Saison, Anlass */}
        {selectedItem.section === 'clothing' && (
          <div className="space-y-2">
            <p className="text-[12px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
              Schnitt & Passform (1-Tap)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_CUTS.map((cut) => {
                const active = selectedItem.cutTags.includes(cut);
                return (
                  <button
                    key={cut}
                    type="button"
                    onClick={() => toggleCut(cut)}
                    className="tap-scale px-3 py-1.5 rounded-full text-[12px] font-medium border inline-flex items-center gap-1"
                    style={{
                      backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                      color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                      borderColor: 'var(--border-gold-hairline)',
                    }}
                  >
                    {active && <Check className="w-3 h-3" />}
                    {cut}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-[12px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
            Saison
          </p>
          <div className="flex flex-wrap gap-1.5">
            {ALL_SEASONS.map((s) => {
              const active = selectedItem.seasons.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSeason(s)}
                  className="tap-scale px-3 py-1.5 rounded-full text-[12px] font-medium border"
                  style={{
                    backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                    color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                    borderColor: 'var(--border-gold-hairline)',
                  }}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[12px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
            Anlässe
          </p>
          <div className="flex flex-wrap gap-1.5">
            {ALL_OCCASIONS.map((o) => {
              const active = selectedItem.occasions.includes(o);
              return (
                <button
                  key={o}
                  type="button"
                  onClick={() => toggleOccasion(o)}
                  className="tap-scale px-3 py-1.5 rounded-full text-[12px] font-medium border"
                  style={{
                    backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                    color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                    borderColor: 'var(--border-gold-hairline)',
                  }}
                >
                  {o}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Fixierter Footer: Mit diesem Teil stylen */}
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
          onClick={() => styleWithItem(selectedItem, 'stylist')}
          className="btn-gold flex-1 py-3.5 rounded-full text-[14px] inline-flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          Mit diesem Teil stylen
        </button>
        <button
          type="button"
          onClick={() => styleWithItem(selectedItem, 'builder')}
          className="tap-scale px-4 py-3.5 rounded-full surface-satin text-[13px] font-semibold inline-flex items-center gap-1.5"
        >
          <Layers className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
          Builder
        </button>
      </footer>
    </div>
  );
};
