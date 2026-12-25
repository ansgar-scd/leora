import React from 'react';
import { Drawer } from 'vaul';
import { X, Check } from 'lucide-react';
import type { WardrobeItem } from '../../types/wardrobe';

interface ItemSwapSheetProps {
  targetItem: WardrobeItem | null;
  alternatives: WardrobeItem[];
  onClose: () => void;
  onSelectReplacement: (replacement: WardrobeItem) => void;
}

export const ItemSwapSheet: React.FC<ItemSwapSheetProps> = ({
  targetItem,
  alternatives,
  onClose,
  onSelectReplacement,
}) => {
  return (
    <Drawer.Root open={Boolean(targetItem)} onOpenChange={(o) => !o && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Drawer.Content
          className="fixed bottom-0 left-1/2 -translate-x-1/2 z-50 w-full max-w-[430px] max-h-[75dvh] rounded-t-[26px] flex flex-col outline-none"
          style={{
            backgroundColor: 'var(--bg-burgundy)',
            borderTop: '1px solid var(--border-gold-hairline)',
            paddingBottom: 'max(18px, var(--safe-bottom))',
          }}
        >
          <div className="mx-auto w-11 h-1.5 rounded-full mt-2.5 mb-2 bg-[#D9C2C7]/40 shrink-0" />

          <div className="px-4 pb-3 flex items-center justify-between">
            <div>
              <Drawer.Title className="font-display text-[20px]">
                {targetItem?.category} tauschen
              </Drawer.Title>
              <Drawer.Description className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                1 Tap tauscht „{targetItem?.name}“ live aus
              </Drawer.Description>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="tap-scale w-9 h-9 rounded-full surface-satin flex items-center justify-center"
              aria-label="Schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 overflow-y-auto flex-1 pb-2">
            {alternatives.length === 0 ? (
              <div className="surface-satin rounded-2xl p-5 text-center text-[13px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                Keine weiteren verfügbaren Teile in der Kategorie „{targetItem?.category}“ im Schrank.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {alternatives.map((alt) => (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => onSelectReplacement(alt)}
                    className="tap-scale rounded-2xl p-3 text-left flex flex-col items-center"
                    style={{
                      backgroundColor: 'var(--bg-cream)',
                      border: '1px solid var(--border-cream-subtle)',
                    }}
                  >
                    <img
                      src={alt.studioImage}
                      alt={alt.name}
                      className="w-full h-24 object-contain mb-2"
                    />
                    <p
                      className="text-[13px] font-semibold text-center leading-tight line-clamp-1"
                      style={{ color: 'var(--text-on-cream-primary)' }}
                    >
                      {alt.name}
                    </p>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-on-cream-secondary)' }}>
                      {alt.brand} · {alt.colorName}
                    </p>
                    <span
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full"
                      style={{ backgroundColor: 'var(--bg-burgundy)', color: 'var(--text-on-dark-primary)' }}
                    >
                      <Check className="w-3 h-3" />
                      Übernehmen
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
