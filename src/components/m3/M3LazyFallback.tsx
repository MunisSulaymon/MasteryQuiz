import React from 'react';
import { Loader2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface M3LazyFallbackProps {
  variant?: 'page' | 'card' | 'modal';
  label?: string;
}

const M3LazyFallback: React.FC<M3LazyFallbackProps> = React.memo(function M3LazyFallback({
  variant = 'page',
  label,
}) {
  const { t } = useLanguage();
  const displayLabel = label || t('common.platformLoading');

  if (variant === 'modal') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] pointer-events-none"
      >
        <div className="w-12 h-12 rounded-[16px] bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/50 shadow-[var(--md-sys-elevation-2)] flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-[var(--md-sys-color-primary)] animate-spin" />
        </div>
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)]/45 p-6 sm:p-8 space-y-5"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-[14px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
          <div className="space-y-2 flex-1 min-w-0">
            <div className="h-4 w-44 max-w-full rounded-full bg-[var(--md-sys-color-surface-container-highest)]" />
            <div className="h-3 w-64 max-w-full rounded-full bg-[var(--md-sys-color-surface-container-high)]" />
          </div>
        </div>
        <div className="h-32 w-full rounded-[18px] bg-[var(--md-sys-color-surface-container)]" />
        <p className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {displayLabel}
        </p>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex-1 flex flex-col items-center justify-center py-20 px-4 gap-4"
    >
      <div className="w-14 h-14 rounded-[18px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shadow-[var(--md-sys-elevation-1)]">
        <Loader2 className="w-7 h-7 animate-spin" />
      </div>
      <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)] text-center">
        {displayLabel}
      </p>
    </div>
  );
});

export default M3LazyFallback;
