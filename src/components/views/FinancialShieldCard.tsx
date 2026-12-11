import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  SlidersHorizontal,
  ArrowRight,
  Check,
  Minus,
  Plus,
  Share2,
  Loader2,
} from 'lucide-react';
import { AppSettings, dataService, triggerFeedback } from '../../services/dataService';
import {
  clampGpa,
  clampSubjectCount,
  evaluateFinancialShield,
  MAX_GPA,
  MAX_SUBJECTS,
  MIN_GPA,
  MIN_SUBJECTS,
} from '../../utils/scholarshipUtils';
import { useLanguage } from '../../context/LanguageContext';
import { M3Button, M3Card, M3Snackbar, M3Switch } from '../m3/M3Primitives';
import {
  canUseTelegramShareMessage,
  sharePreparedMessageWithTelegram,
} from '../../services/telegramService';

interface FinancialShieldCardProps {
  onPractice?: () => void;
  onOpenSettings?: () => void;
}

const LOAN_BOUNDARY_PCT = ((3.0 - MIN_GPA) / (MAX_GPA - MIN_GPA)) * 100;
const STIPEND_BOUNDARY_PCT = ((3.56 - MIN_GPA) / (MAX_GPA - MIN_GPA)) * 100;

const FinancialShieldCard = React.memo(function FinancialShieldCard({
  onPractice,
  onOpenSettings,
}: FinancialShieldCardProps) {
  const { t, language } = useLanguage();
  const [settings, setSettings] = useState<AppSettings>(() => dataService.getSettings());
  const [isEditing, setIsEditing] = useState(false);
  const [isSharingShield, setIsSharingShield] = useState(false);
  const [shareNotice, setShareNotice] = useState<{
    message: string;
    tone: 'success' | 'error';
  } | null>(null);
  const supportsNativeShare = canUseTelegramShareMessage();
  const [draftGpa, setDraftGpa] = useState<string>(() =>
    dataService.getSettings().currentGpa.toFixed(2)
  );
  const [draftStipend, setDraftStipend] = useState<boolean>(
    () => dataService.getSettings().receivesStipend
  );
  const [draftSubjects, setDraftSubjects] = useState<number>(
    () => dataService.getSettings().subjectCount
  );

  useEffect(() => {
    const syncFromStore = () => {
      const latest = dataService.getSettings();
      setSettings(latest);
      setDraftGpa(latest.currentGpa.toFixed(2));
      setDraftStipend(latest.receivesStipend);
      setDraftSubjects(latest.subjectCount);
    };

    window.addEventListener('masteryquiz:settings-changed', syncFromStore);
    window.addEventListener('storage', syncFromStore);
    return () => {
      window.removeEventListener('masteryquiz:settings-changed', syncFromStore);
      window.removeEventListener('storage', syncFromStore);
    };
  }, []);

  const activeGpa = isEditing ? clampGpa(draftGpa, settings.currentGpa) : settings.currentGpa;
  const activeStipend = isEditing ? draftStipend : settings.receivesStipend;
  const activeSubjects = isEditing ? draftSubjects : settings.subjectCount;

  const evaluation = useMemo(() => evaluateFinancialShield(activeGpa), [activeGpa]);

  const tierTheme = useMemo(
    () =>
      evaluation.tier === 'critical'
        ? {
            icon: <ShieldAlert className="w-6 h-6" />,
            statusLabel: t('shield.statusCritical'),
            message: t('shield.msgCritical'),
            cardSurface:
              'border-[var(--md-sys-color-error)]/35 bg-[color-mix(in_srgb,var(--md-sys-color-error-container)_36%,var(--md-sys-color-surface-container-lowest))]',
            iconWrap:
              'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/25',
            accentText: 'text-[var(--md-sys-color-error)]',
            barFill: 'bg-[var(--md-sys-color-error)]',
          }
        : evaluation.tier === 'caution'
          ? {
              icon: <AlertTriangle className="w-6 h-6" />,
              statusLabel: t('shield.statusCaution'),
              message: t('shield.msgCaution'),
              cardSurface:
                'border-[var(--md-sys-color-warning)]/35 bg-[color-mix(in_srgb,var(--md-sys-color-warning-container)_40%,var(--md-sys-color-surface-container-lowest))]',
              iconWrap:
                'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border border-[var(--md-sys-color-warning)]/25',
              accentText: 'text-[var(--md-sys-color-warning)]',
              barFill: 'bg-[var(--md-sys-color-warning)]',
            }
          : {
              icon: <ShieldCheck className="w-6 h-6" />,
              statusLabel: t('shield.statusSafe'),
              message: t('shield.msgSafe'),
              cardSurface:
                'border-[var(--md-sys-color-success)]/35 bg-[color-mix(in_srgb,var(--md-sys-color-success-container)_36%,var(--md-sys-color-surface-container-lowest))]',
              iconWrap:
                'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border border-[var(--md-sys-color-success)]/25',
              accentText: 'text-[var(--md-sys-color-success)]',
              barFill: 'bg-[var(--md-sys-color-success)]',
            },
    [evaluation.tier, t]
  );

  const handleToggleEdit = useCallback(() => {
    triggerFeedback('click');
    setIsEditing((prev) => {
      setDraftGpa(settings.currentGpa.toFixed(2));
      setDraftStipend(settings.receivesStipend);
      setDraftSubjects(settings.subjectCount);
      return !prev;
    });
  }, [settings.currentGpa, settings.receivesStipend, settings.subjectCount]);

  const handleSaveInline = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const clampedGpa = clampGpa(draftGpa, settings.currentGpa);
      const clampedSubjects = clampSubjectCount(draftSubjects, settings.subjectCount);
      triggerFeedback('success');
      dataService.updateSettings({
        currentGpa: clampedGpa,
        receivesStipend: draftStipend,
        subjectCount: clampedSubjects,
      });
      setDraftGpa(clampedGpa.toFixed(2));
      setDraftSubjects(clampedSubjects);
      setIsEditing(false);
    },
    [draftGpa, draftSubjects, draftStipend, settings.currentGpa, settings.subjectCount]
  );

  const handlePracticeClick = useCallback(() => {
    triggerFeedback('click');
    onPractice?.();
  }, [onPractice]);

  const handleShareShield = useCallback(async () => {
    if (isSharingShield) return;
    setIsSharingShield(true);
    try {
      const res = await sharePreparedMessageWithTelegram({
        type: 'shield',
        gpa: evaluation.gpa,
        tier: evaluation.tier,
        language,
      });
      if (res.ok) {
        setShareNotice({ message: t('telegram.resultSharedToast'), tone: 'success' });
        window.setTimeout(() => setShareNotice(null), 2600);
      } else if (!res.cancelled) {
        setShareNotice({ message: t('telegram.shareFailed'), tone: 'error' });
        window.setTimeout(() => setShareNotice(null), 2600);
      }
    } finally {
      setIsSharingShield(false);
    }
  }, [evaluation.gpa, evaluation.tier, isSharingShield, language, t]);

  const loanBoundaryPct = LOAN_BOUNDARY_PCT;
  const stipendBoundaryPct = STIPEND_BOUNDARY_PCT;

  return (
    <M3Card
      variant="outlined"
      className={`w-full max-w-full min-w-0 p-5 sm:p-6 transition-colors ${tierTheme.cardSurface}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 min-w-0">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 ${tierTheme.iconWrap}`}
          >
            {tierTheme.icon}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <h2 className="m3-title text-lg sm:text-xl text-[var(--md-sys-color-on-surface)]">
                {t('shield.title')}
              </h2>
              <span className={`text-xs font-bold ${tierTheme.accentText}`}>
                · {tierTheme.statusLabel}
              </span>
            </div>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {t('shield.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <M3Button
            variant="outlined"
            size="sm"
            onClick={handleToggleEdit}
            icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
          >
            {isEditing ? t('common.cancel') : t('shield.editBtn')}
          </M3Button>
          {onOpenSettings && !isEditing && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[36px] px-2.5 text-xs font-semibold text-[var(--md-sys-color-primary)] hover:underline cursor-pointer m3-focus-ring rounded whitespace-nowrap shrink-0"
            >
              {t('portal.openSettings')}
            </button>
          )}
        </div>
      </div>

      {/* Primary Risk Message + GPA Gauge */}
      <div className="mt-4 pt-4 border-t border-[var(--md-sys-color-outline-variant)]/45 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] leading-relaxed">
            {tierTheme.message}
          </p>
          <div className="shrink-0 text-left sm:text-right">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block">
              {t('shield.gpaLabel')}
            </span>
            <span className={`m3-headline text-2xl tabular-nums ${tierTheme.accentText}`}>
              {evaluation.gpa.toFixed(2)}
              <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] ml-1">
                / 5.00
              </span>
            </span>
          </div>
        </div>

        {/* GPA Threshold Progress Scale (2.0 -> 3.0 Loan -> 3.56 Stipend -> 5.0) */}
        <div className="space-y-1.5">
          <div className="relative w-full h-2.5 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${tierTheme.barFill}`}
              style={{ width: `${evaluation.progressPercent}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-0.5 bg-[var(--md-sys-color-on-surface)]/35"
              style={{ left: `${loanBoundaryPct}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-0.5 bg-[var(--md-sys-color-on-surface)]/35"
              style={{ left: `${stipendBoundaryPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
            <span>2.00</span>
            <span>{t('shield.loanThreshold')}</span>
            <span>{t('shield.stipendThreshold')}</span>
            <span>5.00</span>
          </div>
        </div>

        {/* Clean Unboxed Metadata Summary + Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
            <span>
              {t('shield.stipendLabel')}:{' '}
              <strong className="text-[var(--md-sys-color-on-surface)]">
                {activeStipend ? t('settings.stipendOn') : t('settings.stipendOff')}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t('shield.subjectsLabel')}:{' '}
              <strong className="text-[var(--md-sys-color-on-surface)]">
                {t('settings.subjectCountUnit', { count: activeSubjects })}
              </strong>
            </span>
          </div>

          {!isEditing && (supportsNativeShare || (onPractice && evaluation.tier !== 'safe')) && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
              {supportsNativeShare && (
                <M3Button
                  variant="tonal"
                  size="sm"
                  onClick={handleShareShield}
                  disabled={isSharingShield}
                  icon={
                    isSharingShield ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )
                  }
                  className="w-full sm:w-auto shrink-0"
                >
                  {t('telegram.shareResultBtn')}
                </M3Button>
              )}
              {onPractice && evaluation.tier !== 'safe' && (
                <M3Button
                  variant="filled"
                  size="sm"
                  onClick={handlePracticeClick}
                  icon={<ArrowRight className="w-4 h-4" />}
                  className="w-full sm:w-auto shrink-0"
                >
                  {t('shield.practiceBtn')}
                </M3Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Quick Editor Form */}
      {isEditing && (
        <form
          onSubmit={handleSaveInline}
          className="mt-4 pt-4 border-t border-[var(--md-sys-color-outline-variant)]/45 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="shield-inline-gpa"
                  className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]"
                >
                  {t('settings.currentGpaLabel')}
                </label>
                <span className="text-xs font-bold text-[var(--md-sys-color-primary)] tabular-nums">
                  {clampGpa(draftGpa, settings.currentGpa).toFixed(2)} / 5.00
                </span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  id="shield-inline-gpa"
                  type="range"
                  min={MIN_GPA}
                  max={MAX_GPA}
                  step="0.01"
                  value={clampGpa(draftGpa, settings.currentGpa)}
                  onChange={(e) => setDraftGpa(Number(e.target.value).toFixed(2))}
                  className="flex-1 accent-[var(--md-sys-color-primary)] cursor-pointer"
                />
                <input
                  type="number"
                  aria-label={t('settings.currentGpaLabel')}
                  min={MIN_GPA}
                  max={MAX_GPA}
                  step="0.01"
                  value={draftGpa}
                  onChange={(e) => setDraftGpa(e.target.value)}
                  onBlur={() => setDraftGpa(clampGpa(draftGpa, settings.currentGpa).toFixed(2))}
                  className="w-20 px-2.5 py-2 rounded-[12px] text-sm font-semibold tabular-nums bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] m3-focus-ring"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="shield-inline-subjects"
                className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] block"
              >
                {t('settings.subjectCountLabel')}
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="-"
                  onClick={() => setDraftSubjects((prev) => clampSubjectCount(prev - 1))}
                  className="w-10 h-10 rounded-[12px] bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] flex items-center justify-center hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer m3-focus-ring shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="shield-inline-subjects"
                  type="number"
                  min={MIN_SUBJECTS}
                  max={MAX_SUBJECTS}
                  value={draftSubjects}
                  onChange={(e) => setDraftSubjects(clampSubjectCount(e.target.value, draftSubjects))}
                  className="w-full min-w-[52px] h-10 text-center rounded-[12px] text-sm font-semibold tabular-nums bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] m3-focus-ring"
                />
                <button
                  type="button"
                  aria-label="+"
                  onClick={() => setDraftSubjects((prev) => clampSubjectCount(prev + 1))}
                  className="w-10 h-10 rounded-[12px] bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] flex items-center justify-center hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer m3-focus-ring shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              <M3Switch
                checked={draftStipend}
                onChange={setDraftStipend}
                label={t('settings.stipendStatusLabel')}
              />
              <div>
                <p className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                  {t('settings.stipendStatusLabel')}
                </p>
                <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  {t('settings.stipendStatusDesc')}
                </p>
              </div>
            </div>

            <M3Button
              type="submit"
              variant="filled"
              size="sm"
              icon={<Check className="w-4 h-4" />}
              className="w-full sm:w-auto shrink-0"
            >
              {t('shield.saveBtn')}
            </M3Button>
          </div>
        </form>
      )}

      <M3Snackbar
        message={shareNotice?.message ?? null}
        tone={shareNotice?.tone ?? 'success'}
      />
    </M3Card>
  );
});

export default FinancialShieldCard;
