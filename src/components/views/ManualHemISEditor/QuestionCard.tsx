import React from 'react';
import { motion } from 'motion/react';
import { EditorQuestion } from '../../../hooks/useManualEditor';
import { cn } from '../../../lib/utils';
import { useLanguage } from '../../../context/LanguageContext';

interface QuestionCardProps {
  question: EditorQuestion;
  index: number;
  isActive: boolean;
  onSelect?: (index: number) => void;
  onClick?: () => void;
  hasErrors?: boolean;
}

function getTruncatedStem(rawText: string, maxLength = 56): string {
  const normalized = (rawText || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

const QuestionCard = ({ question, index, isActive, onSelect, onClick, hasErrors }: QuestionCardProps) => {
  const { t } = useLanguage();
  const correctLetter = question.correctIndex >= 0 ? String.fromCharCode(65 + question.correctIndex) : '?';
  const snippet = getTruncatedStem(question.text, 56);
  const isDraft = Boolean(hasErrors);

  return (
    <motion.button
      type="button"
      onClick={() => {
        if (onSelect) onSelect(index);
        else onClick?.();
      }}
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.99 }}
      className={cn(
        'w-full text-left cursor-pointer p-3.5 rounded-[18px] border transition-all mb-2.5 m3-focus-ring',
        isActive
          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
          : 'bg-[var(--md-sys-color-surface-container-lowest)] border-[var(--md-sys-color-outline-variant)]/50 hover:border-[var(--md-sys-color-outline)]'
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 tabular-nums',
            isActive
              ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
              : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]'
          )}
        >
          {index + 1}
        </div>

        <div className="flex-1 min-w-0">
          <p
            className={cn(
              'text-sm font-semibold truncate',
              isActive
                ? 'text-[var(--md-sys-color-on-primary-container)]'
                : 'text-[var(--md-sys-color-on-surface)]'
            )}
          >
            {snippet || (
              <span className="italic text-[var(--md-sys-color-on-surface-variant)]">{t('manual.noText')}</span>
            )}
          </p>

          <div className="flex items-center justify-between gap-2 mt-1.5 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className={cn(
                  'w-5 h-5 rounded-[6px] flex items-center justify-center text-[10px] font-bold shrink-0',
                  question.correctIndex >= 0
                    ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]'
                    : 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]'
                )}
              >
                {correctLetter}
              </div>
              <span className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] truncate">
                {t('manual.correctAnswer')}
              </span>
            </div>

            <span
              className={cn(
                'inline-flex items-center gap-1.5 text-[11px] font-semibold shrink-0',
                isDraft
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'w-2 h-2 rounded-full shrink-0',
                  isDraft ? 'bg-amber-500' : 'bg-emerald-500'
                )}
              />
              {isDraft ? t('manual.statusDraft') : t('manual.statusReady')}
            </span>
          </div>
        </div>
      </div>
    </motion.button>
  );
};

export default React.memo(QuestionCard);
