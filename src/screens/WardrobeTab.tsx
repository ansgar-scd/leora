import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Drawer } from 'vaul';
import {
  Plus,
  Search,
  SlidersHorizontal,
  Grid2x2,
  Grid3x3,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  X,
  Check,
  Shirt,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { searchPerfumes, searchWardrobeItems } from '../services/search';
import { requestJewelryTipAI } from '../services/api';
import { SegmentedControl } from '../components/layout/SegmentedControl';
import { ImportSheet } from '../components/wardrobe/ImportSheet';
import type {
  ClothingCategory,
  JewelryCategory,
  MetalStyle,
  Season,
  WardrobeItem,
  WardrobeSection,
} from '../types/wardrobe';

const CLOTHING_CATEGORIES: ('Alle' | ClothingCategory)[] = [
  'Alle',
  'Oberteile',
  'Hosen & Röcke',
  'Kleider',
  'Mäntel & Jacken',
  'Schuhe',
];

const JEWELRY_CATEGORIES: ('Alle' | JewelryCategory)[] = [
  'Alle',
  'Ketten',
  'Ohrringe',
  'Ringe & Armbänder',
  'Uhren',
  'Taschen',
  'Gürtel',
];

const METAL_STYLES: ('Alle' | MetalStyle)[] = [
  'Alle',
  'Gelbgold',
  'Silber',
  'Roségold',
  'Perlen',
  'Statement',
  'Alltag',
];

export const WardrobeTab: React.FC = () => {
  const {
    items,
    perfumes,
    profile,
    weather,
    updateProfile,
    openItemDetail,
    updateWardrobeItem,
    deleteWardrobeItem,
    markItemWornToday,
    styleWithItem,
    showToast,
  } = useAppStore();

  const [section, setSection] = useState<WardrobeSection>('clothing');
  const [query, setQuery] = useState('');
  const [clothingCat, setClothingCat] = useState<'Alle' | ClothingCategory>('Alle');
  const [jewelryCat, setJewelryCat] = useState<'Alle' | JewelryCategory>('Alle');
  const [metalFilter, setMetalFilter] = useState<'Alle' | MetalStyle>('Alle');
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [columns, setColumns] = useState<2 | 3>(3);
  const [jewelryTipOpen, setJewelryTipOpen] = useState(true);
  const [aiJewelryTip, setAiJewelryTip] = useState<string | null>(null);
  const [jewelryTipLoading, setJewelryTipLoading] = useState(false);

  // Filter Sheet State
  const [filterOpen, setFilterOpen] = useState(false);
  const [seasonFilter, setSeasonFilter] = useState<Season | 'Alle'>('Alle');
  const [onlyLaundry, setOnlyLaundry] = useState(false);
  const [onlyLongUnworn, setOnlyLongUnworn] = useState(false);

  // Import Sheet & Long-Press Context Menu
  const [importOpen, setImportOpen] = useState(false);
  const [importDefaultMode, setImportDefaultMode] = useState<'menu' | 'perfume'>('menu');
  const [contextItem, setContextItem] = useState<WardrobeItem | null>(null);
  const longPressTimer = useRef<number | null>(null);

  const jewelryItems = useMemo(
    () => items.filter((i) => i.section === 'jewelry' && i.status === 'available'),
    [items]
  );

  useEffect(() => {
    if (section !== 'jewelry' || jewelryItems.length === 0 || aiJewelryTip) return;
    let cancelled = false;
    setJewelryTipLoading(true);
    const colors = Array.from(
      new Set(items.filter((i) => i.section === 'clothing').map((i) => i.colorName))
    ).slice(0, 8);
    requestJewelryTipAI({
      jewelryItems,
      clothingColors: colors,
      profile,
      weather,
    })
      .then((res) => {
        if (!cancelled && res.tip) setAiJewelryTip(res.tip);
      })
      .catch(() => {
        if (!cancelled) setAiJewelryTip(null);
      })
      .finally(() => {
        if (!cancelled) setJewelryTipLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [section, jewelryItems, aiJewelryTip, items, profile, weather]);

  const sectionItems = useMemo(
    () => items.filter((i) => i.section === (section === 'jewelry' ? 'jewelry' : 'clothing')),
    [items, section]
  );

  // Dynamische Farbpunkt-Filter aus den realen Schrankfarben
  const dynamicColors = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items.filter((i) => i.section === 'clothing')) {
      if (!map.has(item.colorName)) {
        map.set(item.colorName, item.colorSwatch);
      }
    }
    return Array.from(map.entries()).map(([name, swatch]) => ({ name, swatch }));
  }, [items]);

  const filteredItems = useMemo(() => {
    let list = searchWardrobeItems(sectionItems, query);

    if (section === 'clothing') {
      if (clothingCat !== 'Alle') list = list.filter((i) => i.category === clothingCat);
      if (selectedColor) list = list.filter((i) => i.colorName === selectedColor);
      if (seasonFilter !== 'Alle') list = list.filter((i) => i.seasons.includes(seasonFilter));
      if (onlyLaundry) list = list.filter((i) => i.status === 'laundry');
      if (onlyLongUnworn) {
        const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
        list = list.filter(
          (i) => !i.lastWornAt || new Date(i.lastWornAt).getTime() < thirtyDaysAgo
        );
      }
    } else if (section === 'jewelry') {
      if (jewelryCat !== 'Alle') list = list.filter((i) => i.category === jewelryCat);
      if (metalFilter !== 'Alle') list = list.filter((i) => i.metalStyle === metalFilter);
    }

    return list;
  }, [
    sectionItems,
    query,
    section,
    clothingCat,
    selectedColor,
    seasonFilter,
    onlyLaundry,
    onlyLongUnworn,
    jewelryCat,
    metalFilter,
  ]);

  const filteredPerfumes = useMemo(() => searchPerfumes(perfumes, query), [perfumes, query]);
  const ownedPerfumes = filteredPerfumes.filter((p) => p.owned);
  const discoveryPerfumes = filteredPerfumes.filter((p) => !p.owned);

  const totalCount = items.length + perfumes.filter((p) => p.owned).length;

  const startLongPress = (item: WardrobeItem) => {
    longPressTimer.current = window.setTimeout(() => {
      setContextItem(item);
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="px-4 pt-2 pb-2.5 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-[32px] leading-tight">Schrank</h1>
            <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
              {totalCount} Teile in deiner Garderobe
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setImportDefaultMode(section === 'perfumes' ? 'perfume' : 'menu');
              setImportOpen(true);
            }}
            className="btn-gold px-4 py-2 rounded-full text-[13px] inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Hinzufügen
          </button>
        </div>

        {/* Permanente natürliche Suchleiste (.searchable) */}
        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-on-dark-secondary)' }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Suche z. B. Satin-Top, Goldkette…"
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl surface-satin text-[#FAF6EE] placeholder:text-[#D9C2C7]/60 outline-none"
          />
        </div>

        {/* Top-Segmented-Control: [ Kleidung | Schmuck | Parfums ] */}
        <SegmentedControl<WardrobeSection>
          ariaLabel="Schrank-Bereiche"
          value={section}
          onChange={setSection}
          options={[
            { value: 'clothing', label: 'Kleidung' },
            { value: 'jewelry', label: 'Schmuck' },
            { value: 'perfumes', label: 'Parfums' },
          ]}
        />
      </header>

      {/* Scrollbarer Bereich */}
      <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-3">
        {/* ==================== KLEIDUNG ==================== */}
        {section === 'clothing' && (
          <>
            {/* Kategorie-Pills */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4">
              {CLOTHING_CATEGORIES.map((cat) => {
                const active = clothingCat === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setClothingCat(cat)}
                    className="tap-scale shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-semibold border"
                    style={{
                      backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                      color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                      borderColor: active ? 'var(--accent-gold)' : 'var(--border-gold-hairline)',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Dynamische Farbpunkt-Filter + Filter-Sheet & Grid-Zoom */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {dynamicColors.map((c) => {
                  const active = selectedColor === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColor(active ? null : c.name)}
                      className="tap-scale shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border"
                      style={{
                        backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                        color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                        borderColor: active ? 'var(--accent-gold)' : 'var(--border-gold-hairline)',
                      }}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/20"
                        style={{ backgroundColor: c.swatch }}
                      />
                      {c.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setColumns((c) => (c === 3 ? 2 : 3))}
                  className="tap-scale w-8 h-8 rounded-full surface-satin flex items-center justify-center"
                  aria-label="Grid-Ansicht umschalten"
                >
                  {columns === 3 ? <Grid2x2 className="w-4 h-4" /> : <Grid3x3 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setFilterOpen(true)}
                  className="tap-scale w-8 h-8 rounded-full surface-satin flex items-center justify-center"
                  aria-label="Filter öffnen"
                >
                  <SlidersHorizontal
                    className="w-4 h-4"
                    style={{
                      color:
                        seasonFilter !== 'Alle' || onlyLaundry || onlyLongUnworn
                          ? 'var(--accent-gold)'
                          : 'var(--text-on-dark-primary)',
                    }}
                  />
                </button>
              </div>
            </div>

            {/* 3-Spalten / 2-Spalten Creme-Grid ohne Text-Clutter */}
            <div className={`grid gap-2.5 ${columns === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItemDetail(item)}
                  onPointerDown={() => startLongPress(item)}
                  onPointerUp={cancelLongPress}
                  onPointerLeave={cancelLongPress}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextItem(item);
                  }}
                  className="tap-scale relative aspect-square rounded-[18px] p-2.5 flex items-center justify-center overflow-hidden"
                  style={{
                    backgroundColor: 'var(--bg-cream)',
                    opacity: item.status === 'laundry' ? 0.68 : 1,
                  }}
                >
                  <img
                    src={item.studioImage}
                    alt={item.name}
                    className="w-full h-full object-contain"
                  />
                  {item.status === 'laundry' && (
                    <span
                      className="absolute top-1.5 right-1.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full"
                      style={{ backgroundColor: 'var(--bg-burgundy)', color: 'var(--text-on-dark-primary)' }}
                    >
                      Wäsche
                    </span>
                  )}
                  {profile.showGridBadges && (
                    <span
                      className="absolute bottom-1.5 left-1.5 right-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full truncate text-center"
                      style={{
                        backgroundColor: 'rgba(58, 11, 20, 0.86)',
                        color: 'var(--text-on-dark-primary)',
                      }}
                    >
                      {item.brand} · {item.size}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </>
        )}

        {/* ==================== SCHMUCK & ACCESSOIRES ==================== */}
        {section === 'jewelry' && (
          <>
            {/* Einklappbare Karte: Schmuck-Tipp zum heutigen Outfit */}
            <div className="surface-satin rounded-2xl p-3.5">
              <button
                type="button"
                onClick={() => setJewelryTipOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left"
              >
                <span className="inline-flex items-center gap-2 text-[13px] font-semibold">
                  <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                  Passt zum heutigen Look
                </span>
                {jewelryTipOpen ? (
                  <ChevronUp className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
                ) : (
                  <ChevronDown className="w-4 h-4" style={{ color: 'var(--text-on-dark-secondary)' }} />
                )}
              </button>
              {jewelryTipOpen && (
                <p className="text-[12px] mt-2 leading-relaxed" style={{ color: 'var(--text-on-dark-secondary)' }}>
                  {jewelryTipLoading
                    ? 'KI stimmt deine Schmuckstücke auf deinen Schrank & das Wetter ab…'
                    : aiJewelryTip ||
                      'Füge Schmuck oder Accessoires hinzu — die KI schlägt dir passende Kombinationen vor.'}
                </p>
              )}
            </div>

            {/* Kategorie-Pills */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4">
              {JEWELRY_CATEGORIES.map((cat) => {
                const active = jewelryCat === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setJewelryCat(cat)}
                    className="tap-scale shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-semibold border"
                    style={{
                      backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                      color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                      borderColor: active ? 'var(--accent-gold)' : 'var(--border-gold-hairline)',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Metall-/Stil-Pills */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4">
              {METAL_STYLES.map((m) => {
                const active = metalFilter === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMetalFilter(m)}
                    className="tap-scale shrink-0 px-3 py-1 rounded-full text-[11px] font-medium border"
                    style={{
                      backgroundColor: active ? 'var(--accent-gold)' : 'transparent',
                      color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                      borderColor: 'var(--border-gold-hairline)',
                    }}
                  >
                    {m}
                  </button>
                );
              })}
            </div>

            {/* 2-Spalten-Makro-Grid */}
            <div className="grid grid-cols-2 gap-3">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItemDetail(item)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextItem(item);
                  }}
                  className="tap-scale rounded-[20px] p-3.5 flex flex-col items-center text-center"
                  style={{ backgroundColor: 'var(--bg-cream)' }}
                >
                  <img
                    src={item.studioImage}
                    alt={item.name}
                    className="w-full h-28 object-contain mb-2"
                  />
                  <p
                    className="text-[13px] font-semibold leading-tight line-clamp-1"
                    style={{ color: 'var(--text-on-cream-primary)' }}
                  >
                    {item.name}
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-on-cream-bronze)' }}>
                    {item.metalStyle || item.material}
                  </p>
                </button>
              ))}
            </div>
          </>
        )}

        {/* ==================== PARFUMS ==================== */}
        {section === 'perfumes' && (
          <div className="space-y-5">
            {/* Sektion 1: Deine Parfums */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[20px]">Deine Parfums</h2>
                <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                  {ownedPerfumes.length} im Schrank
                </span>
              </div>

              {ownedPerfumes.map((p) => (
                <div
                  key={p.id}
                  className="surface-cream rounded-[20px] p-3.5 flex items-center gap-3.5"
                >
                  <img src={p.image} alt={p.name} className="w-16 h-20 object-contain shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p
                      className="text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--text-on-cream-bronze)' }}
                    >
                      {p.brand} · {p.intensity}
                    </p>
                    <h3
                      className="font-display text-[17px] leading-snug"
                      style={{ color: 'var(--text-on-cream-primary)' }}
                    >
                      {p.name}
                    </h3>
                    <p className="text-[11px] mt-1" style={{ color: 'var(--text-on-cream-secondary)' }}>
                      Kopf: {p.topNotes.join(', ')}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--text-on-cream-secondary)' }}>
                      Basis: {p.baseNotes.join(', ')}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Sektion 2: Könnte dir gefallen (Entdeckung) */}
            <div className="space-y-2.5">
              <h2 className="font-display text-[20px]">Könnte dir gefallen</h2>
              {discoveryPerfumes.map((p) => (
                <div
                  key={p.id}
                  className="surface-cream rounded-[20px] p-3.5 flex items-center gap-3.5"
                  style={{ border: '1.5px solid var(--accent-gold)' }}
                >
                  <img src={p.image} alt={p.name} className="w-16 h-20 object-contain shrink-0" />
                  <div className="flex-1 min-w-0">
                    <span
                      className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full mb-1"
                      style={{ backgroundColor: 'var(--accent-gold)', color: 'var(--text-on-gold)' }}
                    >
                      Entdeckung
                    </span>
                    <h3
                      className="font-display text-[17px] leading-snug"
                      style={{ color: 'var(--text-on-cream-primary)' }}
                    >
                      {p.brand} · {p.name}
                    </h3>
                    <p className="text-[12px] mt-0.5 leading-snug" style={{ color: 'var(--text-on-cream-secondary)' }}>
                      {p.description}
                    </p>
                    {p.priceHint && (
                      <p className="text-[11px] font-semibold mt-1" style={{ color: 'var(--text-on-cream-bronze)' }}>
                        {p.priceHint}
                      </p>
                    )}
                  </div>
                  {p.shopUrl && (
                    <a
                      href={p.shopUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tap-scale shrink-0 p-2.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent-gold)', color: 'var(--text-on-gold)' }}
                      aria-label="Zum Shop"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Filter Vaul Sheet */}
      <Drawer.Root open={filterOpen} onOpenChange={setFilterOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Drawer.Content
            className="fixed bottom-0 left-1/2 -translate-x-1/2 z-50 w-full max-w-[430px] rounded-t-[26px] p-4 space-y-4 outline-none"
            style={{
              backgroundColor: 'var(--bg-burgundy)',
              borderTop: '1px solid var(--border-gold-hairline)',
              paddingBottom: 'max(20px, var(--safe-bottom))',
            }}
          >
            <div className="mx-auto w-11 h-1.5 rounded-full bg-[#D9C2C7]/40" />
            <div className="flex items-center justify-between">
              <Drawer.Title className="font-display text-[22px]">Filter & Ansicht</Drawer.Title>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="w-8 h-8 rounded-full surface-satin flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-[12px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                Saison
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(['Alle', 'Frühling', 'Sommer', 'Herbst', 'Winter'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSeasonFilter(s)}
                    className="px-3 py-1.5 rounded-full text-[12px] font-semibold border"
                    style={{
                      backgroundColor: seasonFilter === s ? 'var(--accent-gold)' : 'var(--bg-satin)',
                      color: seasonFilter === s ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                      borderColor: 'var(--border-gold-hairline)',
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {[
                {
                  label: 'Nur Teile in der Wäsche',
                  checked: onlyLaundry,
                  toggle: () => setOnlyLaundry((v) => !v),
                },
                {
                  label: 'Über 30 Tage nicht getragen',
                  checked: onlyLongUnworn,
                  toggle: () => setOnlyLongUnworn((v) => !v),
                },
                {
                  label: 'Marke & Größe auf Kacheln zeigen',
                  checked: profile.showGridBadges,
                  toggle: () => updateProfile({ showGridBadges: !profile.showGridBadges }),
                },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={opt.toggle}
                  className="w-full surface-satin rounded-2xl px-3.5 py-3 flex items-center justify-between text-[13px]"
                >
                  <span>{opt.label}</span>
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center"
                    style={{
                      backgroundColor: opt.checked ? 'var(--accent-gold)' : '#3A0B14',
                      color: 'var(--text-on-gold)',
                    }}
                  >
                    {opt.checked && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setFilterOpen(false)}
              className="btn-gold w-full py-3.5 rounded-full text-[14px]"
            >
              Fertig
            </button>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Long-Press Context Menu Sheet */}
      <Drawer.Root open={Boolean(contextItem)} onOpenChange={(o) => !o && setContextItem(null)}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Drawer.Content
            className="fixed bottom-0 left-1/2 -translate-x-1/2 z-50 w-full max-w-[430px] rounded-t-[26px] p-4 space-y-2.5 outline-none"
            style={{
              backgroundColor: 'var(--bg-burgundy)',
              borderTop: '1px solid var(--border-gold-hairline)',
              paddingBottom: 'max(18px, var(--safe-bottom))',
            }}
          >
            <div className="mx-auto w-11 h-1.5 rounded-full bg-[#D9C2C7]/40 mb-1" />
            <Drawer.Title className="font-display text-[20px] px-1">
              {contextItem?.name}
            </Drawer.Title>

            {contextItem && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = contextItem;
                    setContextItem(null);
                    styleWithItem(target, 'stylist');
                  }}
                  className="w-full surface-satin rounded-2xl px-4 py-3.5 text-left text-[14px] font-medium flex items-center gap-3"
                >
                  <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                  Look damit stylen
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await markItemWornToday(contextItem);
                    setContextItem(null);
                  }}
                  className="w-full surface-satin rounded-2xl px-4 py-3.5 text-left text-[14px] font-medium flex items-center gap-3"
                >
                  <Check className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                  Heute getragen
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const nextStatus = contextItem.status === 'laundry' ? 'available' : 'laundry';
                    await updateWardrobeItem(contextItem.id, { status: nextStatus });
                    showToast(
                      nextStatus === 'laundry' ? 'In der Wäsche' : 'Zurück im Schrank'
                    );
                    setContextItem(null);
                  }}
                  className="w-full surface-satin rounded-2xl px-4 py-3.5 text-left text-[14px] font-medium flex items-center gap-3"
                >
                  <Shirt className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                  {contextItem.status === 'laundry' ? 'Wieder frisch' : 'In die Wäsche'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteWardrobeItem(contextItem.id);
                    setContextItem(null);
                  }}
                  className="w-full surface-satin rounded-2xl px-4 py-3.5 text-left text-[14px] font-medium flex items-center gap-3"
                  style={{ color: 'var(--state-danger)' }}
                >
                  <Trash2 className="w-4 h-4" />
                  Entfernen
                </button>
              </div>
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Import Sheet */}
      <ImportSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        defaultMode={importDefaultMode}
      />
    </div>
  );
};
