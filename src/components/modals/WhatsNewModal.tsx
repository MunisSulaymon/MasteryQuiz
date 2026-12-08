import React, { useMemo } from 'react';
import { Sparkles, ArrowRight, Compass } from 'lucide-react';
import {
  CURRENT_APP_VERSION,
  getLocalizedChangelog,
  markVersionAsSeen,
} from '../../data/changelog';
import { useLanguage } from '../../context/LanguageContext';
import { triggerFeedback } from '../../services/dataService';
import { M3Button, M3Dialog } from '../m3/M3Primitives';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function WhatsNewModal({ isOpen, onClose }: WhatsNewModalProps) {
  const { language, t } = useLanguage();

  const latestEntries = useMemo(() => {
    const all = getLocalizedChangelog(language);
    const currentRelease = all.filter((entry) => entry.version === CURRENT_APP_VERSION);
    return currentRelease.length > 0 ? currentRelease : all.slice(0, 4);
  }, [language]);

  const handleDismiss = () => {
    triggerFeedback('click');
    markVersionAsSeen(CURRENT_APP_VERSION);
    onClose();
  };

  return (
    <M3Dialog
      isOpen={isOpen}
      onClose={handleDismiss}
      variant="sheet"
      title={t('whatsNew.title', { version: CURRENT_APP_VERSION })}
      subtitle={t('whatsNew.subtitle')}
      icon={<Sparkles className="w-5 h-5" />}
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex justify-end w-full">
          <M3Button
            variant="filled"
            size="lg"
            onClick={handleDismiss}
            icon={<ArrowRight className="w-4 h-4" />}
            className="w-full sm:w-auto"
          >
            {t('whatsNew.dismissBtn')}
          </M3Button>
        </div>
      }
    >
      <div className="divide-y divide-[var(--md-sys-color-outline-variant)]/45 w-full max-w-full min-w-0">
        {latestEntries.map((entry) => (
          <article
            key={entry.id}
            className="p-4 sm:px-6 sm:py-5 space-y-2.5 min-w-0 break-words"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
              <span className="text-[var(--md-sys-color-primary)] font-bold">
                v{entry.version}
              </span>
              <span aria-hidden="true">·</span>
              <span>{entry.date}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[var(--md-sys-color-secondary)]">
                {t('whatsNew.latestTag')}
              </span>
            </div>

            <h3 className="m3-title text-base text-[var(--md-sys-color-on-surface)] break-words wrap-anywhere">
              {entry.title}
            </h3>

            <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words wrap-anywhere">
              {entry.description}
            </p>

            <div className="rounded-[14px] bg-[var(--md-sys-color-primary-container)]/50 px-3.5 py-2.5 flex items-start gap-2.5 min-w-0">
              <Compass className="w-4 h-4 text-[var(--md-sys-color-primary)] shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm text-[var(--md-sys-color-on-surface)] leading-relaxed break-words wrap-anywhere min-w-0">
                <span className="font-bold text-[var(--md-sys-color-primary)]">
                  {t('whatsNew.howToUseLabel')}
                </span>{' '}
                {entry.howToUse}
              </p>
            </div>
          </article>
        ))}
      </div>
    </M3Dialog>
  );
}
