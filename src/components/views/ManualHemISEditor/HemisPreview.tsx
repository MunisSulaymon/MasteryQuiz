import React, { useState, useEffect } from 'react';
import { EditorQuestion } from '../../../hooks/useManualEditor';
import { formatQuestionToHemis } from '../../../utils/hemisFormatter';
import { Copy, Check } from 'lucide-react';
import { M3Card } from '../../m3/M3Primitives';
import { useLanguage } from '../../../context/LanguageContext';

interface HemisPreviewProps {
  question: EditorQuestion;
}

const HemisPreview = ({ question }: HemisPreviewProps) => {
  const { t } = useLanguage();
  const [formatted, setFormatted] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFormatted(formatQuestionToHemis(question));
    }, 300);
    return () => clearTimeout(timer);
  }, [question]);

  const handleCopy = () => {
    navigator.clipboard.writeText(formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <M3Card variant="filled" className="p-5 relative overflow-hidden">
      <div className="flex items-center justify-between mb-3">
        <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
          {t('manual.hemisPreviewTitle')}
        </h4>
        <button
          type="button"
          onClick={handleCopy}
          className="px-3 py-1.5 hover:bg-[var(--md-sys-color-surface-container-lowest)] rounded-full transition-colors flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] cursor-pointer m3-focus-ring"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>{copied ? t('common.copied') : t('common.copy')}</span>
        </button>
      </div>

      <pre className="text-xs font-mono text-[var(--md-sys-color-on-surface)] whitespace-pre-wrap break-all bg-[var(--md-sys-color-surface-container-lowest)] p-4 rounded-[14px] border border-[var(--md-sys-color-outline-variant)]/60">
        {formatted || (
          <span className="italic text-[var(--md-sys-color-on-surface-variant)]/60">{t('common.preview')}</span>
        )}
      </pre>
    </M3Card>
  );
};

export default React.memo(HemisPreview);
