import React from 'react';
import { cn } from '../../../lib/utils';
import { Check } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';

interface OptionRowProps {
  index: number;
  text: string;
  isCorrect: boolean;
  onTextChange: (text: string) => void;
  onSetCorrect: () => void;
  hasError?: boolean;
}

const OptionRow = ({ index, text, isCorrect, onTextChange, onSetCorrect, hasError }: OptionRowProps) => {
  const { t } = useLanguage();
  const letter = String.fromCharCode(65 + index);
  const isEmpty = !text.trim();
  const showFieldError = Boolean(hasError || isEmpty);

  return (
    <div
      className={cn(
        'relative flex items-center gap-3 p-1.5 rounded-[18px] border transition-all group',
        isCorrect && !showFieldError
          ? 'bg-[var(--md-sys-color-success-container)] border-[var(--md-sys-color-success)]/45'
          : showFieldError
            ? 'bg-[var(--md-sys-color-error-container)]/35 border-[var(--md-sys-color-error)]/75 ring-1 ring-[color-mix(in_srgb,var(--md-sys-color-error)_18%,transparent)]'
            : 'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)]/60 focus-within:border-[var(--md-sys-color-primary)]'
      )}
    >
      <button
        type="button"
        onClick={onSetCorrect}
        aria-label={t('manual.markCorrectAria', { letter })}
        aria-pressed={isCorrect}
        className={cn(
          'w-11 h-11 rounded-[13px] flex items-center justify-center transition-all shrink-0 cursor-pointer m3-focus-ring',
          isCorrect
            ? 'bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success)]'
            : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] border border-[var(--md-sys-color-outline-variant)]/50'
        )}
      >
        {isCorrect ? <Check className="w-5 h-5 stroke-[2.75]" /> : <span className="font-bold text-base">{letter}</span>}
      </button>

      <div className="flex-1 min-w-0 flex items-center pr-3">
        <input
          type="text"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          aria-invalid={showFieldError}
          placeholder={t('manual.optionPlaceholder', { letter })}
          className="w-full py-2.5 bg-transparent border-none outline-none text-sm font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60"
        />
        {isCorrect && (
          <span className="hidden sm:inline text-[11px] font-semibold uppercase text-[var(--md-sys-color-on-success-container)] tracking-wider ml-2 shrink-0">
            {t('manual.correctAnswer')}
          </span>
        )}
      </div>
    </div>
  );
};

export default React.memo(OptionRow);
