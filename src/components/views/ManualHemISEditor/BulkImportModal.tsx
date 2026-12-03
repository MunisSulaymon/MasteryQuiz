import React, { useState } from 'react';
import { Upload, CheckCircle2, AlertCircle, FileText } from 'lucide-react';
import { parseHemisText, ParseError } from '../../../utils/hemisParser';
import { ExamQuestion } from '../../../types';
import { cn } from '../../../lib/utils';
import { M3Button, M3Dialog } from '../../m3/M3Primitives';
import { useLanguage } from '../../../context/LanguageContext';
import { TranslationKey } from '../../../translations';

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (questions: ExamQuestion[]) => void;
}

const BulkImportModal = ({ isOpen, onClose, onImport }: BulkImportModalProps) => {
  const { t } = useLanguage();
  const [text, setText] = useState('');
  const [parsingResult, setParsingResult] = useState<{
    questions: Partial<ExamQuestion>[];
    errors: ParseError[];
  } | null>(null);

  const handleAnalyze = () => {
    const result = parseHemisText(text);
    setParsingResult(result);
  };

  const handleImport = () => {
    if (!parsingResult) return;
    onImport(parsingResult.questions as ExamQuestion[]);
    onClose();
  };

  return (
    <M3Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={t('manual.bulkTitle')}
      subtitle={t('manual.bulkSubtitle')}
      icon={<Upload className="w-5 h-5" />}
      maxWidthClass="max-w-3xl"
    >
      <div className="p-6 sm:p-8">
        {!parsingResult ? (
          <div className="space-y-5">
            <div className="bg-[var(--md-sys-color-primary-container)]/60 border border-[var(--md-sys-color-primary)]/25 p-4 rounded-[16px] flex items-center gap-3">
              <FileText className="w-5 h-5 text-[var(--md-sys-color-on-primary-container)] shrink-0" />
              <p className="text-xs font-semibold text-[var(--md-sys-color-on-primary-container)]">
                {t('manual.bulkIntro')}
              </p>
            </div>

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={t('manual.bulkAria')}
              placeholder={t('manual.bulkPlaceholder')}
              className="w-full h-72 p-5 bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] rounded-[20px] border-2 border-dashed border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)] outline-none transition-colors font-mono text-sm placeholder:text-[var(--md-sys-color-on-surface-variant)]/55"
            />

            <M3Button variant="filled" size="lg" fullWidth onClick={handleAnalyze} disabled={!text.trim()}>
              {t('manual.analyzeBtn')}
            </M3Button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full min-w-0">
              <div className="bg-[var(--md-sys-color-success-container)] p-5 rounded-[20px] border border-[var(--md-sys-color-success)]/30">
                <p className="m3-label text-xs uppercase text-[var(--md-sys-color-on-success-container)] mb-1">
                  {t('manual.foundQuestionsLabel')}
                </p>
                <p className="text-3xl font-bold text-[var(--md-sys-color-on-success-container)] tabular-nums">
                  {parsingResult.questions.length}
                </p>
              </div>
              <div
                className={cn(
                  'p-5 rounded-[20px] border',
                  parsingResult.errors.length > 0
                    ? 'bg-[var(--md-sys-color-error-container)] border-[var(--md-sys-color-error)]/30'
                    : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)]/40'
                )}
              >
                <p
                  className={cn(
                    'm3-label text-xs uppercase mb-1',
                    parsingResult.errors.length > 0
                      ? 'text-[var(--md-sys-color-on-error-container)]'
                      : 'text-[var(--md-sys-color-on-surface-variant)]'
                  )}
                >
                  {t('manual.errorsLabel')}
                </p>
                <p
                  className={cn(
                    'text-3xl font-bold tabular-nums',
                    parsingResult.errors.length > 0
                      ? 'text-[var(--md-sys-color-on-error-container)]'
                      : 'text-[var(--md-sys-color-on-surface-variant)]'
                  )}
                >
                  {parsingResult.errors.length}
                </p>
              </div>
            </div>

            {parsingResult.errors.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="m3-label text-xs uppercase text-[var(--md-sys-color-on-surface-variant)]">
                  {t('manual.errorDetails')}
                </h4>
                <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
                  {parsingResult.errors.map((err, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-3 bg-[var(--md-sys-color-error-container)] rounded-[14px]"
                    >
                      <AlertCircle className="w-4 h-4 text-[var(--md-sys-color-error)] shrink-0 mt-0.5" />
                      <p className="text-xs font-semibold text-[var(--md-sys-color-on-error-container)]">
                        {err.code
                          ? t(`parser.${err.code}` as TranslationKey, {
                              num: err.questionNumber,
                              count: err.count ?? 0,
                            })
                          : err.message}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <M3Button variant="outlined" size="lg" onClick={() => setParsingResult(null)} className="flex-1">
                {t('common.backShort')}
              </M3Button>
              <M3Button
                variant="filled"
                size="lg"
                onClick={handleImport}
                disabled={parsingResult.questions.length === 0}
                icon={<CheckCircle2 className="w-5 h-5" />}
                className="flex-[2]"
              >
                {t('dashboard.goToImport')}
              </M3Button>
            </div>
          </div>
        )}
      </div>
    </M3Dialog>
  );
};

export default BulkImportModal;
