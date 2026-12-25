import React, { useEffect, useState } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { SegmentedControl } from '../layout/SegmentedControl';
import { VirtualTryOnModule } from './VirtualTryOnModule';
import { HairModule } from './HairModule';
import { MakeupModule } from './MakeupModule';
import { PerfumeMatchModule } from './PerfumeMatchModule';
import type { LookModuleTab } from '../../types/wardrobe';

export const LookCompleteSheet: React.FC = () => {
  const { lookCompleteContext, closeLookComplete } = useAppStore();
  const [activeTab, setActiveTab] = useState<LookModuleTab>('vton');

  useEffect(() => {
    if (lookCompleteContext) {
      setActiveTab(lookCompleteContext.initialTab);
    }
  }, [lookCompleteContext]);

  return (
    <Drawer.Root
      open={Boolean(lookCompleteContext)}
      onOpenChange={(open) => {
        if (!open) closeLookComplete();
      }}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Drawer.Content
          className="fixed bottom-0 left-1/2 -translate-x-1/2 z-50 w-full max-w-[430px] max-h-[90dvh] rounded-t-[26px] flex flex-col outline-none"
          style={{
            backgroundColor: 'var(--bg-burgundy)',
            borderTop: '1px solid var(--border-gold-hairline)',
            paddingBottom: 'max(16px, var(--safe-bottom))',
          }}
        >
          <div className="mx-auto w-11 h-1.5 rounded-full mt-2.5 mb-2 bg-[#D9C2C7]/40 shrink-0" />

          <div className="px-4 pb-3 flex items-center justify-between gap-2 shrink-0">
            <div>
              <Drawer.Title className="font-display text-[22px] leading-tight">
                Look vollenden
              </Drawer.Title>
              <Drawer.Description className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                {lookCompleteContext?.outfit.title} · {lookCompleteContext?.outfit.occasion}
              </Drawer.Description>
            </div>
            <button
              type="button"
              onClick={closeLookComplete}
              className="tap-scale w-9 h-9 rounded-full flex items-center justify-center surface-satin"
              aria-label="Schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 pb-3 shrink-0">
            <SegmentedControl<LookModuleTab>
              ariaLabel="Look vollenden Module"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: 'vton', label: 'Anprobe' },
                { value: 'hair', label: 'Frisuren' },
                { value: 'makeup', label: 'Make-up' },
                { value: 'perfume', label: 'Parfum' },
              ]}
            />
          </div>

          <div className="px-4 overflow-y-auto flex-1">
            {lookCompleteContext && activeTab === 'vton' && (
              <VirtualTryOnModule outfit={lookCompleteContext.outfit} />
            )}
            {lookCompleteContext && activeTab === 'hair' && (
              <HairModule outfit={lookCompleteContext.outfit} />
            )}
            {lookCompleteContext && activeTab === 'makeup' && (
              <MakeupModule outfit={lookCompleteContext.outfit} />
            )}
            {lookCompleteContext && activeTab === 'perfume' && (
              <PerfumeMatchModule outfit={lookCompleteContext.outfit} />
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
