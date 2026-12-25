import React, { useState, useEffect } from 'react';
import { Sparkles, Check, AlertCircle, ShieldCheck } from 'lucide-react';
import { db } from '../../db/database';
import { requestVirtualTryOn } from '../../services/api';
import { STUDIO_ART } from '../../data/studioArt';
import { useAppStore } from '../../store/useAppStore';
import { OutfitCollage } from '../outfits/OutfitCollage';
import type { Outfit, WardrobeItem } from '../../types/wardrobe';

interface VirtualTryOnModuleProps {
  outfit: Outfit;
}

export const VirtualTryOnModule: React.FC<VirtualTryOnModuleProps> = ({ outfit }) => {
  const { profile, items, saveOutfit, setFloatingTask, showToast } = useAppStore();
  const [view, setView] = useState<'front' | 'back'>('front');
  const [includeCoat, setIncludeCoat] = useState(true);
  const [includeJewelry, setIncludeJewelry] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [cachedImage, setCachedImage] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [savedToLookbook, setSavedToLookbook] = useState(false);

  const outfitItems: WardrobeItem[] = outfit.itemIds
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is WardrobeItem => Boolean(i))
    .filter((i) => (includeCoat ? true : i.category !== 'Mäntel & Jacken'))
    .filter((i) => (includeJewelry ? true : i.section !== 'jewelry'));

  const layersKey = `coat-${includeCoat ? '1' : '0'}_jew-${includeJewelry ? '1' : '0'}`;
  const cacheKey = `${outfit.id}_${view}_${layersKey}`;

  useEffect(() => {
    let active = true;
    setFallbackNotice(null);
    db.vtonCache.get(cacheKey).then((entry) => {
      if (active) {
        setCachedImage(entry?.resultImage ?? null);
      }
    });
    return () => {
      active = false;
    };
  }, [cacheKey]);

  const twinBase =
    view === 'front'
      ? profile.twinFrontImage || STUDIO_ART.twinSilhouetteFront
      : profile.twinBackImage || STUDIO_ART.twinSilhouetteBack;

  const handleStartTryOn = async () => {
    setRendering(true);
    setFallbackNotice(null);
    setFloatingTask({
      id: `vton-${cacheKey}`,
      label: 'Virtuelle Anprobe wird gerendert…',
      progress: 35,
    });

    const result = await requestVirtualTryOn({
      outfitId: outfit.id,
      view,
      includeCoat,
      includeJewelry,
      twinImage: twinBase,
      garmentImages: outfitItems.map((i) => i.studioImage),
      comfyuiEndpoint: profile.comfyuiEndpoint || undefined,
    });

    setRendering(false);

    if (result.ok && result.imageUrl) {
      await db.vtonCache.put({
        cacheKey,
        outfitId: outfit.id,
        view,
        layersKey,
        resultImage: result.imageUrl,
        provider: result.provider || 'vton',
        createdAt: new Date().toISOString(),
      });
      setCachedImage(result.imageUrl);
      setFloatingTask({
        id: `vton-done-${cacheKey}`,
        label: 'Anprobe fertig ✓',
        tone: 'success',
      });
      setTimeout(() => setFloatingTask(null), 2200);
    } else {
      setFloatingTask(null);
      setFallbackNotice(
        result.fallbackReason ||
          'Die kostenlose VTON-Queue ist derzeit ausgelastet. Du siehst deine hochauflösende Studio-Collage als zuverlässige Alternative.'
      );
    }
  };

  const handleSaveLookbook = async () => {
    await saveOutfit(outfit);
    setSavedToLookbook(true);
    showToast('Anprobe im Lookbook gesichert ✓');
  };

  return (
    <div className="space-y-3.5 pb-4">
      {/* Profil-Badge & Ansicht-Umschalter */}
      <div className="flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1 rounded-full"
          style={{
            backgroundColor: 'var(--bg-satin)',
            border: '1px solid var(--border-gold-hairline)',
            color: 'var(--text-on-dark-secondary)',
          }}
        >
          <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
          {profile.heightCm} cm · {profile.clothingSize} · {profile.bodyType}
        </span>

        <div
          className="inline-flex rounded-full p-0.5"
          style={{
            backgroundColor: 'var(--bg-satin)',
            border: '1px solid var(--border-gold-hairline)',
          }}
        >
          {(['front', 'back'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setView(mode)}
              className="px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors"
              style={{
                backgroundColor: view === mode ? 'var(--accent-gold)' : 'transparent',
                color: view === mode ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
              }}
            >
              {mode === 'front' ? 'Ganzkörper' : 'Rückansicht'}
            </button>
          ))}
        </div>
      </div>

      {/* 3:4 Studio-Ansicht */}
      <div
        className="relative w-full aspect-[3/4] rounded-[22px] overflow-hidden flex items-center justify-center"
        style={{ backgroundColor: 'var(--bg-cream)' }}
      >
        {fallbackNotice ? (
          <div className="w-full h-full p-4 flex flex-col justify-between">
            <div
              className="rounded-xl p-3 flex items-start gap-2 text-[12px]"
              style={{
                backgroundColor: 'var(--bg-cream-muted)',
                color: 'var(--text-on-cream-primary)',
                border: '1px solid rgba(110, 79, 14, 0.25)',
              }}
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: 'var(--text-on-cream-bronze)' }}
              />
              <span>{fallbackNotice}</span>
            </div>
            <div className="my-auto">
              <OutfitCollage items={outfitItems} />
            </div>
          </div>
        ) : (
          <>
            <img
              src={cachedImage || twinBase}
              alt="Digitaler Twin Anprobe"
              className="w-full h-full object-contain"
            />
            {rendering && (
              <div className="absolute inset-0 shimmer-overlay flex items-end justify-center pb-5">
                <span
                  className="px-3.5 py-1.5 rounded-full text-[12px] font-medium"
                  style={{
                    backgroundColor: 'rgba(58, 11, 20, 0.88)',
                    color: 'var(--text-on-dark-primary)',
                  }}
                >
                  Stoffe & Silhouette werden angepasst…
                </span>
              </div>
            )}
            {!cachedImage && !rendering && (
              <div className="absolute bottom-3 inset-x-3 flex justify-center">
                <button
                  type="button"
                  onClick={handleStartTryOn}
                  className="btn-gold px-4 py-2.5 rounded-full text-[13px] inline-flex items-center gap-2 shadow-md"
                >
                  <Sparkles className="w-4 h-4" />
                  Anprobe auf Twin starten (On-Demand)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Layer-Toggles */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setIncludeCoat((v) => !v)}
          className="tap-scale flex-1 py-2 px-3 rounded-full text-[12px] font-medium border"
          style={{
            backgroundColor: includeCoat ? 'var(--accent-gold)' : 'var(--bg-satin)',
            color: includeCoat ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
            borderColor: 'var(--border-gold-hairline)',
          }}
        >
          Mantel {includeCoat ? 'an' : 'aus'}
        </button>
        <button
          type="button"
          onClick={() => setIncludeJewelry((v) => !v)}
          className="tap-scale flex-1 py-2 px-3 rounded-full text-[12px] font-medium border"
          style={{
            backgroundColor: includeJewelry ? 'var(--accent-gold)' : 'var(--bg-satin)',
            color: includeJewelry ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
            borderColor: 'var(--border-gold-hairline)',
          }}
        >
          Schmuck {includeJewelry ? 'an' : 'aus'}
        </button>
      </div>

      {/* Passform-Notiz */}
      <div className="surface-satin rounded-2xl p-3.5 text-[13px] leading-relaxed">
        <p className="text-[11px] uppercase tracking-wider font-semibold mb-1" style={{ color: 'var(--accent-gold)' }}>
          Passform-Notiz
        </p>
        <p style={{ color: 'var(--text-on-dark-primary)' }}>
          {view === 'back'
            ? 'Rückansicht prüft Ausschnitttiefe und Mantellänge. Ideal für rückenfreie Schnitte mit Hochsteckfrisur.'
            : `Abgestimmt auf ${profile.bodyType}-Proportionen in ${profile.clothingSize}. Schuh-Regel aktiv: ${profile.shoeFitRule}.`}
        </p>
      </div>

      <button
        type="button"
        onClick={handleSaveLookbook}
        className="btn-gold w-full py-3.5 rounded-full text-[14px] flex items-center justify-center gap-2"
      >
        <Check className="w-4 h-4" />
        {savedToLookbook ? 'Im Lookbook gesichert ✓' : 'Im Lookbook sichern ✓'}
      </button>
    </div>
  );
};
