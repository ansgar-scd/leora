import React, { useMemo, useState } from 'react';
import { ExternalLink, HelpCircle, Palette } from 'lucide-react';
import { getMakeupRecommendations } from '../../services/stylistEngine';
import { useAppStore } from '../../store/useAppStore';
import type { Outfit } from '../../types/wardrobe';

interface MakeupModuleProps {
  outfit: Outfit;
}

export const MakeupModule: React.FC<MakeupModuleProps> = ({ outfit }) => {
  const { profile } = useAppStore();
  const looks = useMemo(() => getMakeupRecommendations(outfit, profile), [outfit, profile]);
  const [selectedId, setSelectedId] = useState(looks[0]?.id ?? '');
  const [openHelpKey, setOpenHelpKey] = useState<string | null>(null);

  const activeLook = looks.find((l) => l.id === selectedId) ?? looks[0];

  return (
    <div className="space-y-4 pb-4">
      <p className="text-[13px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
        Für {profile.eyeColor.toLowerCase()}e Augen, {profile.skinTone.toLowerCase()}en Teint & dein Komfortlevel ({profile.makeupComfort}).
      </p>

      {/* 3 typgerechte Look-Karten */}
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {looks.map((look) => {
          const active = look.id === activeLook?.id;
          return (
            <button
              key={look.id}
              type="button"
              onClick={() => {
                setSelectedId(look.id);
                setOpenHelpKey(null);
              }}
              className="tap-scale shrink-0 w-[212px] rounded-2xl p-3.5 text-left"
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
                  {look.subtitle}
                </span>
                <Palette className="w-4 h-4 shrink-0" style={{ color: 'var(--text-on-cream-bronze)' }} />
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

      {/* 4 Produkttypen mit Farbton, Shop-Link & 1-Tap Anwendungshilfe */}
      {activeLook && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-on-dark-secondary)' }}>
              Was du dafür brauchst
            </p>
            <span className="text-[11px]" style={{ color: 'var(--accent-gold)' }}>
              Tippen für 1-Satz-Anwendung
            </span>
          </div>

          {activeLook.products.map((prod) => {
            const key = `${activeLook.id}-${prod.type}`;
            const isOpen = openHelpKey === key;
            return (
              <div key={key} className="surface-satin rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenHelpKey(isOpen ? null : key)}
                    className="text-left flex-1 flex items-start gap-2"
                  >
                    <HelpCircle
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: 'var(--accent-gold)' }}
                    />
                    <div>
                      <p className="text-[13px] font-semibold" style={{ color: 'var(--text-on-dark-primary)' }}>
                        {prod.type}
                      </p>
                      <p className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        Ton: {prod.shade} · {prod.priceHint}
                      </p>
                    </div>
                  </button>
                  <a
                    href={prod.shopUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tap-scale shrink-0 px-3 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1"
                    style={{ backgroundColor: 'var(--accent-gold)', color: 'var(--text-on-gold)' }}
                  >
                    Shop
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {isOpen && (
                  <div
                    className="rounded-xl px-3 py-2 text-[12px] leading-relaxed"
                    style={{
                      backgroundColor: 'rgba(250, 246, 238, 0.08)',
                      color: 'var(--text-on-dark-primary)',
                    }}
                  >
                    {prod.howToUse}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
