import React, { useMemo } from 'react';
import { ExternalLink, Check } from 'lucide-react';
import { matchPerfumesForLook } from '../../services/stylistEngine';
import { useAppStore } from '../../store/useAppStore';
import type { Outfit } from '../../types/wardrobe';

interface PerfumeMatchModuleProps {
  outfit: Outfit;
}

export const PerfumeMatchModule: React.FC<PerfumeMatchModuleProps> = ({ outfit }) => {
  const { perfumes, weather } = useAppStore();
  const { ownedMatches, discoveries } = useMemo(
    () => matchPerfumesForLook(perfumes, outfit.occasion, weather),
    [perfumes, outfit.occasion, weather]
  );

  return (
    <div className="space-y-4 pb-4">
      <div className="space-y-2.5">
        <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
          Aus deinen Parfums ({weather.temperatureC} °C · {outfit.occasion})
        </p>

        {ownedMatches.map(({ perfume, reason }, idx) => (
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

      {discoveries.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
            Passende Neuentdeckungen (gleiche Duftfamilie)
          </p>

          {discoveries.map((perfume) => (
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
                  ONLINE-TIPP
                </span>
                <p className="font-display text-[15px] leading-tight" style={{ color: 'var(--text-on-cream-primary)' }}>
                  {perfume.brand} · {perfume.name}
                </p>
                <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-on-cream-secondary)' }}>
                  {perfume.baseNotes.join(', ')} {perfume.priceHint ? `· ${perfume.priceHint}` : ''}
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
    </div>
  );
};
