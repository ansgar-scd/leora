import React, { useEffect, useRef, useState } from 'react';
import { Drawer } from 'vaul';
import {
  Camera,
  Scan,
  Link2,
  Sparkles,
  X,
  Check,
  AlertTriangle,
  Plus,
  Search,
  Loader2,
} from 'lucide-react';
import {
  compressToWebP,
  fileToDataUrl,
  trimDeadBorders,
  stripFlatlayBackground,
} from '../../services/imagePipeline';
import {
  analyzeWardrobePhotoAI,
  generateGarmentFlatlayAI,
  importShopUrlMetadata,
  requestItemEnrichAI,
  requestPerfumeEnrichAI,
  type DetectedWardrobeItemDTO,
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

interface ImportSheetProps {
  open: boolean;
  onClose: () => void;
  defaultMode?: 'menu' | 'scan' | 'camera' | 'link' | 'perfume';
}

export const ImportSheet: React.FC<ImportSheetProps> = ({
  open,
  onClose,
  defaultMode = 'menu',
}) => {
  const { addWardrobeItem, addPerfume, profile, setFloatingTask, showToast } = useAppStore();
  const [mode, setMode] = useState<'menu' | 'scan' | 'camera' | 'link' | 'perfume'>(defaultMode);

  // KI Foto-Scan State (ohne manuelles Ausschneiden!)
  const [scanPreview, setScanPreview] = useState<string | null>(null);
  const [detectedItems, setDetectedItems] = useState<DetectedWardrobeItemDTO[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [scanBusy, setScanBusy] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [savingFlatlays, setSavingFlatlays] = useState(false);

  // KI Serien-Kamera State
  const [burstSavedCount, setBurstSavedCount] = useState(0);
  const [burstBusy, setBurstBusy] = useState(false);
  const [burstError, setBurstError] = useState<string | null>(null);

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

  const scanInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setLinkResult(null);
      setScanPreview(null);
      setDetectedItems([]);
      setSelectedIndices(new Set());
      setScanError(null);
      setBurstError(null);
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
  }, [open, defaultMode]);

  const buildWardrobeItemFromDetected = (
    det: DetectedWardrobeItemDTO,
    flatlayDataUrl: string,
    originalImage: string,
    idx: number
  ): WardrobeItem => ({
    id: `item-ai-${Date.now()}-${idx}`,
    section: det.section,
    category: det.category as ClothingCategory | JewelryCategory,
    name: det.name,
    brand: det.brand || 'KI erkannt',
    size: det.category === 'Schuhe' ? profile.shoeSizeRange : profile.clothingSize || 'S',
    colorName: det.colorName,
    colorSwatch: det.colorSwatch,
    metalStyle: det.metalStyle as MetalStyle | undefined,
    cutTags: det.cutTags as CutTag[],
    material: det.material,
    seasons: det.seasons as Season[],
    occasions: det.occasions as Occasion[],
    status: 'available',
    studioImage: flatlayDataUrl,
    originalImage,
    wearCount: 0,
    createdAt: new Date().toISOString().slice(0, 10),
  });

  const handleScanFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanBusy(true);
    setScanError(null);
    setDetectedItems([]);
    setSelectedIndices(new Set());
    setFloatingTask({ id: 'scan-detect', label: 'KI erkennt alle Teile auf dem Foto…', progress: 35 });

    try {
      const compressed = await compressToWebP(file);
      const dataUrl = await trimDeadBorders(await fileToDataUrl(compressed));
      setScanPreview(dataUrl);

      const { items } = await analyzeWardrobePhotoAI(dataUrl);
      if (items.length === 0) {
        setScanError(
          'Die KI hat auf diesem Foto kein eindeutiges Kleidungsstück erkannt. Bitte wähle ein klareres Foto.'
        );
      } else {
        setDetectedItems(items);
        setSelectedIndices(new Set(items.map((_, idx) => idx)));
      }
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : 'KI-Fotoanalyse aktuell nicht erreichbar. Bitte kurz erneut versuchen.'
      );
    } finally {
      setScanBusy(false);
      setFloatingTask(null);
      e.target.value = '';
    }
  };

  const toggleDetectedIndex = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleSaveDetectedAsFlatlays = async () => {
    if (!scanPreview || selectedIndices.size === 0) return;
    const chosen = detectedItems.filter((_, idx) => selectedIndices.has(idx));
    setSavingFlatlays(true);
    setScanError(null);

    try {
      for (let i = 0; i < chosen.length; i++) {
        const det = chosen[i];
        setFloatingTask({
          id: `flatlay-${i}`,
          label: `KI-Flatlay ${i + 1}/${chosen.length}: ${det.name}…`,
          progress: Math.round(((i + 0.35) / chosen.length) * 100),
        });

        const { imageDataUrl: rawFlatlay } = await generateGarmentFlatlayAI(det.flatlayPrompt, {
          imageDataUrl: scanPreview,
          itemName: det.name,
          colorName: det.colorName,
          material: det.material,
        });
        setFloatingTask({
          id: `flatlay-${i}`,
          label: `Hintergrund wird entfernt (${i + 1}/${chosen.length})…`,
          progress: Math.round(((i + 0.8) / chosen.length) * 100),
        });
        const transparentFlatlay = await stripFlatlayBackground(rawFlatlay);

        const newItem = buildWardrobeItemFromDetected(det, transparentFlatlay, scanPreview, i);
        await addWardrobeItem(newItem);
      }

      setFloatingTask({
        id: 'scan-done',
        label: `${chosen.length} KI-Flatlay(s) gespeichert ✓`,
        tone: 'success',
      });
      setTimeout(() => setFloatingTask(null), 2600);
      showToast(`${chosen.length} Teil(e) als Studio-Flatlay gespeichert ✓`);
      onClose();
    } catch (err) {
      setFloatingTask(null);
      setScanError(
        err instanceof Error
          ? err.message
          : 'Flatlay-Erstellung fehlgeschlagen. Bitte erneut versuchen.'
      );
    } finally {
      setSavingFlatlays(false);
    }
  };

  const handleCameraBurst = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setBurstBusy(true);
    setBurstError(null);

    let totalAdded = 0;

    try {
      for (let fIdx = 0; fIdx < files.length; fIdx++) {
        setFloatingTask({
          id: `burst-analyze-${fIdx}`,
          label: `Foto ${fIdx + 1}/${files.length}: KI erkennt Teile…`,
          progress: Math.round(((fIdx + 0.2) / files.length) * 100),
        });

        const compressed = await compressToWebP(files[fIdx]);
        const originalDataUrl = await trimDeadBorders(await fileToDataUrl(compressed));
        const { items: detected } = await analyzeWardrobePhotoAI(originalDataUrl);

        for (let i = 0; i < detected.length; i++) {
          const det = detected[i];
          setFloatingTask({
            id: `burst-flatlay-${fIdx}-${i}`,
            label: `Flatlay ${i + 1}/${detected.length}: ${det.name}…`,
            progress: Math.round(((fIdx + (i + 0.7) / Math.max(1, detected.length)) / files.length) * 100),
          });
          const { imageDataUrl: rawFlatlay } = await generateGarmentFlatlayAI(det.flatlayPrompt, {
            imageDataUrl: originalDataUrl,
            itemName: det.name,
          colorName: det.colorName,
          material: det.material,
          });
          const transparentFlatlay = await stripFlatlayBackground(rawFlatlay);
          const newItem = buildWardrobeItemFromDetected(det, transparentFlatlay, originalDataUrl, totalAdded);
          await addWardrobeItem(newItem);
          totalAdded++;
        }
      }

      if (totalAdded === 0) {
        setBurstError('Die KI konnte auf den Fotos keine eindeutigen Kleidungsstücke erkennen.');
        setFloatingTask(null);
      } else {
        setBurstSavedCount((c) => c + totalAdded);
        setFloatingTask({
          id: 'burst-done',
          label: `${totalAdded} KI-Flatlay(s) direkt gespeichert ✓`,
          tone: 'success',
        });
        setTimeout(() => setFloatingTask(null), 2600);
        showToast(`${totalAdded} Teil(e) erkannt & als Flatlay gespeichert ✓`);
      }
    } catch (err) {
      setFloatingTask(null);
      setBurstError(
        err instanceof Error ? err.message : 'KI-Fotoanalyse fehlgeschlagen. Bitte erneut versuchen.'
      );
    } finally {
      setBurstBusy(false);
      e.target.value = '';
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
        setFloatingTask({ id: 'link-enrich', label: 'KI klassifiziert & erstellt Flatlay…', progress: 45 });
        const enriched = await requestItemEnrichAI({
          title: res.title || 'Shop-Artikel',
          brand: res.brand || 'Online-Shop',
          url: target,
        });

        let studioImage = res.image || '';
        try {
          const { imageDataUrl: rawFlatlay } = await generateGarmentFlatlayAI(enriched.flatlayPrompt, {
            imageUrl: res.image || undefined,
            itemName: res.title || undefined,
          });
          studioImage = await stripFlatlayBackground(rawFlatlay);
        } catch {
          // Falls Flatlay-Gen kurz nicht erreichbar ist, echtes OpenGraph-Bild nutzen
        }

        await addWardrobeItem({
          id: `item-link-${Date.now()}`,
          section: enriched.section,
          category: enriched.category as ClothingCategory | JewelryCategory,
          name: enriched.name,
          brand: res.brand || 'Online-Shop',
          size: profile.clothingSize || 'S',
          colorName: enriched.colorName,
          colorSwatch: enriched.colorSwatch,
          cutTags: enriched.cutTags as CutTag[],
          material: enriched.material,
          seasons: enriched.seasons as Season[],
          occasions: enriched.occasions as Occasion[],
          status: 'available',
          studioImage: studioImage || STUDIO_ART.topBlackOffShoulder,
          originalImage: res.image,
          sourceUrl: target,
          wearCount: 0,
          createdAt: new Date().toISOString().slice(0, 10),
        });
        setFloatingTask(null);
        showToast(`${enriched.name} als Flatlay importiert ✓`);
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

  return (
    <Drawer.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Drawer.Content
          className="fixed bottom-0 left-1/2 -translate-x-1/2 z-50 w-full max-w-[430px] max-h-[88dvh] rounded-t-[26px] flex flex-col outline-none"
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
                  : mode === 'scan'
                    ? 'KI-Foto-Scan'
                    : mode === 'camera'
                      ? 'KI-Serien-Kamera'
                      : mode === 'link'
                        ? 'Über Shop-Link'
                        : 'Parfum hinzufügen'}
              </Drawer.Title>
              <Drawer.Description className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                {mode === 'menu'
                  ? 'Kein Ausschneiden nötig — KI erkennt jedes Teil als perfektes Flatlay'
                  : 'Reine KI-Erkennung · Freigestelltes Studio-Flatlay ohne Hintergrund'}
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

          <div className="px-4 overflow-y-auto flex-1 space-y-3 pb-2">
            {/* Hauptmenü der 4 Import-Wege */}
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
                    id: 'scan' as const,
                    Icon: Scan,
                    title: 'KI-Foto-Scan (Selfies, Outfits & Schrank)',
                    desc: 'Erkennt automatisch alle sichtbaren Teile auf einem Bild (egal wie viele) und erstellt perfekte Flatlays ohne Hintergrund.',
                  },
                  {
                    id: 'camera' as const,
                    Icon: Camera,
                    title: 'KI-Serien-Kamera',
                    desc: 'Einfach drauflos fotografieren — ohne Ausschneiden erkennt die KI alle Teile und speichert sie direkt als Studio-Flatlay.',
                  },
                  {
                    id: 'link' as const,
                    Icon: Link2,
                    title: 'Über Shop-Link',
                    desc: 'Link einfügen — KI klassifiziert Farbe, Schnitt & Material und erstellt das Flatlay.',
                  },
                  {
                    id: 'perfume' as const,
                    Icon: Sparkles,
                    title: 'Parfum suchen',
                    desc: 'Namen eintippen — KI ergänzt echte Duftnoten, Intensität & passende Anlässe.',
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

            {/* 1. KI-Foto-Scan (OHNE manuelles Ausschneiden!) */}
            {mode === 'scan' && (
              <div className="space-y-3">
                <input
                  ref={scanInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleScanFile}
                  className="hidden"
                />

                {!scanPreview ? (
                  <button
                    type="button"
                    onClick={() => scanInputRef.current?.click()}
                    className="tap-scale w-full rounded-2xl p-8 border-2 border-dashed flex flex-col items-center gap-2 text-center"
                    style={{
                      borderColor: 'var(--border-gold-hairline)',
                      backgroundColor: 'var(--bg-satin)',
                    }}
                  >
                    <Scan className="w-8 h-8" style={{ color: 'var(--accent-gold)' }} />
                    <p className="text-[14px] font-semibold">Foto oder Screenshot auswählen</p>
                    <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Egal ob 1 Teil oder ein ganzes Outfit: Die KI erkennt alles automatisch und erstellt perfekte Flatlays ohne Hintergrund.
                    </p>
                  </button>
                ) : (
                  <>
                    <div className="relative rounded-2xl overflow-hidden bg-black/30">
                      <img
                        src={scanPreview}
                        alt="Analysiertes Foto"
                        className="w-full max-h-[210px] object-contain mx-auto"
                      />
                      <button
                        type="button"
                        onClick={() => scanInputRef.current?.click()}
                        className="absolute top-2 right-2 px-3 py-1 rounded-full text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'rgba(58, 11, 20, 0.88)',
                          color: 'var(--text-on-dark-primary)',
                        }}
                      >
                        Anderes Foto
                      </button>
                    </div>

                    {scanBusy && (
                      <div className="surface-satin rounded-2xl p-4 flex items-center gap-3 text-[13px]">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: 'var(--accent-gold)' }} />
                        <span>KI erkennt alle Kleidungsstücke, Schuhe & Accessoires auf deinem Foto…</span>
                      </div>
                    )}

                    {scanError && (
                      <div className="surface-satin rounded-2xl p-3.5 flex items-start gap-2 text-[12px]">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-gold)' }} />
                        <span>{scanError}</span>
                      </div>
                    )}

                    {detectedItems.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
                            {detectedItems.length} Teil(e) von KI erkannt
                          </span>
                          <span className="text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                            Tippen zum Ab-/Auswählen
                          </span>
                        </div>

                        {detectedItems.map((det, idx) => {
                          const active = selectedIndices.has(idx);
                          return (
                            <button
                              key={`${det.name}-${idx}`}
                              type="button"
                              onClick={() => toggleDetectedIndex(idx)}
                              className="tap-scale w-full rounded-2xl p-3 flex items-center gap-3 text-left transition-all"
                              style={{
                                backgroundColor: 'var(--bg-satin)',
                                border: active
                                  ? '1.5px solid var(--accent-gold)'
                                  : '1px solid var(--border-gold-hairline)',
                                opacity: active ? 1 : 0.55,
                              }}
                            >
                              <span
                                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: active ? 'var(--accent-gold)' : '#3A0B14',
                                  color: 'var(--text-on-gold)',
                                }}
                              >
                                {active && <Check className="w-3.5 h-3.5" />}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-[13px] font-semibold truncate">{det.name}</p>
                                <p className="text-[11px] truncate" style={{ color: 'var(--text-on-dark-secondary)' }}>
                                  {det.category} · {det.material} · {det.colorName}
                                </p>
                              </div>
                              <span
                                className="w-4 h-4 rounded-full shrink-0 border border-white/25"
                                style={{ backgroundColor: det.colorSwatch }}
                              />
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          disabled={savingFlatlays || selectedIndices.size === 0}
                          onClick={handleSaveDetectedAsFlatlays}
                          className="btn-gold w-full py-3.5 rounded-full text-[14px] flex items-center justify-center gap-2 disabled:opacity-55"
                        >
                          {savingFlatlays ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              KI erstellt Flatlays ohne Hintergrund…
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-4 h-4" />
                              {selectedIndices.size} Teil(e) als Studio-Flatlay speichern
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 2. KI-Serien-Kamera (ohne manuelles Ausschneiden, Multi-Item je Foto) */}
            {mode === 'camera' && (
              <div className="space-y-3 text-center">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  onChange={handleCameraBurst}
                  className="hidden"
                />
                <div className="surface-satin rounded-2xl p-6 space-y-3">
                  <Camera className="w-10 h-10 mx-auto" style={{ color: 'var(--accent-gold)' }} />
                  <p className="text-[14px] font-semibold">Schnelle KI-Kleiderschrank-Fotos</p>
                  <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Kein Zuschneiden nötig: Fotografiere einzelne Teile oder gleich mehrere auf einmal — die KI erkennt jedes Stück einzeln und speichert es als freigestelltes Studio-Flatlay ohne Hintergrund.
                  </p>
                  {burstBusy && (
                    <p className="text-[12px] inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--accent-gold)' }}>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      KI analysiert & erstellt Studio-Flatlays…
                    </p>
                  )}
                  {burstSavedCount > 0 && !burstBusy && (
                    <p className="text-[12px] font-semibold" style={{ color: 'var(--accent-gold)' }}>
                      Gerade als Flatlay gespeichert: {burstSavedCount} Teil(e) ✓
                    </p>
                  )}
                  {burstError && (
                    <p className="text-[12px] text-[#F2B8B5]">{burstError}</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={burstBusy}
                  onClick={() => cameraInputRef.current?.click()}
                  className="btn-gold w-full py-3.5 rounded-full text-[14px] disabled:opacity-55"
                >
                  {burstBusy ? 'Wird verarbeitet…' : 'Kamera öffnen'}
                </button>
              </div>
            )}

            {/* 3. Über Shop-Link */}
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
                  {linkBusy ? 'KI analysiert & erstellt Flatlay…' : 'Teil importieren'}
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
                        onClick={() => setMode('scan')}
                        className="btn-gold w-full py-2.5 rounded-full text-[13px]"
                      >
                        Zum KI-Foto-Scan wechseln
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4. Parfum hinzufügen */}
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
                          {perfumeBusy
                            ? 'KI ermittelt Duftnoten…'
                            : `„${perfumeQuery.trim()}“ per KI analysieren & speichern`}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                          Duftfamilie, Kopf-/Herz-/Basisnoten & Anlässe via KI
                        </p>
                      </div>
                      {perfumeBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent-gold)' }} />
                      ) : (
                        <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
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
