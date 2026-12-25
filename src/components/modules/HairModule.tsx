import React, { useMemo, useState } from 'react';
import { ExternalLink, Scissors } from 'lucide-react';
import { getHairRecommendations } from '../../services/stylistEngine';
import { useAppStore } from '../../store/useAppStore';
import type { Outfit } from '../../types/wardrobe';

interface HairModuleProps {
  outfit: Outfit;
}

export const HairModule: React.FC<HairModuleProps> = ({ outfit }) => {
  const { items, profile } = useAppStore();
  const looks = useMemo(
    () => getHairRecommendations(outfit, items, profile),
    [outfit, items, profile]
  );
  const [selectedId, setSelectedId] = useState(looks[0]?.id ?? '');
  const activeLook = looks.find((l) => l.id === selectedId) ?? looks[0];

  return (
    <div className="space-y-4 pb-4">
      <p className="text-[13px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
        Abgestimmt auf Ausschnitt, Anlass ({outfit.occasion}) und dein {profile.hairColor.toLowerCase()}es Haar.
      </p>

      {/* 3 horizontale Look-Karten */}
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

      {/* Dynamische Detail-Box: Was du dafür brauchst + Styling-Tipp */}
      {activeLook && (
        <div className="space-y-3">
          <div className="surface-satin rounded-2xl p-3.5">
            <p className="text-[11px] uppercase tracking-wider font-semibold mb-1" style={{ color: 'var(--accent-gold)' }}>
              Kurzer Styling-Tipp
            </p>
            <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-on-dark-primary)' }}>
              {activeLook.stylingTip}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
              Was du dafür brauchst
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
        </div>
      )}
    </div>
  );
};
