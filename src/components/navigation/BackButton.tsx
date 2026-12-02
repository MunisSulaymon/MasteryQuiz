import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTelegramOptional } from '../../context/TelegramContext';
import { motion } from 'motion/react';
import { useM3Ripple } from '../m3/M3Primitives';

export const BackButton: React.FC = () => {
  const { state, pop } = useNavigation();
  const { t } = useLanguage();
  const tgCtx = useTelegramOptional();
  const { triggerRipple, RippleLayer } = useM3Ripple();
  const canPop = state.stack.length > 1;

  // Inside Telegram Mini App, native tg.BackButton handles back navigation
  if (tgCtx?.isTelegram && tgCtx.tg?.BackButton) {
    return null;
  }

  if (!canPop) return null;

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -8 }}
      onPointerDown={triggerRipple}
      onClick={() => {
        tgCtx?.triggerHaptic('light');
        pop();
      }}
      className="relative overflow-hidden px-3.5 py-2 min-h-[44px] rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/70 active:scale-95 transition-all flex items-center gap-1.5 group select-none cursor-pointer shrink-0 m3-focus-ring"
      aria-label={t('nav.backAria')}
    >
      <RippleLayer />
      <ChevronLeft className="w-5 h-5 text-[var(--md-sys-color-on-surface)] transition-transform group-hover:-translate-x-0.5 relative z-10" />
      <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] whitespace-nowrap relative z-10">
        {t('common.back')}
      </span>
    </motion.button>
  );
};
