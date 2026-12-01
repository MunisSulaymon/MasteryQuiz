import React from 'react';
import { Globe } from 'lucide-react';
import { AppLanguage } from '../../translations';
import { useLanguage } from '../../context/LanguageContext';
import { triggerFeedback } from '../../services/dataService';
import { cn } from '../../lib/utils';

interface LanguageSwitcherProps {
  variant?: 'compact' | 'segmented';
  className?: string;
}

const LANGUAGE_OPTIONS: { id: AppLanguage; shortLabel: string; fullLabelKey: 'language.uzName' | 'language.enName' }[] = [
  { id: 'uz', shortLabel: 'UZ', fullLabelKey: 'language.uzName' },
  { id: 'en', shortLabel: 'EN', fullLabelKey: 'language.enName' },
];

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'compact',
  className,
}) => {
  const { language, setLanguage, t } = useLanguage();

  const handleSelect = (nextLang: AppLanguage) => {
    if (nextLang === language) return;
    triggerFeedback('click');
    setLanguage(nextLang);
  };

  if (variant === 'compact') {
    return (
      <div
        role="group"
        aria-label={t('language.switcherAria')}
        className={cn(
          'inline-flex items-center p-0.5 rounded-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/55 shrink-0',
          className
        )}
      >
        {LANGUAGE_OPTIONS.map((opt) => {
          const active = language === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelect(opt.id)}
              aria-pressed={active}
              aria-label={opt.id === 'uz' ? t('language.switchToUz') : t('language.switchToEn')}
              className={cn(
                'min-h-[32px] px-2.5 rounded-full text-xs font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer m3-focus-ring',
                active
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              )}
            >
              {opt.shortLabel}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={t('language.switcherAria')}
      className={cn(
        'grid grid-cols-2 gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]',
        className
      )}
    >
      {LANGUAGE_OPTIONS.map((opt) => {
        const active = language === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => handleSelect(opt.id)}
            aria-pressed={active}
            className={cn(
              'min-h-[44px] py-2 px-3 text-xs font-semibold rounded-[10px] transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer m3-focus-ring',
              active
                ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
            )}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>{t(opt.fullLabelKey)}</span>
          </button>
        );
      })}
    </div>
  );
};
