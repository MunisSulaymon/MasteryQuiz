import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { ValidationError } from '../../../hooks/useValidation';
import { useLanguage } from '../../../context/LanguageContext';

interface ValidationBannerProps {
  errors: ValidationError[];
  onGoToError: (index: number) => void;
}

const ValidationBanner = ({ errors, onGoToError }: ValidationBannerProps) => {
  const { t } = useLanguage();
  if (errors.length === 0) return null;

  const uniqueQuestionErrors = Array.from(new Set(errors.map((e) => e.questionIndex))).length;

  return (
    <div className="bg-[var(--md-sys-color-error-container)] border-b border-[var(--md-sys-color-error)]/30 p-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-error)] p-2 rounded-[10px] shrink-0">
          <AlertTriangle className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-bold text-[var(--md-sys-color-on-error-container)]">
            {t('manual.bannerTitle', { count: uniqueQuestionErrors })}
          </p>
          <p className="text-xs font-medium text-[var(--md-sys-color-on-error-container)]/85 leading-tight">
            {t('manual.bannerDesc')}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {errors.slice(0, 3).map((err, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onGoToError(err.questionIndex)}
            aria-label={t('manual.bannerJumpAria', { num: err.questionIndex + 1 })}
            className="w-8 h-8 rounded-full bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-error)]/40 text-[var(--md-sys-color-error)] flex items-center justify-center text-xs font-bold hover:bg-[var(--md-sys-color-error)] hover:text-[var(--md-sys-color-on-error)] transition-colors cursor-pointer m3-focus-ring tabular-nums"
          >
            {err.questionIndex + 1}
          </button>
        ))}
        {errors.length > 3 && (
          <div className="w-8 h-8 rounded-full bg-[var(--md-sys-color-error)]/20 text-[var(--md-sys-color-on-error-container)] flex items-center justify-center text-[11px] font-bold tabular-nums">
            +{errors.length - 3}
          </div>
        )}
      </div>
    </div>
  );
};

export default ValidationBanner;
