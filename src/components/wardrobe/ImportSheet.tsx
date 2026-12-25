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
} from 'lucide-react';
import {
  compressToWebP,
  cropImageByBBox,
  fileToDataUrl,
  removeBackgroundSequentially,
  type NormalizedBBox,
} from '../../services/imagePipeline';
import { detectItemsInPhoto, importShopUrlMetadata } from '../../services/api';
import { PERFUME_CATALOG_DATABASE } from '../../db/seed';
import { STUDIO_ART } from '../../data/studioArt';
import { useAppStore } from '../../store/useAppStore';
import type { ClothingCategory, PerfumeItem, WardrobeItem } from '../../types/wardrobe';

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
  const { addWardrobeItem, addPerfume, setFloatingTask, showToast } = useAppStore();
  const [mode, setMode] = useState<'menu' | 'scan' | 'camera' | 'link' | 'perfume'>(defaultMode);

  // Smart Scan State
  const [scanPreview, setScanPreview] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<NormalizedBBox[]>([]);
  const [selectedBoxIdx, setSelectedBoxIdx] = useState(0);
  const [scanBusy, setScanBusy] = useState(false);

  // Camera Burst State
  const [burstCount, setBurstCount] = useState(0);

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

  const scanInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setLinkResult(null);
      setScanPreview(null);
      setBoxes([]);
      // Prüft Zwischenablage auf kopierte Shop-Links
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

  const handleScanFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanBusy(true);
    setFloatingTask({ id: 'scan-detect', label: 'Foto wird analysiert…', progress: 25 });
    try {
      const compressed = await compressToWebP(file);
      const dataUrl = await fileToDataUrl(compressed);
      setScanPreview(dataUrl);
      const detected = await detectItemsInPhoto(dataUrl);
      setBoxes(detected);
      setSelectedBoxIdx(0);
    } finally {
      setScanBusy(false);
      setFloatingTask(null);
    }
  };

  const adjustBox = (field: 'left' | 'top' | 'right' | 'bottom', delta: number) => {
    setBoxes((prev) =>
      prev.map((b, idx) => {
        if (idx !== selectedBoxIdx) return b;
        const val = Math.max(0, Math.min(1000, b[field] + delta));
        return { ...b, [field]: val };
      })
    );
  };

  const handleImportDetectedBoxes = async () => {
    if (!scanPreview || boxes.length === 0) return;
    setScanBusy(true);
    try {
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        setFloatingTask({
          id: `crop-${i}`,
          label: `Stelle Teil ${i + 1}/${boxes.length} lokal frei…`,
          progress: Math.round(((i + 0.3) / boxes.length) * 100),
        });
        const croppedBlob = await cropImageByBBox(scanPreview, box);
        const { studioDataUrl, colorName, colorSwatch } = await removeBackgroundSequentially(
          croppedBlob,
          (pct) =>
            setFloatingTask({
              id: `crop-${i}`,
              label: `Freistellung Teil ${i + 1}/${boxes.length}…`,
              progress: Math.round(((i + pct / 100) / boxes.length) * 100),
            })
        );

        const newItem: WardrobeItem = {
          id: `item-scan-${Date.now()}-${i}`,
          section: 'clothing',
          category: (box.category as ClothingCategory) || 'Oberteile',
          name: box.label || 'Gescanntes Teil',
          brand: 'Neu gescannt',
          size: 'S',
          colorName,
          colorSwatch,
          cutTags: ['Tailliert'],
          material: 'Automatisch erkannt',
          seasons: ['Herbst', 'Winter', 'Frühling'],
          occasions: ['Alltag', 'Date Night'],
          status: 'available',
          studioImage: studioDataUrl,
          originalImage: scanPreview,
          wearCount: 0,
          createdAt: new Date().toISOString().slice(0, 10),
        };
        await addWardrobeItem(newItem);
      }

      setFloatingTask({
        id: 'scan-done',
        label: `${boxes.length} Teile in deinen Schrank importiert ✓`,
        tone: 'success',
      });
      setTimeout(() => setFloatingTask(null), 2400);
      onClose();
    } finally {
      setScanBusy(false);
    }
  };

  const handleCameraBurst = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      setFloatingTask({
        id: `burst-${i}`,
        label: `Serien-Import ${i + 1}/${files.length}…`,
        progress: Math.round(((i + 0.5) / files.length) * 100),
      });
      const compressed = await compressToWebP(files[i]);
      const originalDataUrl = await fileToDataUrl(compressed);
      const { studioDataUrl, colorName, colorSwatch } =
        await removeBackgroundSequentially(compressed);

      await addWardrobeItem({
        id: `item-cam-${Date.now()}-${i}`,
        section: 'clothing',
        category: 'Oberteile',
        name: `Foto-Teil #${burstCount + i + 1}`,
        brand: 'Eigenes Foto',
        size: 'S',
        colorName,
        colorSwatch,
        cutTags: [],
        material: 'Aus Kamera-Scan',
        seasons: ['Frühling', 'Herbst', 'Winter'],
        occasions: ['Alltag'],
        status: 'available',
        studioImage: studioDataUrl,
        originalImage: originalDataUrl,
        wearCount: 0,
        createdAt: new Date().toISOString().slice(0, 10),
      });
    }

    setBurstCount((c) => c + files.length);
    setFloatingTask({
      id: 'burst-done',
      label: `${files.length} Foto(s) ohne Unterbrechung gespeichert ✓`,
      tone: 'success',
    });
    setTimeout(() => setFloatingTask(null), 2200);
    e.target.value = '';
  };

  const handleShopLinkFetch = async (urlToFetch?: string) => {
    const target = (urlToFetch ?? shopUrl).trim();
    if (!target) return;
    setLinkBusy(true);
    setLinkResult(null);
    const res = await importShopUrlMetadata(target);
    setLinkResult(res);
    setLinkBusy(false);

    if (res.ok) {
      await addWardrobeItem({
        id: `item-link-${Date.now()}`,
        section: 'clothing',
        category: 'Oberteile',
        name: res.title || 'Shop-Import',
        brand: res.brand || 'Online-Shop',
        size: 'S',
        colorName: 'Schwarz',
        colorSwatch: '#1A181B',
        cutTags: ['Tailliert'],
        material: 'Shop-Import',
        seasons: ['Frühling', 'Herbst', 'Winter'],
        occasions: ['Alltag', 'Date Night'],
        status: 'available',
        studioImage: res.image || STUDIO_ART.topBlackOffShoulder,
        sourceUrl: target,
        wearCount: 0,
        createdAt: new Date().toISOString().slice(0, 10),
      });
      showToast('Teil per Shop-Link importiert ✓');
      onClose();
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
    const name = perfumeQuery.trim();
    if (!name) return;
    await addPerfume({
      id: `perfume-custom-${Date.now()}`,
      name,
      brand: 'Eigener Duft',
      owned: true,
      family: 'Warm-Floral · Individuell',
      intensity: 'Mittel',
      topNotes: ['Bergamotte'],
      heartNotes: ['Weiße Blüten'],
      baseNotes: ['Vanille', 'Moschus'],
      seasons: ['Frühling', 'Herbst', 'Winter'],
      occasions: ['Alltag', 'Date Night'],
      image: STUDIO_ART.perfumeMaison,
      description: 'Per Schnellsuche angelegt und dauerhaft im lokalen Duft-Cache gespeichert.',
    });
    showToast(`${name} zu deinen Parfums hinzugefügt ✓`);
    onClose();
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
                  ? 'In den Schrank importieren'
                  : mode === 'scan'
                    ? 'Smart Foto-Scan'
                    : mode === 'camera'
                      ? 'Kamera-Serienmodus'
                      : mode === 'link'
                        ? 'Shop-Link importieren'
                        : 'Parfum hinzufügen'}
              </Drawer.Title>
              <Drawer.Description className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                {mode === 'menu'
                  ? 'Wähle den schnellsten Weg für dein neues Teil'
                  : '100 % lokal im Browser freigestellt · 0 €'}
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
                      <p className="text-[12px] font-bold">Shop-Link in Zwischenablage erkannt</p>
                      <p className="text-[11px] truncate opacity-85">{clipboardHint}</p>
                    </div>
                    <Link2 className="w-4 h-4 shrink-0" />
                  </button>
                )}

                {[
                  {
                    id: 'scan' as const,
                    Icon: Scan,
                    title: 'Smart Foto-Scan (Selfies & Screenshots)',
                    desc: 'Erkennt mehrere Teile pro Foto, editierbarer Crop-Rahmen & lokale Freistellung.',
                  },
                  {
                    id: 'camera' as const,
                    Icon: Camera,
                    title: 'Kamera (Serienmodus)',
                    desc: 'Mehrere Kleidungsstücke direkt hintereinander abfotografieren ohne Bestätigungsdialog.',
                  },
                  {
                    id: 'link' as const,
                    Icon: Link2,
                    title: 'Shop-Link / Zwischenablage',
                    desc: 'Zara, Mango, Zalando, Douglas — OpenGraph-Import ohne KI-Verfälschung.',
                  },
                  {
                    id: 'perfume' as const,
                    Icon: Sparkles,
                    title: 'Parfum per Name hinzufügen',
                    desc: 'Sofort-Suche in der Duft-Datenbank inkl. Duftpyramide & Flakon.',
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

            {/* 1. Smart Foto-Scan mit editierbarem Crop-Rahmen */}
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
                    <p className="text-[14px] font-semibold">Selfie oder Shop-Screenshot wählen</p>
                    <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                      Mehrere Teile werden erkannt & lokal im Browser freigestellt
                    </p>
                  </button>
                ) : (
                  <>
                    <div className="relative rounded-2xl overflow-hidden bg-black/30">
                      <img src={scanPreview} alt="Scan Vorschau" className="w-full max-h-[300px] object-contain mx-auto" />
                      {boxes.map((b, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedBoxIdx(idx)}
                          className="absolute transition-all"
                          style={{
                            left: `${b.left / 10}%`,
                            top: `${b.top / 10}%`,
                            width: `${(b.right - b.left) / 10}%`,
                            height: `${(b.bottom - b.top) / 10}%`,
                            border:
                              idx === selectedBoxIdx
                                ? '2px solid #D4AF37'
                                : '1.5px dashed rgba(250, 246, 238, 0.7)',
                            backgroundColor:
                              idx === selectedBoxIdx ? 'rgba(212, 175, 55, 0.14)' : 'transparent',
                          }}
                        >
                          <span
                            className="absolute -top-5 left-0 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap"
                            style={{ backgroundColor: 'var(--accent-gold)', color: 'var(--text-on-gold)' }}
                          >
                            {b.label}
                          </span>
                        </button>
                      ))}
                    </div>

                    {boxes[selectedBoxIdx] && (
                      <div className="surface-satin rounded-2xl p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-semibold">
                            Rahmen feinjustieren: {boxes[selectedBoxIdx].label}
                          </span>
                          <span className="text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                            {boxes.length} Teile erkannt
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => adjustBox('top', -30)}
                            className="py-1.5 rounded-lg bg-[#3A0B14]"
                          >
                            Oben ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustBox('bottom', 30)}
                            className="py-1.5 rounded-lg bg-[#3A0B14]"
                          >
                            Unten ↓
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustBox('left', -30)}
                            className="py-1.5 rounded-lg bg-[#3A0B14]"
                          >
                            Links ←
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustBox('right', 30)}
                            className="py-1.5 rounded-lg bg-[#3A0B14]"
                          >
                            Rechts →
                          </button>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={scanBusy}
                      onClick={handleImportDetectedBoxes}
                      className="btn-gold w-full py-3.5 rounded-full text-[14px] flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <Check className="w-4 h-4" />
                      {scanBusy ? 'Freistellung läuft…' : `${boxes.length} Teile freistellen & speichern`}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* 2. Kamera Serienmodus */}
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
                  <p className="text-[14px] font-semibold">Schnell-Serienaufnahme</p>
                  <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Jedes Foto wird automatisch auf 1024 px komprimiert und nacheinander (Queue = 1) lokal freigestellt.
                  </p>
                  {burstCount > 0 && (
                    <p className="text-[12px] font-semibold" style={{ color: 'var(--accent-gold)' }}>
                      In dieser Session aufgenommen: {burstCount} Teil(e) ✓
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="btn-gold w-full py-3.5 rounded-full text-[14px]"
                >
                  Kamera öffnen & Teil aufnehmen
                </button>
              </div>
            )}

            {/* 3. Shop-Link / Zwischenablage */}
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
                  {linkBusy ? 'Lade Produktdaten…' : 'Per OpenGraph importieren'}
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
                        Direkt zum Screenshot-Scan wechseln
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4. Parfum per Name hinzufügen */}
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
                      onClick={handleAddCustomPerfume}
                      className="tap-scale w-full surface-satin rounded-2xl p-3.5 text-left flex items-center justify-between"
                    >
                      <div>
                        <p className="text-[13px] font-semibold">„{perfumeQuery.trim()}“ anlegen</p>
                        <p className="text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                          Live-Fallback mit dauerhaftem lokalem Cache
                        </p>
                      </div>
                      <Plus className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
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
