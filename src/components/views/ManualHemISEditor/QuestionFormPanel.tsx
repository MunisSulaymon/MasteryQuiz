import React, { useState } from 'react';
import { EditorQuestion } from '../../../hooks/useManualEditor';
import OptionRow from './OptionRow';
import HemisPreview from './HemisPreview';
import {
  ChevronDown,
  ChevronUp,
  Layers,
  Target,
  BrainCircuit,
  AlertCircle,
  MessageSquareText,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { ValidationError } from '../../../hooks/useValidation';
import { M3Card, M3Chip } from '../../m3/M3Primitives';
import { useLanguage } from '../../../context/LanguageContext';
import { TranslationKey } from '../../../translations';

interface QuestionFormPanelProps {
  question: EditorQuestion;
  onUpdateStem: (text: string) => void;
  onUpdateOption: (idx: number, text: string) => void;
  onSetCorrect: (idx: number) => void;
  onUpdateMetadata: (updates: any) => void;
  errors: ValidationError[];
}

const QuestionFormPanel = ({
  question,
  onUpdateStem,
  onUpdateOption,
  onSetCorrect,
  onUpdateMetadata,
  errors,
}: QuestionFormPanelProps) => {
  const { t } = useLanguage();
  const [showMetadata, setShowMetadata] = useState(false);

  const getFieldError = (field: string) => errors.find((e) => e.field === field);
  const stemError = getFieldError('stem');
  const optionsError = getFieldError('options');
  const duplicatesError = getFieldError('duplicates');
  const correctError = getFieldError('correct');

  const trimmedStemEmpty = !(question.text || '').trim();
  const hasStemValidationError = Boolean(stemError || trimmedStemEmpty);

  const normalizedOptions = question.options.map((opt) => opt.toLowerCase().trim());
  const optionCounts = normalizedOptions.reduce<Record<string, number>>((acc, val) => {
    if (val) acc[val] = (acc[val] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-5 pb-8">
      {/* 1. Question Stem Section */}
      <M3Card variant="outlined" className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--md-sys-color-outline-variant)]/40">
          <div className="flex items-center gap-2">
            <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              {t('manual.stemLabel')}
            </h4>
            <span className="text-[11px] font-medium text-[var(--md-sys-color-error)]">
              · {t('manual.requiredTag')}
            </span>
          </div>
          {stemError && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--md-sys-color-error)]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {stemError.message}
            </span>
          )}
        </div>

        <textarea
          value={question.text}
          onChange={(e) => onUpdateStem(e.target.value)}
          aria-label={t('manual.stemLabel')}
          aria-invalid={hasStemValidationError}
          placeholder={t('manual.stemPlaceholder')}
          className={cn(
            'w-full min-h-[120px] p-4 bg-[var(--md-sys-color-surface-container-low)] rounded-[16px] border text-[var(--md-sys-color-on-surface)] transition-colors outline-none text-base sm:text-lg font-medium placeholder:text-[var(--md-sys-color-on-surface-variant)]/55',
            hasStemValidationError
              ? 'border-[var(--md-sys-color-error)]/80 ring-2 ring-[color-mix(in_srgb,var(--md-sys-color-error)_16%,transparent)] focus:border-[var(--md-sys-color-error)]'
              : 'border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--md-sys-color-primary)_20%,transparent)]'
          )}
        />
      </M3Card>

      {/* 2. Answer Options Section */}
      <M3Card variant="outlined" className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--md-sys-color-outline-variant)]/40">
          <div className="flex items-center gap-2">
            <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              {t('manual.optionsLabel')}
            </h4>
            <span className="text-[11px] font-medium text-[var(--md-sys-color-error)]">
              · {t('manual.requiredTag')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(duplicatesError || optionsError) && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--md-sys-color-error)]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {(duplicatesError || optionsError)?.message}
              </span>
            )}
            {correctError && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--md-sys-color-error)]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {correctError.message}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {question.options.map((opt, idx) => {
            const norm = opt.toLowerCase().trim();
            const isDuplicate = Boolean(norm && optionCounts[norm] > 1);
            const isEmpty = !norm;
            return (
              <OptionRow
                key={idx}
                index={idx}
                text={opt}
                isCorrect={question.correctIndex === idx}
                onTextChange={(text) => onUpdateOption(idx, text)}
                onSetCorrect={() => onSetCorrect(idx)}
                hasError={isEmpty || isDuplicate}
              />
            );
          })}
        </div>
      </M3Card>

      {/* 3. Explanation Section */}
      <M3Card variant="outlined" className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--md-sys-color-outline-variant)]/40">
          <div className="flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-[var(--md-sys-color-primary)] shrink-0" />
            <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              {t('manual.explanationLabel')}
            </h4>
          </div>
          <span className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
            {t('manual.explanationOptional')}
          </span>
        </div>

        <textarea
          value={question.explanation ?? question.sourceSnippet ?? ''}
          onChange={(e) => onUpdateMetadata({ explanation: e.target.value })}
          aria-label={t('manual.explanationLabel')}
          placeholder={t('manual.explanationPlaceholder')}
          className="w-full min-h-[88px] p-4 bg-[var(--md-sys-color-surface-container-low)] rounded-[16px] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--md-sys-color-primary)_20%,transparent)] text-[var(--md-sys-color-on-surface)] transition-colors outline-none text-sm font-medium placeholder:text-[var(--md-sys-color-on-surface-variant)]/55 resize-y"
        />
      </M3Card>

      {/* Metadata Section */}
      <M3Card variant="outlined" className="overflow-hidden">
        <button
          type="button"
          onClick={() => setShowMetadata(!showMetadata)}
          aria-expanded={showMetadata}
          className="w-full p-5 flex items-center justify-between hover:bg-[var(--md-sys-color-surface-container-low)] transition-colors cursor-pointer m3-focus-ring"
        >
          <div className="flex items-center gap-3">
            <div className="bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] p-2 rounded-[12px]">
              <Layers className="w-5 h-5" />
            </div>
            <span className="m3-title text-sm text-[var(--md-sys-color-on-surface)]">{t('manual.moreSettings')}</span>
          </div>
          {showMetadata ? (
            <ChevronUp className="w-5 h-5 text-[var(--md-sys-color-on-surface-variant)]" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[var(--md-sys-color-on-surface-variant)]" />
          )}
        </button>

        {showMetadata && (
          <div className="p-5 sm:p-6 border-t border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container-low)] space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Difficulty */}
              <div className="space-y-2">
                <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block">
                  {t('manual.difficultyLabel')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {(['oson', 'orta', 'qiyin'] as const).map((d) => (
                    <M3Chip
                      key={d}
                      selected={question.difficulty === d}
                      onClick={() => onUpdateMetadata({ difficulty: d })}
                    >
                      {t(`difficulty.${d}` as TranslationKey)}
                    </M3Chip>
                  ))}
                </div>
              </div>

              {/* Topic */}
              <div className="space-y-2">
                <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block">
                  {t('manual.topicLabel')}
                </label>
                <div className="relative">
                  <Target className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--md-sys-color-on-surface-variant)]" />
                  <input
                    type="text"
                    value={question.topic || ''}
                    onChange={(e) => onUpdateMetadata({ topic: e.target.value })}
                    placeholder={t('manual.topicPlaceholder')}
                    className="w-full pl-10 pr-4 py-2.5 bg-[var(--md-sys-color-surface-container-lowest)] rounded-[14px] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)] outline-none text-sm font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/55"
                  />
                </div>
              </div>

              {/* Bloom's Taxonomy */}
              <div className="space-y-2">
                <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block">
                  {t('manual.bloomLabel')}
                </label>
                <div className="relative">
                  <BrainCircuit className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--md-sys-color-on-surface-variant)]" />
                  <select
                    aria-label={t('manual.bloomLabel')}
                    value={question.bloomsLevel || ''}
                    onChange={(e) => onUpdateMetadata({ bloomsLevel: e.target.value as any })}
                    className="w-full pl-10 pr-4 py-2.5 bg-[var(--md-sys-color-surface-container-lowest)] rounded-[14px] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)] outline-none text-sm font-medium text-[var(--md-sys-color-on-surface)]"
                  >
                    <option value="">{t('manual.notSelected')}</option>
                    <option value="Remember">{t('bloom.Remember')}</option>
                    <option value="Understand">{t('bloom.Understand')}</option>
                    <option value="Apply">{t('bloom.Apply')}</option>
                    <option value="Analyze">{t('bloom.Analyze')}</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}
      </M3Card>

      {/* Preview Section */}
      <HemisPreview question={question} />
    </div>
  );
};

export default React.memo(QuestionFormPanel);
