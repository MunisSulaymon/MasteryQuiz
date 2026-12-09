import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useBeforeLeave } from '../../hooks/useBeforeLeave';
import {
  ArrowLeft,
  Flag,
  ChevronLeft,
  ChevronRight,
  Send,
  Timer,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import { ExamSession, ExamHistory } from '../../types';
import { dataService } from '../../services/dataService';
import { prepareExamQuestions } from '../../utils/examUtils';
import { User } from 'firebase/auth';
import { M3Button, M3Card, M3Dialog } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';
import { TranslationKey } from '../../translations';
import { requestWebViewConfirm } from '../../utils/webViewDialogs';
import { triggerHaptic } from '../../services/telegramService';

interface ExamScreenProps {
  user: User | null;
  params: any;
  onResults: (id: string, data: any) => void;
}

interface ExamOptionButtonProps {
  option: string;
  index: number;
  isSelected: boolean;
  onSelect: (optIndex: number) => void;
}

const ExamOptionButton = React.memo(function ExamOptionButton({
  option,
  index,
  isSelected,
  onSelect,
}: ExamOptionButtonProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(index)}
      aria-pressed={isSelected}
      className={`w-full min-w-0 max-w-full min-h-[54px] p-4 rounded-[18px] text-left transition-all border flex items-center gap-3.5 cursor-pointer m3-focus-ring ${
        isSelected
          ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] shadow-[var(--md-sys-elevation-1)]'
          : 'border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)]/60'
      }`}
    >
      <div
        className={`w-8 h-8 rounded-[10px] flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
          isSelected
            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
            : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]'
        }`}
      >
        {String.fromCharCode(65 + index)}
      </div>
      <span className="text-sm font-medium leading-snug break-words [overflow-wrap:anywhere] min-w-0 flex-1">
        {option}
      </span>
    </button>
  );
});

