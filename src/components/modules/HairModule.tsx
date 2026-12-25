import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Scissors, Sparkles, AlertCircle, RefreshCw } from 'lucide-react';
import type { HairLookRecommendation } from '../../services/stylistEngine';
import { requestHairRecommendationsAI } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Outfit, WardrobeItem } from '../../types/wardrobe';

interface HairModuleProps {
  outfit: Outfit;
}

const hairCache = new Map<string, HairLookRecommendation[]>();

export const HairModule: React.FC<HairModuleProps> = ({ outfit }) => {
  const { items, profile, weather } = useAppStore();
  const outfitItems = useMemo(
    () =>
      outfit.itemIds
        .map((id) => items.find((i) => i.id === id))
        .filter((i): i is WardrobeItem => Boolean(i)),
    [outfit.itemIds, items]
  );

  const cacheKey = `${outfit.id}|${outfit.itemIds.join(',')}|${profile.hairColor}|${profile.faceShape}`;
  const [looks, setLooks] = useState<HairLookRecommendation[]>(() => hairCache.get(cacheKey) ?? []);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLooks = useCallback(
    async (force = false) => {
      if (!force && hairCache.has(cacheKey)) {
        const cached = hairCache.get(cacheKey)!;
        setLooks(cached);
        setSelectedId((prev) => prev || cached[0]?.id || '');
        setError(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await requestHairRecommendationsAI({
          outfit,
          outfitItems,
          profile,
          weather,
        });
        hairCache.set(cacheKey, res.looks);
        setLooks(res.looks);
        setSelectedId(res.looks[0]?.id ?? '');
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'KI-Frisurentipps konnten nicht geladen werden.'
        );
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, outfit, outfitItems, profile, weather]
  );

  useEffect(() => {
    fetchLooks(false);
  }, [fetchLooks]);

  const activeLook = looks.find((l) => l.id === selectedId) ?? looks[0];

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
          KI-Frisuren für deinen Ausschnitt, {outfit.occasion} & dein {profile.hairColor.toLowerCase()}es Haar.
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={() => fetchLooks(true)}
          className="tap-scale w-8 h-8 rounded-full surface-satin flex items-center justify-center shrink-0 disabled:opacity-50"
          aria-label="Frisuren neu laden"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            style={{ color: 'var(--accent-gold)' }}
          />
        </button>
      </div>

      {loading && looks.length === 0 ? (
        <div className="surface-satin rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--accent-gold)' }}>
            <Sparkles className="w-4 h-4 animate-pulse" />
            KI analysiert Ausschnitt, Wetter & Haarprofil…
          </div>
          <div className="h-24 rounded-xl shimmer-overlay bg-white/5" />
        </div>
      ) : error && looks.length === 0 ? (
        <div className="surface-satin rounded-2xl p-4 text-center space-y-2.5">
          <AlertCircle className="w-5 h-5 mx-auto" style={{ color: 'var(--accent-gold)' }} />
          <p className="text-[12px]">{error}</p>
          <button
            type="button"
            onClick={() => fetchLooks(true)}
            className="btn-gold px-4 py-2 rounded-full text-[12px]"
          >
            Erneut versuchen
          </button>
        </div>
      ) : (
        <>
          {/* 3 horizontale KI-Look-Karten */}
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
            {looks.map((look) => {
              const active = look.id === activeLook?.id;
              return (
                <button
                  key={look.id}
                  type="button"
                  onClick={() => setSelectedId(look.id)}
                  className="tap-scale shrink-0 w-[210px] rounded-2xl p-3.5 text-left transition-all"
                  style={{
                    backgroundColor: 'var(--bg-cream)',
                    border: active
                      ? '2px solid var(--accent-gold)'
                      : '1px solid var(--border-cream-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wide"
                      style={{ color: 'var(--text-on-cream-bronze)' }}
                    >
                      {look.vibe}
                    </span>
                    <Scissors className="w-4 h-4" style={{ color: 'var(--text-on-cream-bronze)' }} />
                  </div>
                  <h4
                    className="font-display text-[17px] leading-snug mb-1.5"
                    style={{ color: 'var(--text-on-cream-primary)' }}
                  >
                    {look.title}
                  </h4>
                  <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-on-cream-secondary)' }}>
                    {look.reason}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Dynamische Detail-Box: So gelingt's + Was du brauchst */}
          {activeLook && (
            <div className="space-y-3">
              <div className="surface-satin rounded-2xl p-3.5">
                <p className="text-[11px] uppercase tracking-wider font-semibold mb-1" style={{ color: 'var(--accent-gold)' }}>
                  So gelingt&apos;s
                </p>
                <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-on-dark-primary)' }}>
                  {activeLook.stylingTip}
                </p>
              </div>

              {activeLook.tools.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
                    Was du brauchst
                  </p>
                  {activeLook.tools.map((tool) => (
                    <div
                      key={tool.name}
                      className="surface-satin rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-[13px] font-medium" style={{ color: 'var(--text-on-dark-primary)' }}>
                          {tool.name}
                        </p>
                        <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                          {tool.priceHint}
                        </p>
                      </div>
                      <a
                        href={tool.shopUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tap-scale shrink-0 px-3 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1"
                        style={{ backgroundColor: 'var(--accent-gold)', color: 'var(--text-on-gold)' }}
                      >
                        Shop
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
