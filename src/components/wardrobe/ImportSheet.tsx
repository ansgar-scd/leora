import React, { useEffect, useRef, useState } from 'react';
import { Drawer } from 'vaul';
import {
  Camera,
  ImagePlus,
  Link2,
  Sparkles,
  X,
  Check,
  AlertTriangle,
  Plus,
  Search,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import { compressToWebP, fileToDataUrl, prepareImageForVton } from '../../services/imagePipeline';
import { extractDominantGarmentColor } from '../../services/color';
import {
  classifyFlatlayPhotoAI,
  importShopUrlMetadata,
  requestItemEnrichAI,
  requestPerfumeEnrichAI,
} from '../../services/api';
import { PERFUME_CATALOG_DATABASE } from '../../db/seed';
import { STUDIO_ART } from '../../data/studioArt';
import { useAppStore } from '../../store/useAppStore';
import type {
  ClothingCategory,
  CutTag,
  JewelryCategory,
  MetalStyle,
  Occasion,
  PerfumeItem,
  Season,
  WardrobeItem,
} from '../../types/wardrobe';

const CLOTHING_CATEGORIES: ClothingCategory[] = [
  'Oberteile',
  'Hosen & Röcke',
  'Kleider',
  'Mäntel & Jacken',
  'Schuhe',
];

const JEWELRY_CATEGORIES: JewelryCategory[] = [
  'Ketten',
  'Ohrringe',
  'Ringe & Armbänder',
  'Uhren',
  'Taschen',
  'Gürtel',
];

const FASHION_COLORS: { name: string; swatch: string }[] = [
  { name: 'Schwarz', swatch: '#1A181B' },
  { name: 'Creme', swatch: '#F2EAD9' },
  { name: 'Weiß', swatch: '#FAF8F5' },
  { name: 'Weinrot', swatch: '#5E1122' },
  { name: 'Camel', swatch: '#C29B6F' },
  { name: 'Beige', swatch: '#D8C5AA' },
  { name: 'Gold', swatch: '#D4AF37' },
  { name: 'Silber', swatch: '#C4C7CC' },
  { name: 'Oliv', swatch: '#5B6244' },
  { name: 'Navy', swatch: '#1E2942' },
  { name: 'Grau', swatch: '#7A787D' },
  { name: 'Braun', swatch: '#63412C' },
  { name: 'Rosé', swatch: '#D8A3A9' },
];

const CUT_TAGS: CutTag[] = [
  'Körperbetont',
  'Lässig',
  'Rückenfrei',
  'Dekolleté-Fokus',
  'Tailliert',
  'Oversized',
  'Warm / Layering',
];

const SEASONS: Season[] = ['Frühling', 'Sommer', 'Herbst', 'Winter'];

const OCCASIONS: Occasion[] = [
  'Alltag',
  'Arbeit',
  'Date Night',
  'Geburtstag',
  'Event',
  'Freizeit',
  'Wochenende',
];

const METAL_STYLES: MetalStyle[] = [
  'Gelbgold',
  'Silber',
  'Roségold',
  'Perlen',
  'Statement',
  'Alltag',
];

type ImportMode = 'menu' | 'flatlay' | 'link' | 'perfume';

interface ImportSheetProps {
  open: boolean;
  onClose: () => void;
  defaultMode?: ImportMode;
}

export const ImportSheet: React.FC<ImportSheetProps> = ({
  open,
  onClose,
  defaultMode = 'menu',
}) => {
  const { addWardrobeItem, addPerfume, profile, setFloatingTask, showToast } = useAppStore();
  const [mode, setMode] = useState<ImportMode>(defaultMode);

  // Flatlay-Upload State (1 Produkt pro Bild, ohne Ausschneiden & ohne Bildgenerierung, aber mit Auto-Zuordnung)
  const [flatlayImage, setFlatlayImage] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const [classifyAttempt, setClassifyAttempt] = useState(1);
  const [lastFileName, setLastFileName] = useState<string | undefined>(undefined);
  const [autoClassified, setAutoClassified] = useState(false);
  const [classifyHint, setClassifyHint] = useState<string | null>(null);
  const [showManualFields, setShowManualFields] = useState(false);

  const [section, setSection] = useState<'clothing' | 'jewelry'>('clothing');
  const [category, setCategory] = useState<ClothingCategory | JewelryCategory>('Oberteile');
  const [itemName, setItemName] = useState('');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState(profile.clothingSize || 'S');
  const [colorName, setColorName] = useState('Schwarz');
  const [colorSwatch, setColorSwatch] = useState('#1A181B');
  const [material, setMaterial] = useState('');
  const [metalStyle, setMetalStyle] = useState<MetalStyle>('Gelbgold');
  const [selectedCuts, setSelectedCuts] = useState<CutTag[]>([]);
  const [selectedSeasons, setSelectedSeasons] = useState<Season[]>([
    'Frühling',
    'Sommer',
    'Herbst',
    'Winter',
  ]);
  const [selectedOccasions, setSelectedOccasions] = useState<Occasion[]>(['Alltag']);
  const [savingItem, setSavingItem] = useState(false);

  // Shop-Link State
  const [shopUrl, setShopUrl] = useState('');
  const [clipboardHint, setClipboardHint] = useState<string | null>(null);
  const [linkResult, setLinkResult] = useState<{
    ok: boolean;
    blocked?: boolean;
    title?: string;
    brand?: string;
    image?: string;
    message?: string;
  } | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);

  // Perfume Search State
  const [perfumeQuery, setPerfumeQuery] = useState('');
  const [perfumeBusy, setPerfumeBusy] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const resetFlatlayForm = () => {
    setFlatlayImage(null);
    setClassifying(false);
    setClassifyAttempt(1);
    setLastFileName(undefined);
    setAutoClassified(false);
    setClassifyHint(null);
    setShowManualFields(false);
    setSection('clothing');
    setCategory('Oberteile');
    setItemName('');
    setBrand('');
    setSize(profile.clothingSize || 'S');
    setColorName('Schwarz');
    setColorSwatch('#1A181B');
    setMaterial('');
    setMetalStyle('Gelbgold');
    setSelectedCuts([]);
    setSelectedSeasons(['Frühling', 'Sommer', 'Herbst', 'Winter']);
    setSelectedOccasions(['Alltag']);
  };

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setLinkResult(null);
      resetFlatlayForm();
      if (navigator.clipboard?.readText) {
        navigator.clipboard
          .readText()
          .then((txt) => {
            if (/^https?:\/\/.*(zara|mango|zalando|douglas|massimodutti)/i.test(txt.trim())) {
              setClipboardHint(txt.trim());
            }
          })
          .catch(() => undefined);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultMode]);

  const handleSectionSwitch = (next: 'clothing' | 'jewelry') => {
    setSection(next);
    const defaultCat = next === 'clothing' ? 'Oberteile' : 'Ketten';
    setCategory(defaultCat);
    if (next === 'jewelry') {
      setSize('One Size');
    } else {
      setSize(profile.clothingSize || 'S');
    }
  };

  const handleCategoryPick = (cat: ClothingCategory | JewelryCategory) => {
    setCategory(cat);
    if (cat === 'Schuhe') {
      setSize(profile.shoeSizeRange || '40');
    } else if (section === 'clothing' && size === (profile.shoeSizeRange || '40')) {
      setSize(profile.clothingSize || 'S');
    }
  };

  const runAutoClassifyWithRetries = async (dataUrl: string, fileName?: string) => {
    setClassifying(true);
    setAutoClassified(false);
    setClassifyHint(null);
    setShowManualFields(false);

    const compactForVision = await prepareImageForVton(dataUrl, 504);
    const maxAttempts = 4; // 1 Versuch + 3 Retries

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      setClassifyAttempt(attempt);
      try {
        const { item } = await classifyFlatlayPhotoAI(compactForVision, fileName);

        setSection(item.section);
        setCategory(item.category as ClothingCategory | JewelryCategory);
        setItemName(item.name);
        setBrand(item.brand === 'Eigenes Teil' ? '' : item.brand);
        setSize(
          item.section === 'jewelry'
            ? 'One Size'
            : item.category === 'Schuhe'
              ? profile.shoeSizeRange || '40'
              : profile.clothingSize || 'S'
        );
        setColorName(item.colorName);
        setColorSwatch(item.colorSwatch);
        setMaterial(item.material);
        if (item.metalStyle) {
          setMetalStyle(item.metalStyle as MetalStyle);
        }
        setSelectedCuts((item.cutTags as CutTag[]) || []);
        setSelectedSeasons(
          item.seasons.length > 0 ? (item.seasons as Season[]) : ['Frühling', 'Herbst']
        );
        setSelectedOccasions(
          item.occasions.length > 0 ? (item.occasions as Occasion[]) : ['Alltag']
        );
        setAutoClassified(true);
        setClassifying(false);
        return;
      } catch {
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 700 * attempt));
          continue;
        }
      }
    }

    setClassifying(false);
    setClassifyHint(
      'Automatische Zuordnung war nach 3 Wiederholungen nicht erreichbar — Farbe wurde lokal erkannt.'
    );
    setShowManualFields(true);
  };

  const handleFlatlayFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageBusy(true);
    setAutoClassified(false);
    setClassifyHint(null);
    setShowManualFields(false);
    setLastFileName(file.name);

    try {
      const compressed = await compressToWebP(file);
      const dataUrl = await fileToDataUrl(compressed);
      setFlatlayImage(dataUrl);

      // Sofortige lokale Farberkennung als direkter Startwert
      const detectedColor = await extractDominantGarmentColor(dataUrl);
      setColorName(detectedColor.name);
      setColorSwatch(detectedColor.swatch);
      setImageBusy(false);

      // Automatische Zuordnung aus den sichtbaren Bildinfos (OHNE Bildgenerierung, inkl. 3x Retry)
      await runAutoClassifyWithRetries(dataUrl, file.name);
    } catch {
      setImageBusy(false);
      showToast('Bild konnte nicht geladen werden.');
    } finally {
      e.target.value = '';
    }
  };

  const toggleCut = (cut: CutTag) => {
    setSelectedCuts((prev) =>
      prev.includes(cut) ? prev.filter((c) => c !== cut) : [...prev, cut]
    );
  };

  const toggleSeason = (s: Season) => {
    setSelectedSeasons((prev) => {
      if (prev.includes(s)) {
        return prev.length > 1 ? prev.filter((x) => x !== s) : prev;
      }
      return [...prev, s];
    });
  };

  const toggleOccasion = (occ: Occasion) => {
    setSelectedOccasions((prev) => {
      if (prev.includes(occ)) {
        return prev.length > 1 ? prev.filter((x) => x !== occ) : prev;
      }
      return [...prev, occ];
    });
  };

  const handleSaveManualFlatlay = async (keepOpenForNext: boolean) => {
    if (!flatlayImage) {
      showToast('Bitte zuerst ein Flatlay-Bild auswählen.');
      return;
    }
    const cleanName = itemName.trim() || `${colorName} ${category}`;
    setSavingItem(true);

    try {
      const newItem: WardrobeItem = {
        id: `item-manual-${Date.now()}`,
        section,
        category,
        name: cleanName,
        brand: brand.trim() || 'Eigenes Teil',
        size: size.trim() || (category === 'Schuhe' ? profile.shoeSizeRange : profile.clothingSize || 'S'),
        colorName,
        colorSwatch,
        metalStyle: section === 'jewelry' ? metalStyle : undefined,
        cutTags: selectedCuts,
        material: material.trim() || (section === 'jewelry' ? metalStyle : 'Textil'),
        seasons: selectedSeasons,
        occasions: selectedOccasions,
        status: 'available',
        studioImage: flatlayImage,
        originalImage: flatlayImage,
        wearCount: 0,
        createdAt: new Date().toISOString().slice(0, 10),
      };

      await addWardrobeItem(newItem);
      showToast(`${cleanName} im Schrank gespeichert ✓`);

      if (keepOpenForNext) {
        resetFlatlayForm();
      } else {
        onClose();
      }
    } finally {
      setSavingItem(false);
    }
  };

  const handleShopLinkFetch = async (urlToFetch?: string) => {
    const target = (urlToFetch ?? shopUrl).trim();
    if (!target) return;
    setLinkBusy(true);
    setLinkResult(null);

    try {
      const res = await importShopUrlMetadata(target);
      setLinkResult(res);

      if (res.ok) {
        setFloatingTask({ id: 'link-enrich', label: 'Produktdaten werden übernommen…', progress: 55 });
        let enriched: Awaited<ReturnType<typeof requestItemEnrichAI>> | null = null;
        try {
          enriched = await requestItemEnrichAI({
            title: res.title || 'Shop-Artikel',
            brand: res.brand || 'Online-Shop',
            url: target,
          });
        } catch {
          // Falls Text-KI kurz ausfällt, mit Shop-Metadaten speichern
        }

        await addWardrobeItem({
          id: `item-link-${Date.now()}`,
          section: enriched?.section || 'clothing',
          category: (enriched?.category as ClothingCategory | JewelryCategory) || 'Oberteile',
          name: enriched?.name || res.title || 'Shop-Artikel',
          brand: res.brand || 'Online-Shop',
          size: profile.clothingSize || 'S',
          colorName: enriched?.colorName || 'Schwarz',
          colorSwatch: enriched?.colorSwatch || '#1A181B',
          cutTags: (enriched?.cutTags as CutTag[]) || [],
          material: enriched?.material || 'Textil',
          seasons: (enriched?.seasons as Season[]) || ['Frühling', 'Herbst'],
          occasions: (enriched?.occasions as Occasion[]) || ['Alltag'],
          status: 'available',
          studioImage: res.image || STUDIO_ART.topBlackOffShoulder,
          originalImage: res.image,
          sourceUrl: target,
          wearCount: 0,
          createdAt: new Date().toISOString().slice(0, 10),
        });
        setFloatingTask(null);
        showToast(`${enriched?.name || res.title || 'Artikel'} importiert ✓`);
        onClose();
      }
    } catch (err) {
      setFloatingTask(null);
      setLinkResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Shop-Import fehlgeschlagen.',
      });
    } finally {
      setLinkBusy(false);
    }
  };

  const filteredPerfumes = PERFUME_CATALOG_DATABASE.filter((p) => {
    if (!perfumeQuery.trim()) return true;
    const q = perfumeQuery.toLowerCase();
    return `${p.brand} ${p.name} ${p.family} ${p.baseNotes.join(' ')}`.toLowerCase().includes(q);
  });

  const handleAddPerfumeFromSeed = async (entry: Omit<PerfumeItem, 'id' | 'owned'>) => {
    await addPerfume({
      ...entry,
      id: `perfume-${Date.now()}`,
      owned: true,
    });
    showToast(`${entry.brand} ${entry.name} hinzugefügt ✓`);
    onClose();
  };

  const handleAddCustomPerfume = async () => {
    const query = perfumeQuery.trim();
    if (!query || perfumeBusy) return;
    setPerfumeBusy(true);
    setFloatingTask({ id: 'perfume-ai', label: 'KI analysiert Duftnoten…', progress: 50 });

    try {
      const enriched = await requestPerfumeEnrichAI(query);
      await addPerfume({
        id: `perfume-ai-${Date.now()}`,
        name: enriched.name,
        brand: enriched.brand,
        owned: true,
        family: enriched.family,
        intensity: enriched.intensity,
        topNotes: enriched.topNotes,
        heartNotes: enriched.heartNotes,
        baseNotes: enriched.baseNotes,
        seasons: enriched.seasons as Season[],
        occasions: enriched.occasions as Occasion[],
        image: STUDIO_ART.perfumeMaison,
        description: enriched.description,
      });
      showToast(`${enriched.brand} ${enriched.name} mit KI-Duftprofil gespeichert ✓`);
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'KI-Duftanalyse aktuell nicht erreichbar.'
      );
    } finally {
      setPerfumeBusy(false);
      setFloatingTask(null);
    }
  };

  const activeCategories = section === 'clothing' ? CLOTHING_CATEGORIES : JEWELRY_CATEGORIES;

  return (
    <Drawer.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Drawer.Content
          className="fixed bottom-0 left-1/2 -translate-x-1/2 z-50 w-full max-w-[430px] max-h-[90dvh] rounded-t-[26px] flex flex-col outline-none"
          style={{
            backgroundColor: 'var(--bg-burgundy)',
            borderTop: '1px solid var(--border-gold-hairline)',
            paddingBottom: 'max(18px, var(--safe-bottom))',
          }}
        >
          <div className="mx-auto w-11 h-1.5 rounded-full mt-2.5 mb-2 bg-[#D9C2C7]/40 shrink-0" />

          <div className="px-4 pb-3 flex items-center justify-between shrink-0">
            <div>
              <Drawer.Title className="font-display text-[22px]">
                {mode === 'menu'
                  ? 'Neues Teil hinzufügen'
                  : mode === 'flatlay'
                    ? 'Flatlay hochladen'
                    : mode === 'link'
                      ? 'Über Shop-Link'
                      : 'Parfum hinzufügen'}
              </Drawer.Title>
              <Drawer.Description className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                {mode === 'menu'
                  ? '1 Produkt pro Flatlay-Bild · automatische Einordnung, ohne Bildgenerierung'
                  : mode === 'flatlay'
                    ? 'Originalbild bleibt 1:1 erhalten · wird automatisch aus dem Foto zugeordnet'
                    : mode === 'link'
                      ? 'Produktbild & Details direkt aus dem Shop übernehmen'
                      : 'Aus dem Katalog wählen oder per Name anlegen'}
              </Drawer.Description>
            </div>
            <button
              type="button"
              onClick={mode === 'menu' ? onClose : () => setMode('menu')}
              className="tap-scale w-9 h-9 rounded-full surface-satin flex items-center justify-center"
              aria-label="Schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 overflow-y-auto flex-1 space-y-3 pb-3">
            {/* Hauptmenü der Import-Wege */}
            {mode === 'menu' && (
              <>
                {clipboardHint && (
                  <button
                    type="button"
                    onClick={() => {
                      setShopUrl(clipboardHint);
                      setMode('link');
                    }}
                    className="w-full rounded-2xl p-3 text-left flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--accent-gold)',
                      color: 'var(--text-on-gold)',
                    }}
                  >
                    <div className="min-w-0">
                      <p className="text-[12px] font-bold">Shop-Link kopiert — direkt importieren?</p>
                      <p className="text-[11px] truncate opacity-85">{clipboardHint}</p>
                    </div>
                    <Link2 className="w-4 h-4 shrink-0" />
                  </button>
                )}

                {[
                  {
                    id: 'flatlay' as const,
                    Icon: ImagePlus,
                    title: 'Flatlay hochladen (1 Produkt pro Bild)',
                    desc: 'Foto aus Galerie oder Kamera — Kategorie, Farbe, Material & Saison werden automatisch erkannt, ohne Bildgenerierung.',
                  },
                  {
                    id: 'link' as const,
                    Icon: Link2,
                    title: 'Über Shop-Link',
                    desc: 'Link einfügen — Produktbild & Details werden direkt in deinen Schrank übernommen.',
                  },
                  {
                    id: 'perfume' as const,
                    Icon: Sparkles,
                    title: 'Parfum suchen',
                    desc: 'Aus dem Katalog wählen oder Namen eintippen für passende Duftnoten & Anlässe.',
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className="tap-scale w-full surface-satin rounded-2xl p-4 flex items-start gap-3.5 text-left"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: '#3A0B14', color: 'var(--accent-gold)' }}
                    >
                      <opt.Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[14px] font-semibold" style={{ color: 'var(--text-on-dark-primary)' }}>
                        {opt.title}
                      </p>
                      <p className="text-[12px] mt-0.5 leading-snug" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        {opt.desc}
                      </p>
                    </div>
                  </button>
                ))}
              </>
            )}

            {/* 1. Manueller Flatlay-Upload (1 Produkt pro Bild, ohne Ausschneiden) */}
            {mode === 'flatlay' && (
              <div className="space-y-3.5">
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFlatlayFile}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFlatlayFile}
                  className="hidden"
                />

                {!flatlayImage ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={imageBusy}
                      onClick={() => galleryInputRef.current?.click()}
                      className="tap-scale rounded-2xl p-5 border-2 border-dashed flex flex-col items-center gap-2 text-center"
                      style={{
                        borderColor: 'var(--border-gold-hairline)',
                        backgroundColor: 'var(--bg-satin)',
                      }}
                    >
                      <ImagePlus className="w-7 h-7" style={{ color: 'var(--accent-gold)' }} />
                      <span className="text-[13px] font-semibold">Aus Galerie</span>
                      <span className="text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        Flatlay wählen
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={imageBusy}
                      onClick={() => cameraInputRef.current?.click()}
                      className="tap-scale rounded-2xl p-5 border-2 border-dashed flex flex-col items-center gap-2 text-center"
                      style={{
                        borderColor: 'var(--border-gold-hairline)',
                        backgroundColor: 'var(--bg-satin)',
                      }}
                    >
                      <Camera className="w-7 h-7" style={{ color: 'var(--accent-gold)' }} />
                      <span className="text-[13px] font-semibold">Kamera</span>
                      <span className="text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        1 Teil fotografieren
                      </span>
                    </button>
                  </div>
                ) : (
                  <div
                    className="relative rounded-2xl p-3 flex items-center justify-center"
                    style={{ backgroundColor: 'var(--bg-cream)' }}
                  >
                    <img
                      src={flatlayImage}
                      alt="Flatlay Vorschau"
                      className="w-full max-h-[190px] object-contain mx-auto"
                    />
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="absolute top-2 right-2 px-3 py-1 rounded-full text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'rgba(58, 11, 20, 0.88)',
                        color: 'var(--text-on-dark-primary)',
                      }}
                    >
                      Bild ändern
                    </button>
                  </div>
                )}

                {imageBusy && (
                  <div className="surface-satin rounded-2xl p-3 flex items-center gap-2 text-[12px]">
                    <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent-gold)' }} />
                    <span>Flatlay wird vorbereitet…</span>
                  </div>
                )}

                {classifying && (
                  <div className="surface-satin rounded-2xl p-3.5 flex items-center gap-2.5 text-[12px]">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: 'var(--accent-gold)' }} />
                    <span>
                      Ordnet Kategorie, Farbe, Material & Saison automatisch zu…
                      {classifyAttempt > 1 ? ` (Versuch ${classifyAttempt}/4)` : ''}
                    </span>
                  </div>
                )}

                {classifyHint && !classifying && (
                  <div className="surface-satin rounded-2xl p-3 space-y-2 text-[12px]">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-gold)' }} />
                      <span style={{ color: 'var(--text-on-dark-secondary)' }}>{classifyHint}</span>
                    </div>
                    {flatlayImage && (
                      <button
                        type="button"
                        onClick={() => runAutoClassifyWithRetries(flatlayImage, lastFileName)}
                        className="text-[11px] font-semibold underline"
                        style={{ color: 'var(--accent-gold)' }}
                      >
                        Automatische Zuordnung erneut versuchen
                      </button>
                    )}
                  </div>
                )}

                {flatlayImage && autoClassified && !classifying && (
                  <div className="surface-satin rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider mb-1"
                          style={{ color: 'var(--accent-gold)' }}
                        >
                          <Sparkles className="w-3 h-3" />
                          Automatisch zugeordnet
                        </span>
                        <p className="text-[15px] font-semibold leading-snug truncate">
                          {itemName || `${colorName} ${category}`}
                        </p>
                        <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-on-dark-secondary)' }}>
                          {category} · {material || (section === 'jewelry' ? metalStyle : 'Textil')} · Gr. {size}
                        </p>
                      </div>
                      <span
                        className="w-5 h-5 rounded-full shrink-0 border border-white/25 mt-1"
                        style={{ backgroundColor: colorSwatch }}
                        title={colorName}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#3A0B14]">{colorName}</span>
                      {selectedCuts.slice(0, 2).map((c) => (
                        <span key={c} className="px-2.5 py-0.5 rounded-full bg-[#3A0B14]">
                          {c}
                        </span>
                      ))}
                      <span className="px-2.5 py-0.5 rounded-full bg-[#3A0B14]">
                        {selectedSeasons.join(', ')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowManualFields((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold pt-0.5"
                      style={{ color: 'var(--accent-gold)' }}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      {showManualFields ? 'Details einklappen' : 'Details optional anpassen'}
                    </button>
                  </div>
                )}

                {flatlayImage && !classifying && (!autoClassified || showManualFields) && (
                  <div className="space-y-3.5">
                {/* Bereich: Kleidung vs Schmuck */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full surface-satin">
                  {(
                    [
                      { id: 'clothing', label: 'Kleidung' },
                      { id: 'jewelry', label: 'Schmuck & Accessoires' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSectionSwitch(opt.id)}
                      className="py-2 rounded-full text-[12px] font-semibold transition-colors"
                      style={{
                        backgroundColor: section === opt.id ? 'var(--accent-gold)' : 'transparent',
                        color: section === opt.id ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Kategorie */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Kategorie
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {activeCategories.map((cat) => {
                      const active = category === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleCategoryPick(cat)}
                          className="tap-scale px-3 py-1.5 rounded-full text-[12px] font-medium border"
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
                </div>

                {/* Name */}
                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Bezeichnung
                  </label>
                  <input
                    type="text"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder={
                      section === 'clothing'
                        ? 'z. B. Schwarzes Satin-Top, Creme Wollmantel…'
                        : 'z. B. Goldene Gliederkette, Schwarze Mini-Bag…'
                    }
                    className="w-full px-3.5 py-2.5 rounded-2xl surface-satin text-[13px] text-[#FAF6EE] placeholder:text-[#D9C2C7]/55 outline-none"
                  />
                </div>

                {/* Marke & Größe */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Marke (optional)
                    </label>
                    <input
                      type="text"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      placeholder="z. B. Mango, Zara"
                      className="w-full px-3.5 py-2.5 rounded-2xl surface-satin text-[13px] text-[#FAF6EE] placeholder:text-[#D9C2C7]/55 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Größe
                    </label>
                    <input
                      type="text"
                      value={size}
                      onChange={(e) => setSize(e.target.value)}
                      placeholder="z. B. S, 40"
                      className="w-full px-3.5 py-2.5 rounded-2xl surface-satin text-[13px] text-[#FAF6EE] placeholder:text-[#D9C2C7]/55 outline-none"
                    />
                  </div>
                </div>

                {/* Farbe */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Hauptfarbe
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {FASHION_COLORS.map((c) => {
                      const active = colorName === c.name;
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => {
                            setColorName(c.name);
                            setColorSwatch(c.swatch);
                          }}
                          className="tap-scale inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border"
                          style={{
                            backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                            color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-primary)',
                            borderColor: active ? 'var(--accent-gold)' : 'var(--border-gold-hairline)',
                          }}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-black/25"
                            style={{ backgroundColor: c.swatch }}
                          />
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Material & (bei Schmuck) Metall/Stil */}
                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Material (optional)
                  </label>
                  <input
                    type="text"
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    placeholder="z. B. Satin, Baumwolle, Wolle, Leder…"
                    className="w-full px-3.5 py-2.5 rounded-2xl surface-satin text-[13px] text-[#FAF6EE] placeholder:text-[#D9C2C7]/55 outline-none"
                  />
                </div>

                {section === 'jewelry' && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Metall / Stil
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {METAL_STYLES.map((m) => {
                        const active = metalStyle === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setMetalStyle(m)}
                            className="px-2.5 py-1 rounded-full text-[11px] font-medium border"
                            style={{
                              backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                              color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                              borderColor: 'var(--border-gold-hairline)',
                            }}
                          >
                            {m}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Schnitt / Passform (für Kleidung) */}
                {section === 'clothing' && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Schnitt & Passform (optional)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {CUT_TAGS.map((cut) => {
                        const active = selectedCuts.includes(cut);
                        return (
                          <button
                            key={cut}
                            type="button"
                            onClick={() => toggleCut(cut)}
                            className="px-2.5 py-1 rounded-full text-[11px] font-medium border"
                            style={{
                              backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                              color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                              borderColor: 'var(--border-gold-hairline)',
                            }}
                          >
                            {cut}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Saison */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Saison
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {SEASONS.map((s) => {
                      const active = selectedSeasons.includes(s);
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => toggleSeason(s)}
                          className="px-3 py-1 rounded-full text-[11px] font-medium border"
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

                {/* Anlässe */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Anlässe
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {OCCASIONS.map((occ) => {
                      const active = selectedOccasions.includes(occ);
                      return (
                        <button
                          key={occ}
                          type="button"
                          onClick={() => toggleOccasion(occ)}
                          className="px-2.5 py-1 rounded-full text-[11px] font-medium border"
                          style={{
                            backgroundColor: active ? 'var(--accent-gold)' : 'var(--bg-satin)',
                            color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                            borderColor: 'var(--border-gold-hairline)',
                          }}
                        >
                          {occ}
                        </button>
                      );
                    })}
                  </div>
                </div>
                  </div>
                )}

                {/* Speichern Buttons */}
                {flatlayImage && (
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      disabled={classifying || savingItem}
                      onClick={() => handleSaveManualFlatlay(false)}
                      className="btn-gold w-full py-3.5 rounded-full text-[14px] flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      {savingItem
                        ? 'Wird gespeichert…'
                        : classifying
                          ? 'Wird zugeordnet…'
                          : 'Im Schrank speichern'}
                    </button>
                    <button
                      type="button"
                      disabled={classifying || savingItem}
                      onClick={() => handleSaveManualFlatlay(true)}
                      className="w-full py-2.5 rounded-full text-[12px] font-semibold surface-satin disabled:opacity-45"
                      style={{ color: 'var(--text-on-dark-primary)' }}
                    >
                      Speichern & direkt nächstes Flatlay hochladen
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 2. Über Shop-Link */}
            {mode === 'link' && (
              <div className="space-y-3">
                <input
                  type="url"
                  value={shopUrl}
                  onChange={(e) => setShopUrl(e.target.value)}
                  placeholder="https://shop.mango.com/de/..."
                  className="w-full px-4 py-3 rounded-2xl surface-satin text-[#FAF6EE] placeholder:text-[#D9C2C7]/60 outline-none"
                />
                <button
                  type="button"
                  disabled={linkBusy || !shopUrl.trim()}
                  onClick={() => handleShopLinkFetch()}
                  className="btn-gold w-full py-3.5 rounded-full text-[14px] disabled:opacity-50"
                >
                  {linkBusy ? 'Produkt wird importiert…' : 'Teil importieren'}
                </button>

                {linkResult && !linkResult.ok && (
                  <div className="surface-satin rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-gold)' }} />
                      <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-on-dark-primary)' }}>
                        {linkResult.message}
                      </p>
                    </div>
                    {linkResult.blocked && (
                      <button
                        type="button"
                        onClick={() => setMode('flatlay')}
                        className="btn-gold w-full py-2.5 rounded-full text-[13px]"
                      >
                        Manuell als Flatlay hochladen
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 3. Parfum hinzufügen */}
            {mode === 'perfume' && (
              <div className="space-y-3">
                <div className="relative">
                  <Search
                    className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-on-dark-secondary)' }}
                  />
                  <input
                    type="text"
                    value={perfumeQuery}
                    onChange={(e) => setPerfumeQuery(e.target.value)}
                    placeholder="z. B. Black Opium, Burberry Goddess, Dior…"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl surface-satin text-[#FAF6EE] placeholder:text-[#D9C2C7]/60 outline-none"
                  />
                </div>

                <div className="space-y-2">
                  {filteredPerfumes.map((p) => (
                    <button
                      key={`${p.brand}-${p.name}`}
                      type="button"
                      onClick={() => handleAddPerfumeFromSeed(p)}
                      className="tap-scale w-full rounded-2xl p-3 flex items-center gap-3 text-left"
                      style={{ backgroundColor: 'var(--bg-cream)' }}
                    >
                      <img src={p.image} alt={p.name} className="w-11 h-14 object-contain shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-display text-[15px] leading-tight" style={{ color: 'var(--text-on-cream-primary)' }}>
                          {p.brand} · {p.name}
                        </p>
                        <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-on-cream-secondary)' }}>
                          {p.topNotes[0]} · {p.heartNotes[0]} · {p.baseNotes[0]}
                        </p>
                      </div>
                      <Plus className="w-4 h-4 shrink-0" style={{ color: 'var(--text-on-cream-bronze)' }} />
                    </button>
                  ))}

                  {perfumeQuery.trim().length > 2 && (
                    <button
                      type="button"
                      disabled={perfumeBusy}
                      onClick={handleAddCustomPerfume}
                      className="tap-scale w-full surface-satin rounded-2xl p-3.5 text-left flex items-center justify-between disabled:opacity-60"
                    >
                      <div>
                        <p className="text-[13px] font-semibold">
                          „{perfumeQuery.trim()}“ mit KI-Duftprofil hinzufügen
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                          KI ergänzt automatisch Kopf-, Herz- & Basisnoten
                        </p>
                      </div>
                      {perfumeBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent-gold)' }} />
                      ) : (
                        <Plus className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
