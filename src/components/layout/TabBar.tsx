import React from 'react';
import { Sun, Shirt, Sparkles, Layers, User, type LucideIcon } from 'lucide-react';
import type { TabId } from '../../types/wardrobe';

interface TabBarProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
}

const TABS: { id: TabId; label: string; Icon: LucideIcon }[] = [
  { id: 'today', label: 'Heute', Icon: Sun },
  { id: 'wardrobe', label: 'Schrank', Icon: Shirt },
  { id: 'stylist', label: 'Stylist', Icon: Sparkles },
  { id: 'outfits', label: 'Outfits', Icon: Layers },
  { id: 'profile', label: 'Profil', Icon: User },
];

export const TabBar: React.FC<TabBarProps> = ({ activeTab, onSelect }) => {
  return (
    <nav
      aria-label="Hauptnavigation"
      className="shrink-0 z-30 border-t"
      style={{
        backgroundColor: 'rgba(58, 11, 20, 0.96)',
        borderColor: 'var(--border-gold-hairline)',
        paddingBottom: 'max(8px, var(--safe-bottom))',
        backdropFilter: 'blur(16px)',
      }}
    >
      <div className="grid grid-cols-5 h-[58px] items-center px-1">
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active ? 'page' : undefined}
              className="tap-scale flex flex-col items-center justify-center gap-1 h-full focus:outline-none"
            >
              <Icon
                className="w-[22px] h-[22px] transition-colors"
                style={{
                  color: active ? 'var(--accent-gold)' : 'var(--text-on-dark-secondary)',
                  strokeWidth: active ? 2.1 : 1.7,
                }}
              />
              <span
                className="text-[11px] leading-none font-medium tracking-tight transition-colors"
                style={{
                  color: active ? 'var(--accent-gold)' : 'var(--text-on-dark-secondary)',
                }}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
