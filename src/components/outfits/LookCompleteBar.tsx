import React from 'react';
import { UserCheck, Scissors, Palette, Sparkles, type LucideIcon } from 'lucide-react';
import type { LookModuleTab, Outfit } from '../../types/wardrobe';
import { useAppStore } from '../../store/useAppStore';

interface LookCompleteBarProps {
  outfit: Outfit;
  surface?: 'cream' | 'dark';
}

const CHIPS: { id: LookModuleTab; label: string; Icon: LucideIcon }[] = [
  { id: 'vton', label: 'Anprobieren', Icon: UserCheck },
  { id: 'hair', label: 'Frisuren', Icon: Scissors },
  { id: 'makeup', label: 'Make-up', Icon: Palette },
  { id: 'perfume', label: 'Parfum', Icon: Sparkles },
];

export const LookCompleteBar: React.FC<LookCompleteBarProps> = ({
  outfit,
  surface = 'cream',
}) => {
  const { openLookComplete } = useAppStore();
  const onCream = surface === 'cream';

  return (
    <div className="space-y-1.5">
      <p
        className="text-[11px] font-semibold uppercase tracking-wider"
        style={{
          color: onCream ? 'var(--text-on-cream-bronze)' : 'var(--text-on-dark-secondary)',
        }}
      >
        Look vollenden
      </p>
      <div className="grid grid-cols-4 gap-1.5">
        {CHIPS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => openLookComplete(outfit, id)}
            className="tap-scale flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-center"
            style={{
              backgroundColor: onCream ? 'var(--bg-cream-muted)' : 'var(--bg-satin)',
              borderColor: onCream ? 'rgba(110, 79, 14, 0.22)' : 'var(--border-gold-hairline)',
              color: onCream ? 'var(--text-on-cream-primary)' : 'var(--text-on-dark-primary)',
            }}
          >
            <Icon
              className="w-4 h-4"
              style={{ color: onCream ? 'var(--text-on-cream-bronze)' : 'var(--accent-gold)' }}
            />
            <span className="text-[11px] font-medium leading-tight">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
