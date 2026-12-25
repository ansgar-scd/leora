import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Check, Sparkles, AlertCircle, RefreshCw } from 'lucide-react';
import { requestPerfumeMatchAI } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Outfit, PerfumeItem, WardrobeItem } from '../../types/wardrobe';

interface PerfumeMatchModuleProps {
  outfit: Outfit;
}

interface PerfumeMatchResult {
  ownedMatches: { perfume: PerfumeItem; reason: string }[];
  discoveries: { perfume: PerfumeItem; reason?: string }[];
}

const perfumeMatchCache = new Map<string, PerfumeMatchResult>();

export const PerfumeMatchModule: React.FC<PerfumeMatchModuleProps> = ({ outfit }) => {
  const { perfumes, items, weather, profile } = useAppStore();

  const outfitItems = useMemo(
    () =>
      outfit.itemIds
        .map((id) => items.find((i) => i.id === id))
        .filter((i): i is WardrobeItem => Boolean(i)),
    [outfit.itemIds, items]
  );

  const cacheKey = `${outfit.id}|${outfit.occasion}|${weather.temperatureC}|${perfumes.map((p) => p.id).join(',')}`;
  const [matchResult, setMatchResult] = useState<PerfumeMatchResult | null>(
    () => perfumeMatchCache.get(cacheKey) ?? null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMatch = useCallback(
    async (force = false) => {
      if (!force && perfumeMatchCache.has(cacheKey)) {
        setMatchResult(perfumeMatchCache.get(cacheKey)!);
        setError(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await requestPerfumeMatchAI({
          outfit,
          outfitItems,
          perfumes,
          weather,
          profile,
        });

        const ownedMap = new Map(perfumes.filter((p) => p.owned).map((p) => [p.id, p]));
        const discMap = new Map(perfumes.filter((p) => !p.owned).map((p) => [p.id, p]));

        const ownedMatches = res.ownedMatches
          .map((m) => {
            const p = ownedMap.get(m.perfumeId);
            return p ? { perfume: p, reason: m.reason } : null;
          })
          .filter((x): x is { perfume: PerfumeItem; reason: string } => Boolean(x));

        const discReasonMap = new Map(res.discoveryNotes.map((d) => [d.perfumeId, d.reason]));
        const discoveries = Array.from(discMap.values()).map((p) => ({
          perfume: p,
          reason: discReasonMap.get(p.id),
        }));

        const built: PerfumeMatchResult = { ownedMatches, discoveries };
        perfumeMatchCache.set(cacheKey, built);
        setMatchResult(built);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'KI-Parfum-Match konnte nicht geladen werden.'
        );
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, outfit, outfitItems, perfumes, weather, profile]
  );

  useEffect(() => {
    fetchMatch(false);
  }, [fetchMatch]);

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
          KI-Match aus deinen Parfums ({weather.temperatureC} °C · {outfit.occasion})
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={() => fetchMatch(true)}
          className="tap-scale w-8 h-8 rounded-full surface-satin flex items-center justify-center shrink-0 disabled:opacity-50"
          aria-label="Parfum-Match neu laden"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            style={{ color: 'var(--accent-gold)' }}
          />
        </button>
      </div>

      {loading && !matchResult ? (
        <div className="surface-satin rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--accent-gold)' }}>
            <Sparkles className="w-4 h-4 animate-pulse" />
            KI prüft Duftnoten passend zu Temperatur & Look…
          </div>
          <div className="h-20 rounded-xl shimmer-overlay bg-white/5" />
        </div>
      ) : error && !matchResult ? (
        <div className="surface-satin rounded-2xl p-4 text-center space-y-2.5">
          <AlertCircle className="w-5 h-5 mx-auto" style={{ color: 'var(--accent-gold)' }} />
          <p className="text-[12px]">{error}</p>
          <button
            type="button"
            onClick={() => fetchMatch(true)}
            className="btn-gold px-4 py-2 rounded-full text-[12px]"
          >
            Erneut versuchen
          </button>
        </div>
      ) : matchResult ? (
        <>
          <div className="space-y-2.5">
            {matchResult.ownedMatches.map(({ perfume, reason }, idx) => (
              <div
                key={perfume.id}
                className="rounded-2xl p-3.5 flex gap-3 items-center"
                style={{
                  backgroundColor: 'var(--bg-cream)',
                  border: idx === 0 ? '2px solid var(--accent-gold)' : '1px solid var(--border-cream-subtle)',
                }}
              >
                <img
                  src={perfume.image}
                  alt={perfume.name}
                  className="w-16 h-20 object-contain shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                      style={{ backgroundColor: 'var(--bg-burgundy)', color: 'var(--text-on-dark-primary)' }}
                    >
                      <Check className="w-3 h-3" />
                      Im Schrank
                    </span>
                    <span className="text-[11px] font-medium" style={{ color: 'var(--text-on-cream-bronze)' }}>
                      {perfume.intensity}
                    </span>
                  </div>
                  <p className="font-display text-[16px] leading-tight" style={{ color: 'var(--text-on-cream-primary)' }}>
                    {perfume.brand} · {perfume.name}
                  </p>
                  <p className="text-[12px] mt-1 leading-snug" style={{ color: 'var(--text-on-cream-secondary)' }}>
                    {reason}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {matchResult.discoveries.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
                Passende Neuentdeckungen
              </p>

              {matchResult.discoveries.map(({ perfume, reason }) => (
                <div
                  key={perfume.id}
                  className="rounded-2xl p-3.5 flex gap-3 items-center"
                  style={{
                    backgroundColor: 'var(--bg-cream)',
                    border: '1.5px solid var(--accent-gold)',
                  }}
                >
                  <img
                    src={perfume.image}
                    alt={perfume.name}
                    className="w-14 h-18 object-contain shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <span
                      className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full mb-1"
                      style={{ backgroundColor: 'var(--accent-gold)', color: 'var(--text-on-gold)' }}
                    >
                      Entdeckung
                    </span>
                    <p className="font-display text-[15px] leading-tight" style={{ color: 'var(--text-on-cream-primary)' }}>
                      {perfume.brand} · {perfume.name}
                    </p>
                    <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-on-cream-secondary)' }}>
                      {reason || `${perfume.baseNotes.join(', ')}${perfume.priceHint ? ` · ${perfume.priceHint}` : ''}`}
                    </p>
                  </div>
                  {perfume.shopUrl && (
                    <a
                      href={perfume.shopUrl}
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
          )}
        </>
      ) : null}
    </div>
  );
};
