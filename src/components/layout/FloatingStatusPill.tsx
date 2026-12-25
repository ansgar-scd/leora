import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, CheckCircle2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export const FloatingStatusPill: React.FC = () => {
  const { floatingTask, toastMessage } = useAppStore();

  return (
    <div
      className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 w-full max-w-[390px] px-4"
      style={{ top: 'max(10px, var(--safe-top))' }}
    >
      <AnimatePresence>
        {floatingTask && (
          <motion.div
            key={floatingTask.id}
            initial={{ opacity: 0, y: -18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="pointer-events-auto flex items-center gap-2.5 px-4 py-2 rounded-full shadow-lg"
            style={{
              backgroundColor: '#25050B',
              border: '1px solid var(--border-gold-strong)',
              color: 'var(--text-on-dark-primary)',
            }}
          >
            {floatingTask.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
            ) : (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" style={{ color: 'var(--accent-gold)' }} />
            )}
            <span className="text-[12px] font-medium whitespace-nowrap">{floatingTask.label}</span>
            {typeof floatingTask.progress === 'number' && (
              <span
                className="text-[11px] font-semibold tabular-nums"
                style={{ color: 'var(--accent-gold)' }}
              >
                {floatingTask.progress}%
              </span>
            )}
          </motion.div>
        )}

        {toastMessage && (
          <motion.div
            key={toastMessage}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="px-4 py-2 rounded-full text-[12px] font-medium shadow-lg text-center"
            style={{
              backgroundColor: 'var(--accent-gold)',
              color: 'var(--text-on-gold)',
            }}
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
