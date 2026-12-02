import { motion } from 'motion/react';
import { PartyPopper } from 'lucide-react';
import { M3Button, M3Card } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';

export default function VictoryView({ onHome }: { onHome: () => void }) {
  const { t } = useLanguage();

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-20 flex flex-col items-center text-center">
      <M3Card variant="elevated" className="w-full p-8 sm:p-12 flex flex-col items-center">
        <motion.div
          initial={{ scale: 0.5, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', damping: 14 }}
          className="w-24 h-24 rounded-[28px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center mb-8"
        >
          <PartyPopper className="w-12 h-12" />
        </motion.div>
        <h1 className="m3-display text-4xl sm:text-5xl mb-4 text-[var(--md-sys-color-on-surface)]">
          {t('victory.title')}
        </h1>
        <p className="m3-body text-base sm:text-lg text-[var(--md-sys-color-on-surface-variant)] mb-8 max-w-md leading-relaxed">
          {t('victory.desc')}
        </p>
        <M3Button variant="filled" size="lg" onClick={onHome}>
          {t('victory.backToPacks')}
        </M3Button>
      </M3Card>
    </div>
  );
}
