import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { WardrobeItem } from '../../types/wardrobe';

interface OutfitCollageProps {
  items: WardrobeItem[];
  onTapItem?: (item: WardrobeItem) => void;
  compact?: boolean;
  showSwapHint?: boolean;
}

export const OutfitCollage: React.FC<OutfitCollageProps> = ({
  items,
  onTapItem,
  compact = false,
  showSwapHint = false,
}) => {
  // Ordnung: Mantel/Jacke, Kleid/Oberteil, Unterteil, Schuhe, Tasche, Schmuck
  const orderWeight = (cat: WardrobeItem['category']) => {
    switch (cat) {
      case 'Mäntel & Jacken':
        return 1;
      case 'Kleider':
        return 2;
      case 'Oberteile':
        return 3;
      case 'Hosen & Röcke':
        return 4;
      case 'Schuhe':
        return 5;
      case 'Taschen':
        return 6;
      default:
        return 7;
    }
  };

  const sorted = [...items].sort((a, b) => orderWeight(a.category) - orderWeight(b.category));
  const hero = sorted[0];
  const rest = sorted.slice(1, compact ? 5 : 6);

  if (sorted.length === 0) {
    return (
      <div
        className="rounded-2xl p-6 text-center text-[13px]"
        style={{ backgroundColor: 'var(--bg-cream-muted)', color: 'var(--text-on-cream-secondary)' }}
      >
        Noch keine Teile ausgewählt.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-12 gap-2 items-stretch">
      {/* Linke Hauptspalte: Mantel oder Kleid */}
      {hero && (
        <button
          type="button"
          onClick={() => onTapItem?.(hero)}
          disabled={!onTapItem}
          className={`col-span-5 relative rounded-2xl p-2 flex flex-col items-center justify-between text-center ${
            onTapItem ? 'tap-scale cursor-pointer' : 'cursor-default'
          }`}
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid var(--border-cream-subtle)',
            minHeight: compact ? '142px' : '196px',
          }}
        >
          {showSwapHint && onTapItem && (
            <span
              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center"
              style={{ backgroundColor: 'var(--bg-cream-muted)', color: 'var(--text-on-cream-bronze)' }}
              aria-label="Teil tauschen"
            >
              <RefreshCw className="w-3 h-3" />
            </span>
          )}
          <img
            src={hero.studioImage}
            alt={hero.name}
            className="w-full object-contain flex-1"
            style={{ maxHeight: compact ? '104px' : '148px' }}
          />
          {!compact && (
            <div className="mt-1 w-full">
              <p
                className="text-[12px] font-semibold leading-tight truncate"
                style={{ color: 'var(--text-on-cream-primary)' }}
              >
                {hero.name}
              </p>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-on-cream-secondary)' }}>
                {hero.brand} · {hero.colorName}
              </p>
            </div>
          )}
        </button>
      )}

      {/* Rechte 2x2-Grid-Spalte: Oberteil, Hose, Schuhe, Tasche/Schmuck */}
      <div className="col-span-7 grid grid-cols-2 gap-2">
        {rest.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onTapItem?.(item)}
            disabled={!onTapItem}
            className={`relative rounded-2xl p-1.5 flex flex-col items-center justify-between text-center ${
              onTapItem ? 'tap-scale cursor-pointer' : 'cursor-default'
            }`}
            style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid var(--border-cream-subtle)',
              minHeight: compact ? '67px' : '94px',
            }}
          >
            <img
              src={item.studioImage}
              alt={item.name}
              className="w-full object-contain flex-1"
              style={{ maxHeight: compact ? '52px' : '64px' }}
            />
            {!compact && (
              <p
                className="text-[11px] font-medium leading-tight truncate w-full mt-0.5"
                style={{ color: 'var(--text-on-cream-primary)' }}
              >
                {item.name}
              </p>
            )}
          </button>
        ))}
      </div>
    </div>
  );
};
