import React from 'react';
import { motion } from 'motion/react';
import { EditorQuestion } from '../../../hooks/useManualEditor';
import { AlertCircle } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useLanguage } from '../../../context/LanguageContext';

interface QuestionCardProps {
  question: EditorQuestion;
  index: number;
  isActive: boolean;
  onClick: () => void;
  hasErrors?: boolean;
}

const QuestionCard = ({ question, index, isActive, onClick, hasErrors }: QuestionCardProps) => {
  const { t } = useLanguage();
  const correctLetter = question.correctIndex >= 0 ? String.fromCharCode(65 + question.correctIndex) : '?';

  return (
    <motion.button
      type="button"
      onClick={onClick}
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
            {question.text || (
              <span className="italic text-[var(--md-sys-color-on-surface-variant)]">{t('manual.noText')}</span>
            )}
          </p>

          <div className="flex items-center gap-2.5 mt-1.5">
            <div className="flex items-center gap-1.5">
              <div
                className={cn(
                  'w-5 h-5 rounded-[6px] flex items-center justify-center text-[10px] font-bold',
                  question.correctIndex >= 0
                    ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]'
                    : 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]'
                )}
              >
                {correctLetter}
              </div>
              <span className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {t('manual.correctAnswer')}
              </span>
            </div>

            {hasErrors && (
              <div className="flex items-center gap-1 text-[var(--md-sys-color-error)]">
                <AlertCircle className="w-3.5 h-3.5" />
                <span className="text-[11px] font-semibold">{t('manual.errorLabel')}</span>
              </div>
            )}

            {question.isDirty && !hasErrors && (
              <div className="w-2 h-2 rounded-full bg-[var(--md-sys-color-primary)]" title={t('manual.unsaved')} />
            )}
          </div>
        </div>
      </div>
    </motion.button>
  );
};

export default React.memo(QuestionCard);