export default function ExamScreen({ params, onResults }: ExamScreenProps) {
  const { t } = useLanguage();
  const [isLoading, setIsLoading] = useState(true);
  const [session, setSession] = useState<ExamSession | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useBeforeLeave(
    'exam-screen',
    useCallback(async () => {
      if (isSubmitting) return true;
      return requestWebViewConfirm({
        title: t('exam.exit'),
        message: t('exam.leaveConfirm'),
        confirmLabel: t('common.yes'),
        isDestructive: true,
      });
    }, [isSubmitting, t])
  );

  useEffect(() => {
    const packId = params.packId;
    const count = Number(params.count || 30);
    const time = Number(params.time || 60) * 60;
    const type = params.type || 'yakuniy';
    const dist = {
      oson: Number(params.oson || 15),
      orta: Number(params.orta || 55),
      qiyin: Number(params.qiyin || 30),
    };

    if (!packId) {
      setIsLoading(false);
      onResults('cancel', null);
      return;
    }

    initExam(packId, count, time, type, dist);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const initExam = async (packId: string, count: number, time: number, type: any, dist: any) => {
    setIsLoading(true);
    try {
      let allQs = await dataService.getQuestions(packId);
      if (allQs.length === 0) {
        allQs = dataService.getSessiyaCachedQuestions(packId);
      }
      if (allQs.length === 0) {
        onResults('cancel', null);
        return;
      }

      if (dataService.getSettings().sessiyaSurvivalMode) {
        void dataService.prefetchSessiyaQuestions(packId, {
          candidateQuestions: allQs,
          limit: 50,
        });
      }

      const prepared = prepareExamQuestions(allQs, count, dist);

      setSession({
        examType: type,
        questions: prepared,
        answers: new Array(prepared.length).fill(null),
        flags: new Array(prepared.length).fill(false),
        startTime: Date.now(),
        totalTime: time,
        packId,
      });
      setTimeLeft(time);
      setIsLoading(false);

      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current);
            handleAutoSubmit();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err) {
      console.error(err);
      onResults('cancel', null);
    }
  };

  const handleAutoSubmit = () => {
    handleSubmit(true);
  };

  const handleSelectOption = useCallback(
    (optIndex: number) => {
      triggerHaptic('selection');
      setSession((prev) => {
        if (!prev) return prev;
        const newAnswers = [...prev.answers];
        newAnswers[currentIndex] = optIndex;
        return { ...prev, answers: newAnswers };
      });
    },
    [currentIndex]
  );

  const toggleFlag = useCallback(() => {
    triggerHaptic('medium');
    setSession((prev) => {
      if (!prev) return prev;
      const newFlags = [...prev.flags];
      newFlags[currentIndex] = !newFlags[currentIndex];
      return { ...prev, flags: newFlags };
    });
  }, [currentIndex]);

  const handleSubmit = async (_isAuto = false) => {
    if (!session) return;
    setIsSubmitting(true);

    const timeUsed = session.totalTime - timeLeft;
    let correctCount = 0;
    const topicBreakdown: { [topic: string]: { correct: number; total: number } } = {};
    const failedQuestionIds: string[] = [];

    session.questions.forEach((q, idx) => {
      const isCorrect = session.answers[idx] === q.correctIndex;
      const topic = q.topic || 'Boshqa';

      if (!topicBreakdown[topic]) {
        topicBreakdown[topic] = { correct: 0, total: 0 };
      }
      topicBreakdown[topic].total++;

      if (isCorrect) {
        correctCount++;
        topicBreakdown[topic].correct++;
      } else {
        if (q.id) failedQuestionIds.push(q.id);
      }
    });

    const score = Math.round((correctCount / session.questions.length) * 100);
    let grade = "A'lo";
    let ects = 'A';

    if (score >= 90) {
      grade = "A'lo";
      ects = 'A';
    } else if (score >= 70) {
      grade = 'Yaxshi';
      ects = 'B';
    } else if (score >= 55) {
      grade = 'Qoniqarli';
      ects = 'C';
    } else {
      grade = 'Qoniqarsiz';
      ects = 'F';
    }

    const config = {
      questionCount: session.questions.length,
      timeLimit: session.totalTime / 60,
      difficulties: { oson: 0, orta: 0, qiyin: 0 },
    };

    const searchParams = new URLSearchParams(location.search);
    config.difficulties = {
      oson: Number(searchParams.get('oson') || 15),
      orta: Number(searchParams.get('orta') || 55),
      qiyin: Number(searchParams.get('qiyin') || 30),
    };

    const historyRecord: ExamHistory = {
      id: Math.random().toString(36).substring(2, 11),
      packId: session.packId,
      examType: session.examType,
      totalQuestions: session.questions.length,
      correctCount,
      score,
      grade,
      ects,
      timeUsed,
      timeTotal: session.totalTime,
      topicBreakdown,
      failedQuestionIds,
      createdAt: Date.now(),
      config,
    };

    try {
      await dataService.saveExamResult(historyRecord);
      const answeredCount = session.answers.filter((a) => a !== null).length;
      if (answeredCount > 0) {
        dataService.recordAnsweredQuestions(answeredCount);
      }
      onResults(historyRecord.id, historyRecord);
    } catch (err) {
      console.error(err);
      setIsSubmitting(false);
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const examTypeName = useMemo(() => {
    if (!session) return '';
    return session.examType === 'joriy' ||
      session.examType === 'oraliq' ||
      session.examType === 'yakuniy' ||
      session.examType === 'custom'
      ? t(`exam.type.${session.examType}` as TranslationKey)
      : session.examType;
  }, [session?.examType, t]);

  if (isLoading || !session) {
    return (
      <div className="min-h-full flex-1 bg-[var(--md-sys-color-background)] flex flex-col items-center justify-center p-6 text-center gap-4">
        <Loader2 className="w-11 h-11 text-[var(--md-sys-color-primary)] animate-spin" />
        <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {t('exam.preparing')}
        </p>
      </div>
    );
  }

  const currentQuestion = session.questions[currentIndex];
  const timerWarning = timeLeft < 300;
  const timerCritical = timeLeft < 60;

  return (
    <div className="flex-1 w-full max-w-full min-w-0 overflow-x-hidden bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)] flex flex-col">
      {/* Frosted Glass Top Bar */}
      <header className="m3-glass border-t-0 border-l-0 border-r-0 w-full max-w-full min-w-0 overflow-hidden px-3 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2 sticky top-0 shrink-0 z-40">
        <button
          type="button"
          onClick={async () => {
            const confirmed = await requestWebViewConfirm({
              title: t('exam.exit'),
              message: t('exam.leaveConfirm'),
              confirmLabel: t('common.yes'),
              isDestructive: true,
            });
            if (confirmed) {
              onResults('cancel', null);
            }
          }}
          className="inline-flex items-center gap-2 shrink-0 min-h-[40px] px-3 rounded-full text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-on-error-container)] transition-colors cursor-pointer m3-focus-ring"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">{t('exam.exit')}</span>
        </button>

        <div className="flex flex-col items-center min-w-0 flex-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
            {session.examType === 'custom'
              ? examTypeName
              : t('exam.typeControl', { type: examTypeName })}
          </span>
          <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] tabular-nums">
            {t('exam.questionCounter', {
              current: currentIndex + 1,
              total: session.questions.length,
            })}
          </span>
        </div>

        <div
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-sm font-bold tabular-nums transition-colors ${
            timerCritical
              ? 'bg-[var(--md-sys-color-error-container)] border-[var(--md-sys-color-error)]/40 text-[var(--md-sys-color-on-error-container)]'
              : timerWarning
                ? 'bg-[var(--md-sys-color-tertiary-container)] border-[var(--md-sys-color-warning)]/40 text-[var(--md-sys-color-on-tertiary-container)]'
                : 'bg-[var(--md-sys-color-secondary-container)] border-transparent text-[var(--md-sys-color-on-secondary-container)]'
          }`}
        >
          <Timer className="w-4 h-4" />
          <span className="font-mono">{formatTime(timeLeft)}</span>
        </div>
      </header>

      {/* Solid High-Contrast Question & Options Area */}
      <main className="flex-1 max-w-2xl mx-auto w-full min-w-0 overflow-x-hidden px-4 sm:px-6 py-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentIndex}
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.16 }}
            className="space-y-4 w-full min-w-0"
          >
            <M3Card variant="elevated" className="w-full min-w-0 overflow-hidden p-5 sm:p-8">
              <h2 className="text-base sm:text-lg font-bold text-[var(--md-sys-color-on-surface)] leading-relaxed break-words [overflow-wrap:anywhere]">
                {currentQuestion.text}
              </h2>
            </M3Card>

            <div className="space-y-2.5 w-full min-w-0">
              {currentQuestion.options.map((opt, i) => (
                <ExamOptionButton
                  key={`${currentQuestion.id || currentIndex}-opt-${i}`}
                  option={opt}
                  index={i}
                  isSelected={session.answers[currentIndex] === i}
                  onSelect={handleSelectOption}
                />
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Frosted Glass Bottom Navigation & Question Strip */}
      <footer className="m3-glass border-b-0 border-l-0 border-r-0 p-3 sm:p-4 sticky bottom-0 shrink-0 z-40">
        <div className="max-w-4xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <M3Button
              variant="outlined"
              size="sm"
              className="flex-[2]"
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentIndex === 0}
              icon={<ChevronLeft className="w-4 h-4" />}
            >
              <span className="hidden xs:inline">{t('exam.prev')}</span>
            </M3Button>

            <M3Button
              variant={session.flags[currentIndex] ? 'filled' : 'tonal'}
              size="sm"
              className="flex-[2]"
              onClick={toggleFlag}
              icon={<Flag className={`w-4 h-4 ${session.flags[currentIndex] ? 'fill-current' : ''}`} />}
            >
              <span className="hidden xs:inline">{t('exam.flag')}</span>
            </M3Button>

            <M3Button
              variant="tonal"
              size="sm"
              className="flex-[2]"
              onClick={() => setCurrentIndex((prev) => Math.min(session.questions.length - 1, prev + 1))}
              disabled={currentIndex === session.questions.length - 1}
            >
              <span className="hidden xs:inline">{t('exam.next')}</span>
              <ChevronRight className="w-4 h-4" />
            </M3Button>

            <M3Button
              variant="destructive"
              size="sm"
              className="flex-[3]"
              onClick={() => setShowConfirmSubmit(true)}
              icon={<Send className="w-4 h-4" />}
            >
              {t('exam.finish')}
            </M3Button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {session.questions.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setCurrentIndex(i);
                }}
                aria-label={t('exam.questionAria', { num: i + 1 })}
                className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 text-xs font-bold tabular-nums transition-all border cursor-pointer m3-focus-ring ${
                  currentIndex === i
                    ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-primary)]/30'
                    : session.flags[i]
                      ? 'bg-[var(--md-sys-color-warning)] border-transparent text-white'
                      : session.answers[i] !== null
                        ? 'bg-[var(--md-sys-color-primary)] border-transparent text-[var(--md-sys-color-on-primary)]'
                        : 'bg-[var(--md-sys-color-surface-container)] border-transparent text-[var(--md-sys-color-on-surface-variant)]'
                }`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* Confirmation Dialog */}
      <AnimatePresence>
        {showConfirmSubmit && (
          <M3Dialog
            isOpen={showConfirmSubmit}
            onClose={() => setShowConfirmSubmit(false)}
            title={t('exam.confirmFinishTitle')}
            subtitle={t('exam.confirmFinishSubtitle')}
            icon={<AlertTriangle className="w-5 h-5" />}
            maxWidthClass="max-w-md"
          >
            <div className="p-6 space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between p-3.5 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--md-sys-color-success)]" />
                    {t('exam.answered')}
                  </span>
                  <span className="font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                    {t('common.countUnit', { count: session.answers.filter((a) => a !== null).length })}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3.5 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] flex items-center gap-2">
                    <Flag className="w-4 h-4 text-[var(--md-sys-color-warning)]" />
                    {t('exam.flagged')}
                  </span>
                  <span className="font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                    {t('common.countUnit', { count: session.flags.filter((f) => f).length })}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3.5 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-[var(--md-sys-color-error)]" />
                    {t('exam.unanswered')}
                  </span>
                  <span className="font-bold text-[var(--md-sys-color-error)] tabular-nums">
                    {t('common.countUnit', { count: session.answers.filter((a) => a === null).length })}
                  </span>
                </div>
              </div>

              <div className="flex gap-3">
                <M3Button
                  variant="text"
                  size="md"
                  className="flex-1"
                  onClick={() => setShowConfirmSubmit(false)}
                >
                  {t('exam.continue')}
                </M3Button>
                <M3Button
                  variant="filled"
                  size="md"
                  className="flex-1"
                  onClick={() => handleSubmit()}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : t('exam.finish')}
                </M3Button>
              </div>
            </div>
          </M3Dialog>
        )}
      </AnimatePresence>
    </div>
  );
}
