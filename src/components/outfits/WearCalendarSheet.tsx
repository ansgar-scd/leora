import React from 'react';
import { Drawer } from 'vaul';
import { X, Calendar, ShieldCheck } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

interface WearCalendarSheetProps {
  open: boolean;
  onClose: () => void;
}

export const WearCalendarSheet: React.FC<WearCalendarSheetProps> = ({ open, onClose }) => {
  const { wearLogs, items } = useAppStore();

  return (
    <Drawer.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Drawer.Content
          className="fixed bottom-0 left-1/2 -translate-x-1/2 z-50 w-full max-w-[430px] max-h-[82dvh] rounded-t-[26px] flex flex-col outline-none"
          style={{
            backgroundColor: 'var(--bg-burgundy)',
            borderTop: '1px solid var(--border-gold-hairline)',
            paddingBottom: 'max(18px, var(--safe-bottom))',
          }}
        >
          <div className="mx-auto w-11 h-1.5 rounded-full mt-2.5 mb-2 bg-[#D9C2C7]/40 shrink-0" />

          <div className="px-4 pb-3 flex items-center justify-between">
            <div>
              <Drawer.Title className="font-display text-[22px]">Tragekalender</Drawer.Title>
              <Drawer.Description className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                Deine letzten Looks · 7 Tage Pause für Oberteile & Kleider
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

          <div className="px-4 overflow-y-auto flex-1 space-y-2.5 pb-2">
            {wearLogs.length === 0 ? (
              <div className="surface-satin rounded-2xl p-6 text-center text-[13px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                Noch keine Looks eingetragen. Tippe im Tab „Heute“ auf „Heute tragen ✓“, um deinen ersten festzuhalten.
              </div>
            ) : (
              wearLogs.map((log) => {
                const loggedItems = log.itemIds
                  .map((id) => items.find((i) => i.id === id))
                  .filter(Boolean);
                const daysAgo = Math.max(
                  0,
                  Math.floor((Date.now() - new Date(log.wornDate).getTime()) / (1000 * 60 * 60 * 24))
                );
                const inCooldown = daysAgo < 7;

                return (
                  <div key={log.id} className="surface-satin rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                        <span className="text-[13px] font-semibold">{log.outfitTitle}</span>
                      </div>
                      <span className="text-[11px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        {new Date(log.wornDate).toLocaleDateString('de-DE', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px]" style={{ color: 'var(--text-on-dark-secondary)' }}>
                        {log.occasion}
                      </span>
                      {inCooldown && (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: '#3A0B14', color: 'var(--accent-gold)' }}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          Noch {7 - daysAgo}T Pause
                        </span>
                      )}
                    </div>

                    {loggedItems.length > 0 && (
                      <div className="flex gap-1.5 pt-1 overflow-x-auto no-scrollbar">
                        {loggedItems.map(
                          (it) =>
                            it && (
                              <div
                                key={it.id}
                                className="w-12 h-12 rounded-xl p-1 shrink-0"
                                style={{ backgroundColor: 'var(--bg-cream)' }}
                              >
                                <img
                                  src={it.studioImage}
                                  alt={it.name}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                            )
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
