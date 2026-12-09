import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  ShieldAlert,
  Play,
  BookOpen,
  RefreshCcw,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Question, ReviewState } from '../../types';
import { dataService } from '../../services/dataService';
import { triggerHaptic } from '../../services/telegramService';
import { M3Button, M3Card } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';

interface MistakeEntry {
  packId: string;
  packName: string;
  question: Question;
  reviewState: ReviewState;
}

interface MistakeClinicViewProps {
  onStartClinic: (questions: Question[]) => void;
  onBrowsePacks: () => void;
}

interface MistakeCardProps {
  entry: MistakeEntry;
  rank: number;
  boxLabel: string;
  lapsesLabel: string;
}

const MistakeCard = React.memo(function MistakeCard({
  entry,
  rank,
  boxLabel,
  lapsesLabel,
}: MistakeCardProps) {
  return (
    <M3Card
      variant="outlined"
      className="w-full min-w-0 max-w-full p-4 sm:p-5 border-[var(--md-sys-color-outline-variant)]/70 hover:border-[var(--md-sys-color-error)]/40 transition-colors"
    >
      <div className="flex flex-col gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums min-w-0">
          <span className="text-[var(--md-sys-color-error)] font-bold">#{rank}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate max-w-[200px] sm:max-w-xs text-[var(--md-sys-color-on-surface)]">
            {entry.packName}
          </span>
          <span aria-hidden="true">·</span>
          <span>{boxLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="text-[var(--md-sys-color-error)]">{lapsesLabel}</span>
        </div>
        <p className="text-sm sm:text-base font-semibold text-[var(--md-sys-color-on-surface)] leading-snug break-words wrap-anywhere">
          {entry.question.stem}
        </p>
      </div>
    </M3Card>
  );
});

const MistakeClinicView = React.memo(function MistakeClinicView({
  onStartClinic,
  onBrowsePacks,
}: MistakeClinicViewProps) {
  const { t } = useLanguage();
  const [entries, setEntries] = useState<MistakeEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadMistakes = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const items = await dataService.getMistakeClinicCards();
      setEntries(items);
    } catch (err) {
      console.error('Failed to load mistake clinic cards:', err);
      setLoadError(t('mistakes.loadError'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadMistakes();
  }, [loadMistakes]);

  // Prioritize lowest Leitner box and highest lapse count without sorting inside render
  const sortedEntries = useMemo(() => {
    if (entries.length <= 1) return entries;
    return [...entries].sort((a, b) => {
      const boxDiff = (a.reviewState.leitnerBox || 1) - (b.reviewState.leitnerBox || 1);
      if (boxDiff !== 0) return boxDiff;
      return (b.reviewState.lapseCount || 0) - (a.reviewState.lapseCount || 0);
    });
  }, [entries]);

  const clinicQuestions = useMemo(
    () => sortedEntries.map((entry) => entry.question),
    [sortedEntries]
  );

  const stats = useMemo(() => {
    let totalLapses = 0;
    let box1Count = 0;
    for (const item of sortedEntries) {
      totalLapses += item.reviewState.lapseCount || 0;
      if (item.reviewState.leitnerBox === 1) box1Count += 1;
    }
    return {
      total: sortedEntries.length,
      totalLapses,
      box1Count,
    };
  }, [sortedEntries]);

  const handleRefresh = useCallback(() => {
    triggerHaptic('light');
    loadMistakes();
  }, [loadMistakes]);

  const handleStart = useCallback(() => {
    triggerHaptic('medium');
    onStartClinic(clinicQuestions);
  }, [clinicQuestions, onStartClinic]);

  return (
    <div className="w-full max-w-4xl min-w-0 overflow-x-hidden mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 space-y-6">
      {/* Mistake Clinic Header Banner with subtle red tonal accent */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full min-w-0 rounded-[24px] p-5 sm:p-7 border border-[var(--md-sys-color-error)]/30 bg-[color-mix(in_srgb,var(--md-sys-color-error-container)_42%,var(--md-sys-color-surface-container-lowest))] shadow-[var(--md-sys-elevation-1)] space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 min-w-0">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-[16px] bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/25 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-error)] font-bold">
                {t('mistakes.clinicBadge')}
              </p>
              <h1 className="m3-display text-2xl sm:text-3xl text-[var(--md-sys-color-on-surface)] break-words wrap-anywhere">
                {t('mistakes.title')}
              </h1>
              <p className="m3-body text-sm text-[var(--md-sys-color-on-surface-variant)] break-words wrap-anywhere leading-relaxed">
                {t('mistakes.subtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            aria-label={t('common.refresh')}
            title={t('common.refresh')}
            className="w-11 h-11 rounded-full bg-[var(--md-sys-color-surface-container-lowest)]/85 hover:bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border border-[var(--md-sys-color-outline-variant)]/60 flex items-center justify-center transition-colors cursor-pointer m3-focus-ring shrink-0 self-start"
          >
            <RefreshCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Unboxed typographic telemetry & primary Start action */}
        {!isLoading && !loadError && sortedEntries.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[var(--md-sys-color-error)]/20 min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums min-w-0">
              <span className="text-[var(--md-sys-color-error)] font-bold">
                {t('mistakes.readyCount', { count: stats.total })}
              </span>
              <span aria-hidden="true">·</span>
              <span>{t('mistakes.lapsesMeta', { count: stats.totalLapses })}</span>
              <span aria-hidden="true">·</span>
              <span>{t('mistakes.filterRule')}</span>
            </div>

            <M3Button
              variant="destructive"
              size="lg"
              onClick={handleStart}
              icon={<Play className="w-4 h-4 fill-current" />}
              className="w-full sm:w-auto shrink-0"
            >
              {t('mistakes.startClinic')}
            </M3Button>
          </div>
        )}
      </motion.section>

      {/* Loading State */}
      {isLoading && (
        <M3Card variant="outlined" className="p-10 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-8 h-8 text-[var(--md-sys-color-error)] animate-spin" />
          <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            {t('common.loading')}
          </p>
        </M3Card>
      )}

      {/* Error State */}
      {!isLoading && loadError && (
        <M3Card
          variant="outlined"
          className="p-6 sm:p-8 border-[var(--md-sys-color-error)]/40 flex flex-col items-center text-center gap-4"
        >
          <div className="w-12 h-12 rounded-[16px] bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="m3-title text-base text-[var(--md-sys-color-on-surface)]">
              {t('common.errorTitle')}
            </h2>
            <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">{loadError}</p>
          </div>
          <M3Button variant="tonal" size="md" onClick={loadMistakes}>
            {t('common.retry')}
          </M3Button>
        </M3Card>
      )}

      {/* Empty State */}
      {!isLoading && !loadError && sortedEntries.length === 0 && (
        <M3Card variant="elevated" className="p-8 sm:p-10 flex flex-col items-center text-center gap-4">
          <div className="w-16 h-16 rounded-[20px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5 max-w-md">
            <h2 className="m3-headline text-xl text-[var(--md-sys-color-on-surface)]">
              {t('mistakes.emptyTitle')}
            </h2>
            <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
              {t('mistakes.emptyDesc')}
            </p>
          </div>
          <M3Button
            variant="filled"
            size="md"
            onClick={onBrowsePacks}
            icon={<BookOpen className="w-4 h-4" />}
          >
            {t('mistakes.goToPacks')}
          </M3Button>
        </M3Card>
      )}

      {/* Leech Card List (Single-Column Safe Flex Layout) */}
      {!isLoading && !loadError && sortedEntries.length > 0 && (
        <div className="flex flex-col gap-3 w-full min-w-0 max-w-full">
          {sortedEntries.map((entry, idx) => (
            <MistakeCard
              key={`${entry.packId}:${entry.question.id}`}
              entry={entry}
              rank={idx + 1}
              boxLabel={t('mistakes.boxMeta', { box: entry.reviewState.leitnerBox })}
              lapsesLabel={t('mistakes.lapsesMeta', { count: entry.reviewState.lapseCount })}
            />
          ))}
        </div>
      )}
    </div>
  );
});

export default MistakeClinicView;
