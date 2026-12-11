import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Trophy,
  ArrowLeft,
  BookOpen,
  LayoutGrid,
  ChevronRight,
  Loader2,
  AlertTriangle,
  Clock,
  Target,
  RotateCcw,
  Brain,
  CheckCircle,
  Send,
  Share2,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';
import { dataService } from '../../services/dataService';
import { ExamHistory, QuizPack } from '../../types';
import { useNavigation } from '../../context/NavigationContext';
import { M3Button, M3Card, M3Dialog, M3Snackbar } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';
import { TranslationKey } from '../../translations';
import {
  canUseTelegramShareMessage,
  createShareSession,
  shareDeckWithTelegram,
  sharePreparedMessageWithTelegram,
} from '../../services/telegramService';
import {
  isExamScoreStipendSafe,
  projectGpaFromExamScore,
} from '../../utils/scholarshipUtils';

export interface ExamResultsProps {
  params: any;
  onBack: () => void;
  packName?: string;
  onShareDeck?: (packId: string, customText?: string) => void | Promise<void>;
}

export default function ExamResults({ params, packName, onShareDeck }: ExamResultsProps) {
  const { push, pop, reset } = useNavigation();
  const { t, language } = useLanguage();
  const historyId = params?.id;
  const hasFullResult = typeof params?.score === 'number';
  const [history, setHistory] = useState<ExamHistory | null>(
    hasFullResult ? (params as ExamHistory) : null
  );
  const [isLoading, setIsLoading] = useState(!hasFullResult);
  const [isCreatingWeak, setIsCreatingWeak] = useState(false);
  const [isSharingResult, setIsSharingResult] = useState(false);
  const [showToast, setShowToast] = useState<string | null>(null);
  const [showConfirmUpdate, setShowConfirmUpdate] = useState(false);
  const [subjectCount, setSubjectCount] = useState<number>(() => dataService.getSettings().subjectCount);
  const supportsNativeShare = canUseTelegramShareMessage();

  const locale = language === 'en' ? 'en-US' : 'uz-UZ';

  useEffect(() => {
    const syncSettings = () => setSubjectCount(dataService.getSettings().subjectCount);
    window.addEventListener('masteryquiz:settings-changed', syncSettings);
    return () => window.removeEventListener('masteryquiz:settings-changed', syncSettings);
  }, []);

  useEffect(() => {
    if (!hasFullResult && historyId) {
      fetchHistory();
    } else if (!hasFullResult && !historyId) {
      setIsLoading(false);
    }
  }, [historyId, hasFullResult]);

  const fetchHistory = async () => {
    if (!historyId) return;
    setIsLoading(true);
    try {
      const data = await dataService.getExamHistoryItem(historyId);
      if (data) setHistory(data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleStudyWeak = useCallback(
    async (forceUpdate = false) => {
      if (!history || !historyId) return;

      if (!forceUpdate) {
        const existing = await dataService.findWeakPackByExamId(historyId);
        if (existing) {
          setShowConfirmUpdate(true);
          return;
        }
      }

      setIsCreatingWeak(true);
      try {
        if (forceUpdate) {
          const existing = await dataService.findWeakPackByExamId(historyId);
          if (existing) {
            await dataService.deletePack(existing.id);
          }
        }

        const dateStr = new Date(history.createdAt || Date.now()).toLocaleDateString(locale);
        const generatedWeakName = t('results.weakPackName', { date: dateStr });

        const allQuestions = await dataService.getQuestions(history.packId);
        const failedQuestions = allQuestions.filter((q) => history.failedQuestionIds.includes(q.id!));

        if (failedQuestions.length === 0) {
          setShowToast(t('results.noWeakQuestions'));
          setTimeout(() => setShowToast(null), 3000);
          setIsCreatingWeak(false);
          return;
        }

        const weakPackId = Math.random().toString(36).substring(2, 11);
        const weakPack: QuizPack = {
          id: weakPackId,
          name: generatedWeakName,
          color: 'rose',
          questionCount: failedQuestions.length,
          createdAt: Date.now(),
          lastStudied: Date.now(),
          deleteAt: null,
          setSize: 20,
          inputText: '',
          examId: historyId,
        } as any;

        await dataService.savePack(weakPack);
        await dataService.saveQuestions(weakPackId, failedQuestions);

        setShowToast(t('results.weakAddedToast', { count: failedQuestions.length }));
        setTimeout(() => {
          reset('packs');
        }, 2000);
      } catch (err) {
        console.error(err);
        setShowToast(t('errors.retryTryAgain'));
        setTimeout(() => setShowToast(null), 3000);
      } finally {
        setIsCreatingWeak(false);
        setShowConfirmUpdate(false);
      }
    },
    [history, historyId, locale, reset, t]
  );

  const handleRetry = useCallback(() => {
    if (!history || !history.config) return;
    const config = {
      packId: history.packId,
      type: history.examType,
      count: history.config.questionCount,
      time: history.config.timeLimit,
      oson: history.config.difficulties.oson,
      orta: history.config.difficulties.orta,
      qiyin: history.config.difficulties.qiyin,
    };
    push('exam-run', config);
  }, [history, push]);

  const handleShareDeck = useCallback(async () => {
    if (!history?.packId) return;
    let resolvedCount = history.totalQuestions || 0;
    try {
      const qs = await dataService.getQuestions(history.packId);
      if (qs.length > 0) resolvedCount = qs.length;
    } catch {}
    const text = packName
      ? t('telegram.shareDeckWithCount', { name: packName, count: resolvedCount })
      : t('telegram.shareQuizGeneric');
    if (onShareDeck) {
      await onShareDeck(history.packId, text);
      return;
    }
    const result = await shareDeckWithTelegram({
      deckId: history.packId,
      deckName: packName,
      text,
    });
    if (result.method === 'clipboard') {
      setShowToast(t('telegram.linkCopied'));
      setTimeout(() => setShowToast(null), 2600);
    } else if (result.method === 'failed') {
      setShowToast(t('telegram.shareFailed'));
      setTimeout(() => setShowToast(null), 2600);
    }
  }, [history, onShareDeck, packName, t]);

  const handleShareNativeResult = useCallback(async () => {
    if (!history || isSharingResult) return;
    setIsSharingResult(true);
    try {
      let shareId: string | undefined;
      if (history.packId) {
        try {
          const allPacks = await dataService.getPacks();
          const targetPack = allPacks.find((p) => p.id === history.packId);
          if (targetPack) {
            const payload = await dataService.prepareDeckSharePayload(targetPack);
            if (payload && payload.questions.length > 0) {
              const created = await createShareSession(payload);
              shareId = created.shareId;
            }
          }
        } catch {
          // Optional share link enrichment; fallback gracefully to score card without link
        }
      }

      const res = await sharePreparedMessageWithTelegram({
        type: 'exam',
        score: history.score,
        deckName: packName || 'MasteryQuiz',
        shareId,
        language,
      });

      if (res.ok) {
        setShowToast(t('telegram.resultSharedToast'));
        setTimeout(() => setShowToast(null), 2600);
      } else if (!res.cancelled) {
        setShowToast(t('telegram.shareFailed'));
        setTimeout(() => setShowToast(null), 2600);
      }
    } finally {
      setIsSharingResult(false);
    }
  }, [history, isSharingResult, language, packName, t]);

  const derivedResults = useMemo(() => {
    if (!history) return null;
    const gradeKey = `results.grade.${history.ects}` as TranslationKey;
    const localizedGrade =
      history.ects === 'A' || history.ects === 'B' || history.ects === 'C' || history.ects === 'F'
        ? t(gradeKey)
        : history.grade;

    const projectedGpa = projectGpaFromExamScore(history.score);
    const projectedGpaStr = projectedGpa.toFixed(2);
    const isStipendSafe = isExamScoreStipendSafe(history.score);
    const formattedCreatedAt = new Date(history.createdAt || Date.now()).toLocaleString(locale);
    const formattedTimeUsed = formatTime(history.timeUsed);

    const topicEntries = Object.entries(history.topicBreakdown || {})
      .map(([topic, data]) => {
        const typedData = data as { correct: number; total: number };
        const percentage =
          typedData.total > 0 ? Math.round((typedData.correct / typedData.total) * 100) : 0;
        const displayTopic =
          topic === 'Boshqa' || topic === 'Boşqa' || topic === 'Other'
            ? t('exam.otherTopic')
            : topic;
        return {
          topic,
          displayTopic,
          correct: typedData.correct,
          total: typedData.total,
          percentage,
        };
      })
      .sort((a, b) => a.percentage - b.percentage);

    return {
      localizedGrade,
      projectedGpaStr,
      isStipendSafe,
      formattedCreatedAt,
      formattedTimeUsed,
      topicEntries,
    };
  }, [history, locale, t]);

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-[var(--md-sys-color-primary)] animate-spin" />
      </div>
    );
  }

  if (!history || !derivedResults) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-[20px] bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] flex items-center justify-center mb-5">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h1 className="m3-headline text-2xl text-[var(--md-sys-color-on-surface)] mb-2">
          {t('common.errorTitle')}
        </h1>
        <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] mb-6">
          {t('results.loadError')}
        </p>
        <M3Button variant="filled" onClick={() => pop()}>
          {t('quiz.backToDashboard')}
        </M3Button>
      </div>
    );
  }

  const {
    localizedGrade,
    projectedGpaStr,
    isStipendSafe,
    formattedCreatedAt,
    formattedTimeUsed,
    topicEntries,
  } = derivedResults;

  return (
    <div className="min-h-full flex-1 w-full max-w-full min-w-0 overflow-x-hidden pb-[calc(5.5rem+var(--tg-safe-bottom,0px))]">
      <main className="max-w-xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        <div className="text-center">
          <span className="m3-label text-xs uppercase tracking-widest text-[var(--md-sys-color-secondary)]">
            {t('results.title')}
          </span>
          <p className="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] mt-0.5 tabular-nums">
            {formattedCreatedAt}
          </p>
        </div>

        {/* Score Header Card */}
        <M3Card variant="elevated" className="p-8 sm:p-10 text-center relative overflow-hidden">
          <div className="relative z-10">
            <div className="w-20 h-20 bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] rounded-[24px] flex items-center justify-center mx-auto mb-5">
              <Trophy className="w-10 h-10" />
            </div>

            <div className="flex flex-col gap-1 mb-6">
              <span className="m3-display text-5xl text-[var(--md-sys-color-on-surface)] tabular-nums">
                {history.score}%
              </span>
              <span className="m3-label text-xs uppercase tracking-widest text-[var(--md-sys-color-success)] tabular-nums">
                {t('results.correctRatio', {
                  correct: history.correctCount,
                  total: history.totalQuestions,
                })}
              </span>
            </div>

            <div className="inline-flex flex-col items-center gap-0.5 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] px-7 py-3 rounded-[18px]">
              <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                {t('results.ectsLabel')}
              </span>
              <span className="m3-title text-lg uppercase">
                {localizedGrade} ({history.ects})
              </span>
            </div>

            {/* Projected GPA & Stipend Shield Assessment */}
            <div className="mt-6 pt-5 border-t border-[var(--md-sys-color-outline-variant)]/45 text-left flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 mt-0.5 ${
                  isStipendSafe
                    ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]'
                    : 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
                }`}
              >
                {isStipendSafe ? (
                  <ShieldCheck className="w-5 h-5" />
                ) : (
                  <ShieldAlert className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <p
                  className={`text-sm font-semibold leading-relaxed tabular-nums ${
                    isStipendSafe
                      ? 'text-[var(--md-sys-color-success)]'
                      : 'text-[var(--md-sys-color-error)]'
                  }`}
                >
                  {isStipendSafe
                    ? t('results.projectedSafe', { gpa: projectedGpaStr })
                    : t('results.projectedRisk', { gpa: projectedGpaStr })}
                </p>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                  {t('results.stipendCutoffHint', { subjects: subjectCount })}
                </p>
              </div>
            </div>
          </div>
        </M3Card>

        {/* Stats Grid */}
        <div className="flex flex-col sm:flex-row gap-3.5 w-full min-w-0">
          <M3Card variant="elevated" className="p-5 flex items-center gap-3.5 flex-1 min-w-0 w-full">
            <div className="w-11 h-11 bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] rounded-[14px] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                {t('results.timeUsed')}
              </p>
              <p className="m3-title text-base text-[var(--md-sys-color-on-surface)] tabular-nums">
                {formattedTimeUsed}
              </p>
            </div>
          </M3Card>

          <M3Card variant="elevated" className="p-5 flex items-center gap-3.5 flex-1 min-w-0 w-full">
            <div className="w-11 h-11 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] rounded-[14px] flex items-center justify-center shrink-0">
              <Target className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                {t('results.avgAccuracy')}
              </p>
              <p className="m3-title text-base text-[var(--md-sys-color-on-surface)] tabular-nums">
                {history.score}%
              </p>
            </div>
          </M3Card>
        </div>

        {/* Topic Breakdown */}
        <div className="space-y-3">
          <h3 className="m3-label text-xs uppercase tracking-widest text-[var(--md-sys-color-on-surface-variant)] px-1">
            {t('results.topicBreakdown')}
          </h3>
          <div className="space-y-2.5">
            {topicEntries.map(({ topic, displayTopic, correct, total, percentage }) => (
              <M3Card key={topic} variant="elevated" className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-semibold text-[var(--md-sys-color-on-surface)] text-sm">
                    #{displayTopic}
                  </span>
                  <span
                    className={`text-xs font-semibold px-3 py-0.5 rounded-full tabular-nums ${
                      percentage >= 70
                        ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]'
                        : percentage >= 55
                          ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]'
                          : 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
                    }`}
                  >
                    {percentage}%
                  </span>
                </div>
                <div className="w-full h-2 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${percentage}%` }}
                    className={`h-full rounded-full ${
                      percentage >= 70
                        ? 'bg-[var(--md-sys-color-success)]'
                        : percentage >= 55
                          ? 'bg-[var(--md-sys-color-warning)]'
                          : 'bg-[var(--md-sys-color-error)]'
                    }`}
                  />
                </div>
                <div className="mt-3 flex justify-between items-center gap-2">
                  <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                    {t('results.topicStats', {
                      correct,
                      total,
                    })}
                  </p>
                  {percentage < 70 && (
                    <button
                      type="button"
                      onClick={() => push('selection', { packId: history.packId, topic })}
                      className="text-xs font-semibold text-[var(--md-sys-color-primary)] inline-flex items-center gap-1 hover:underline cursor-pointer m3-focus-ring rounded"
                    >
                      {t('results.studyTopic')}
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </M3Card>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-3 pt-2">
          {history.failedQuestionIds.length > 0 && (
            <M3Button
              variant="tonal"
              size="lg"
              fullWidth
              onClick={() => handleStudyWeak()}
              disabled={isCreatingWeak}
              icon={isCreatingWeak ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
            >
              {isCreatingWeak ? t('results.creatingWeak') : t('results.studyWeak')}
            </M3Button>
          )}

          <M3Button variant="filled" size="lg" fullWidth onClick={handleRetry} icon={<RotateCcw className="w-4 h-4" />}>
            {t('common.retry')}
          </M3Button>

          {supportsNativeShare && (
            <M3Button
              variant="tonal"
              size="lg"
              fullWidth
              onClick={handleShareNativeResult}
              disabled={isSharingResult}
              icon={
                isSharingResult ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )
              }
            >
              {t('telegram.shareResultBtn')}
            </M3Button>
          )}

          <M3Button
            variant="tonal"
            size="lg"
            fullWidth
            onClick={handleShareDeck}
            icon={<Send className="w-4 h-4" />}
          >
            {t('packs.shareBtn')}
          </M3Button>

          <M3Button
            variant="elevated"
            size="lg"
            fullWidth
            onClick={() => pop()}
            icon={<LayoutGrid className="w-4 h-4" />}
          >
            {t('quiz.backToDashboard')}
          </M3Button>

          <div className="flex flex-col sm:flex-row gap-3 w-full min-w-0">
            <M3Button
              variant="outlined"
              fullWidth
              onClick={() => reset('landing')}
              icon={<ArrowLeft className="w-4 h-4" />}
            >
              {t('results.mainMenu')}
            </M3Button>
            <M3Button
              variant="tonal"
              fullWidth
              onClick={() => push('selection', { packId: history.packId })}
              icon={<BookOpen className="w-4 h-4" />}
            >
              {t('results.study')}
            </M3Button>
          </div>
        </div>
      </main>

      {/* Confirmation Dialog */}
      <M3Dialog
        isOpen={showConfirmUpdate}
        onClose={() => setShowConfirmUpdate(false)}
        title={t('results.weakExistsTitle')}
        icon={<AlertTriangle className="w-5 h-5" />}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-3">
            <M3Button variant="text" onClick={() => setShowConfirmUpdate(false)}>
              {t('common.cancel')}
            </M3Button>
            <M3Button variant="filled" onClick={() => handleStudyWeak(true)}>
              {t('common.update')}
            </M3Button>
          </div>
        }
      >
        <div className="p-6">
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
            {t('results.weakExistsDesc')}
          </p>
        </div>
      </M3Dialog>

      {/* Toast */}
      <M3Snackbar
        message={showToast}
        tone="success"
        icon={<CheckCircle className="w-4 h-4" />}
      />
    </div>
  );
}
