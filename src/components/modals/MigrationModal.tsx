import React from 'react';
import { Cloud, Check, Loader2, ArrowRight } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { M3Button, M3Dialog } from '../m3/M3Primitives';

interface MigrationModalProps {
  packCount: number;
  questionCount: number;
  onConfirm: () => void;
  onCancel: () => void;
  isMigrating: boolean;
}

export default function MigrationModal({
  packCount,
  questionCount,
  onConfirm,
  onCancel,
  isMigrating,
}: MigrationModalProps) {
  const { t } = useLanguage();

  return (
    <M3Dialog
      isOpen={true}
      onClose={onCancel}
      title={t('modals.migrationTitle')}
      icon={<Cloud className="w-5 h-5" />}
      maxWidthClass="max-w-md"
    >
      <div className="p-6 sm:p-8 flex flex-col items-center text-center space-y-5">
        <div className="w-16 h-16 bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] rounded-[20px] flex items-center justify-center">
          <Cloud className="w-8 h-8" />
        </div>

        <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
          {t('modals.migrationDesc')}
        </p>

        <div className="w-full bg-[var(--md-sys-color-surface-container-low)] rounded-[18px] p-4 border border-[var(--md-sys-color-outline-variant)]/50 flex items-center justify-between">
          <div className="text-left">
            <p className="m3-label text-[11px] uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              {t('modals.migrationSummaryLabel')}
            </p>
            <p className="text-sm font-bold text-[var(--md-sys-color-on-surface)] mt-1 tabular-nums">
              {t('modals.migrationSummaryValue', { packs: packCount, questions: questionCount })}
            </p>
          </div>
          <div className="w-10 h-10 bg-[var(--md-sys-color-surface-container-lowest)] rounded-[12px] shadow-[var(--md-sys-elevation-1)] flex items-center justify-center text-[var(--md-sys-color-success)]">
            <ArrowRight className="w-5 h-5" />
          </div>
        </div>

        <div className="flex flex-col w-full gap-2.5 pt-1">
          <M3Button
            variant="filled"
            size="lg"
            fullWidth
            onClick={onConfirm}
            disabled={isMigrating}
            icon={isMigrating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
          >
            {isMigrating ? t('modals.migrationRunning') : t('modals.migrationConfirm')}
          </M3Button>
          <M3Button variant="text" fullWidth onClick={onCancel} disabled={isMigrating}>
            {t('common.later')}
          </M3Button>
        </div>
      </div>
    </M3Dialog>
  );
}
