import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  X,
  Lock,
  Unlock,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ZoomIn,
  ZoomOut,
  Check,
  Loader2,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { requestBuilderFillAI, requestOutfitHarmonyAI } from '../../services/api';
import { SegmentedControl } from '../layout/SegmentedControl';
import type { Outfit, WardrobeItem } from '../../types/wardrobe';

interface SlotDef {
  key: string;
  label: string;
  categories: WardrobeItem['category'][];
}

const SLOTS: SlotDef[] = [
  { key: 'coat', label: 'Mantel / Layer', categories: ['Mäntel & Jacken'] },
  { key: 'top', label: 'Oberteil / Kleid', categories: ['Oberteile', 'Kleider'] },
  { key: 'bottom', label: 'Unterteil', categories: ['Hosen & Röcke'] },
  { key: 'shoes', label: 'Schuhe', categories: ['Schuhe'] },
  { key: 'jewelry', label: 'Schmuck', categories: ['Ohrringe', 'Ketten', 'Uhren', 'Ringe & Armbänder'] },
  { key: 'bag', label: 'Tasche', categories: ['Taschen', 'Gürtel'] },
];

export const OutfitBuilderModal: React.FC = () => {
  const {
    builderOpen,
    builderInitialItemId,
    closeBuilder,
    items,
    profile,
    weather,
    saveOutfit,
    wearOutfitToday,
    showToast,
  } = useAppStore();

  const [mode, setMode] = useState<'slots' | 'canvas'>('slots');
  const [title, setTitle] = useState('Mein Leora-Look');
  const [occasion, setOccasion] = useState('Date Night');
  const [slotSelection, setSlotSelection] = useState<Record<string, string | null>>({});
  const [lockedSlots, setLockedSlots] = useState<Record<string, boolean>>({});
  const [canvasScales, setCanvasScales] = useState<Record<string, number>>({});
  const [fillBusy, setFillBusy] = useState(false);
  const [harmonyBusy, setHarmonyBusy] = useState(false);
  const [aiHarmony, setAiHarmony] = useState<{ score: number; explanation: string } | null>(null);

  const availableItems = useMemo(
    () => items.filter((i) => i.status === 'available'),
    [items]
  );

  // Initialbefüllung beim Öffnen
  useEffect(() => {
    if (!builderOpen) return;
    const initial: Record<string, string | null> = {};
    const locks: Record<string, boolean> = {};

    for (const slot of SLOTS) {
      const pool = availableItems.filter((i) => slot.categories.includes(i.category));
      const matchedLocked = builderInitialItemId
        ? pool.find((i) => i.id === builderInitialItemId)
        : undefined;
      if (matchedLocked) {
        initial[slot.key] = matchedLocked.id;
        locks[slot.key] = true;
      } else {
        initial[slot.key] = pool[0]?.id ?? null;
      }
    }

    setSlotSelection(initial);
    setLockedSlots(locks);
    setCanvasScales({});
  }, [builderOpen, builderInitialItemId, availableItems]);

  const selectedItems = useMemo(() => {
    const ids = Object.values(slotSelection).filter((id): id is string => Boolean(id));
    return ids
      .map((id) => availableItems.find((i) => i.id === id))
      .filter((i): i is WardrobeItem => Boolean(i));
  }, [slotSelection, availableItems]);

  const swatches = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of selectedItems) {
      if (!seen.has(item.colorName)) seen.set(item.colorName, item.colorSwatch);
    }
    return Array.from(seen.entries())
      .slice(0, 5)
      .map(([name, swatch]) => ({ name, swatch }));
  }, [selectedItems]);

  // Echte KI-Harmoniebewertung (debounced) bei Änderung von Teilen oder Anlass
  useEffect(() => {
    if (!builderOpen || selectedItems.length === 0) {
      setAiHarmony(null);
      return;
    }
    let cancelled = false;
    setHarmonyBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await requestOutfitHarmonyAI({
          occasion,
          selectedItems,
          profile,
          weather,
        });
        if (!cancelled) {
          setAiHarmony({ score: res.score, explanation: res.explanation });
        }
      } catch {
        if (!cancelled) {
          setAiHarmony(null);
        }
      } finally {
        if (!cancelled) setHarmonyBusy(false);
      }
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [builderOpen, occasion, selectedItems, profile, weather]);

  if (!builderOpen) return null;

  const cycleSlot = (slot: SlotDef, dir: 1 | -1) => {
    const pool = availableItems.filter((i) => slot.categories.includes(i.category));
    if (pool.length === 0) return;
    const currentId = slotSelection[slot.key];
    const idx = pool.findIndex((i) => i.id === currentId);
    const nextIdx = idx < 0 ? 0 : (idx + dir + pool.length) % pool.length;
    setSlotSelection((prev) => ({ ...prev, [slot.key]: pool[nextIdx].id }));
  };

  const toggleLock = (key: string) => {
    setLockedSlots((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAiFillUnlocked = async () => {
    if (fillBusy) return;
    const lockedMap: Record<string, string | null> = {};
    const unlockedSlots: Array<{ key: string; label: string; candidateIds: string[] }> = [];

    for (const slot of SLOTS) {
      if (lockedSlots[slot.key]) {
        lockedMap[slot.key] = slotSelection[slot.key] ?? null;
      } else {
        const candidateIds = availableItems
          .filter((i) => slot.categories.includes(i.category))
          .map((i) => i.id);
        if (candidateIds.length > 0) {
          unlockedSlots.push({ key: slot.key, label: slot.label, candidateIds });
        }
      }
    }

    if (unlockedSlots.length === 0) {
      showToast('Alle Slots sind fixiert');
      return;
    }

    setFillBusy(true);
    try {
      const res = await requestBuilderFillAI({
        occasion,
        lockedSlots: lockedMap,
        unlockedSlots,
        availableItems,
        profile,
        weather,
      });
      setSlotSelection((prev) => ({ ...prev, ...res.slotSelection }));
      showToast(res.note || 'KI hat freie Slots passend ergänzt ✓');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'KI-Ergänzung gerade nicht erreichbar.'
      );
    } finally {
      setFillBusy(false);
    }
  };

  const buildOutfitObject = (): Outfit => ({
    id: `outfit-custom-${Date.now()}`,
    title: title.trim() || 'Mein Leora-Look',
    subtitle: `${occasion} · Selbst kombiniert`,
    occasion,
    matchScore: aiHarmony?.score ?? 90,
    stylingNote: aiHarmony?.explanation || `Individuell kombiniert für ${occasion}.`,
    itemIds: selectedItems.map((i) => i.id),
    onlineTips: [],
    isFavorite: false,
    createdAt: new Date().toISOString().slice(0, 10),
  });

  return (
    <div
      className="fixed inset-0 z-50 mx-auto w-full max-w-[430px] flex flex-col surface-burgundy"
      style={{ paddingTop: 'max(10px, var(--safe-top))' }}
    >
      {/* Header */}
      <header className="px-4 py-2 flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="font-display text-[22px] leading-tight">Outfit-Builder</h2>
          <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
            Kombinieren, fixieren & ergänzen
          </p>
        </div>
        <button
          type="button"
          onClick={closeBuilder}
          className="tap-scale w-9 h-9 rounded-full surface-satin flex items-center justify-center"
          aria-label="Builder schließen"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      {/* Modus-Switch + Anlass */}
      <div className="px-4 pb-3 space-y-2.5 shrink-0">
        <SegmentedControl<'slots' | 'canvas'>
          ariaLabel="Builder Modus"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'slots', label: 'Slots' },
            { value: 'canvas', label: 'Freies Board' },
          ]}
        />

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Name für deinen Look"
            className="flex-1 px-3.5 py-2 rounded-xl surface-satin text-[#FAF6EE] outline-none"
          />
          <select
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
            className="px-3 py-2 rounded-xl surface-satin text-[#FAF6EE] outline-none"
          >
            {['Alltag', 'Arbeit', 'Date Night', 'Geburtstag', 'Event', 'Freizeit'].map((o) => (
              <option key={o} value={o} className="bg-[#3A0B14] text-[#FAF6EE]">
                {o}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Hauptbereich: Slot-Modus oder Freies Board */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
        {mode === 'slots' ? (
          <>
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
                Styling-Slots
              </span>
              <button
                type="button"
                disabled={fillBusy}
                onClick={handleAiFillUnlocked}
                className="btn-gold px-3.5 py-1.5 rounded-full text-[12px] inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {fillBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {fillBusy ? 'KI ergänzt…' : 'KI-Rest ergänzen'}
              </button>
            </div>

            <div className="space-y-2">
              {SLOTS.map((slot) => {
                const currentItem = availableItems.find((i) => i.id === slotSelection[slot.key]);
                const locked = Boolean(lockedSlots[slot.key]);
                return (
                  <div
                    key={slot.key}
                    className="rounded-2xl p-2.5 flex items-center gap-2.5 transition-colors"
                    style={{
                      backgroundColor: 'var(--bg-satin)',
                      border: locked
                        ? '1.5px solid var(--accent-gold)'
                        : '1px solid var(--border-gold-hairline)',
                    }}
                  >
                    <div
                      className="w-14 h-14 rounded-xl shrink-0 flex items-center justify-center p-1"
                      style={{ backgroundColor: 'var(--bg-cream)' }}
                    >
                      {currentItem ? (
                        <img
                          src={currentItem.studioImage}
                          alt={currentItem.name}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px]" style={{ color: 'var(--text-on-cream-secondary)' }}>
                          Noch frei
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
                        {slot.label}
                      </p>
                      <p className="text-[13px] font-semibold truncate">
                        {currentItem?.name ?? 'Noch frei'}
                      </p>
                      {currentItem && (
                        <p className="text-[11px] truncate" style={{ color: 'var(--text-on-dark-secondary)' }}>
                          {currentItem.brand} · {currentItem.colorName}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => cycleSlot(slot, -1)}
                        className="tap-scale w-8 h-8 rounded-full bg-[#3A0B14] flex items-center justify-center"
                        aria-label="Vorheriges Teil"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => cycleSlot(slot, 1)}
                        className="tap-scale w-8 h-8 rounded-full bg-[#3A0B14] flex items-center justify-center"
                        aria-label="Nächstes Teil"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLock(slot.key)}
                        className="tap-scale w-8 h-8 rounded-full flex items-center justify-center"
                        style={{
                          backgroundColor: locked ? 'var(--accent-gold)' : '#3A0B14',
                          color: locked ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
                        }}
                        aria-label={locked ? 'Slot entsperren' : 'Slot fixieren'}
                      >
                        {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* Freies Board (Drag & Scale) */
          <div className="space-y-2">
            <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
              Zieh deine Teile frei aufs Board und pass ihre Größe an.
            </p>
            <div
              className="relative w-full h-[360px] rounded-[22px] overflow-hidden"
              style={{ backgroundColor: 'var(--bg-cream)' }}
            >
              {selectedItems.map((item, idx) => {
                const scale = canvasScales[item.id] ?? 1;
                const col = idx % 3;
                const row = Math.floor(idx / 3);
                return (
                  <motion.div
                    key={item.id}
                    drag
                    dragMomentum={false}
                    style={{
                      left: `${12 + col * 116}px`,
                      top: `${20 + row * 150}px`,
                    }}
                    className="absolute cursor-grab active:cursor-grabbing flex flex-col items-center"
                  >
                    <img
                      src={item.studioImage}
                      alt={item.name}
                      draggable={false}
                      style={{ transform: `scale(${scale})` }}
                      className="w-24 h-28 object-contain transition-transform"
                    />
                    <div className="flex gap-1 mt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCanvasScales((p) => ({
                            ...p,
                            [item.id]: Math.max(0.7, (p[item.id] ?? 1) - 0.15),
                          }))
                        }
                        className="w-6 h-6 rounded-full bg-[#3A0B14]/85 text-[#FAF6EE] flex items-center justify-center"
                        aria-label="Verkleinern"
                      >
                        <ZoomOut className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCanvasScales((p) => ({
                            ...p,
                            [item.id]: Math.min(1.5, (p[item.id] ?? 1) + 0.15),
                          }))
                        }
                        className="w-6 h-6 rounded-full bg-[#3A0B14]/85 text-[#FAF6EE] flex items-center justify-center"
                        aria-label="Vergrößern"
                      >
                        <ZoomIn className="w-3 h-3" />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}

        {/* Look-Harmonie-Leiste: Echte Farbfelder + KI-Bewertung OHNE Hex-Codes */}
        <div className="surface-satin rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold">KI-Look-Harmonie</span>
            <span className="text-[12px] font-bold" style={{ color: 'var(--accent-gold)' }}>
              {harmonyBusy
                ? 'KI prüft…'
                : aiHarmony
                  ? `${aiHarmony.score}% Match`
                  : '—'}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {swatches.map((sw) => (
              <div
                key={sw.name}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#3A0B14]"
              >
                <span
                  className="w-4 h-4 rounded-full border border-white/25"
                  style={{ backgroundColor: sw.swatch }}
                />
                <span className="text-[12px] font-medium">{sw.name}</span>
              </div>
            ))}
          </div>

          <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-on-dark-secondary)' }}>
            {harmonyBusy
              ? 'KI bewertet Farbharmonie, Proportionen & Anlass für genau diese Teile…'
              : aiHarmony?.explanation ||
                'Wähle Teile aus, um eine echte KI-Harmoniebewertung zu erhalten.'}
          </p>
        </div>
      </div>

      {/* Footer */}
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
          onClick={async () => {
            await saveOutfit(buildOutfitObject());
            closeBuilder();
          }}
          className="tap-scale flex-1 py-3.5 rounded-full surface-satin text-[13px] font-semibold"
        >
          Look speichern
        </button>
        <button
          type="button"
          onClick={async () => {
            const outfit = buildOutfitObject();
            await saveOutfit(outfit);
            await wearOutfitToday(outfit);
            closeBuilder();
          }}
          className="btn-gold flex-1 py-3.5 rounded-full text-[13px] inline-flex items-center justify-center gap-1.5"
        >
          <Check className="w-4 h-4" />
          Heute tragen
        </button>
      </footer>
    </div>
  );
};
