import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useBeforeLeave } from '../../hooks/useBeforeLeave';
import {
  ArrowLeft,
  ClipboardList,
  Play,
  Timer,
  CheckCircle2,
  XCircle,
  Trophy,
  Home,
  Shuffle,
  ShieldAlert,
  Sparkles,
  ArrowRight,
  Flag,
} from 'lucide-react';
import { ConfidenceRating, Question, QuizSession } from '../../types';
import { shuffleArray } from '../../utils';
import { triggerHaptic } from '../../services/telegramService';
import {
  dataService,
  triggerFeedback,
  getFlaggedQuestions,
  saveFlaggedQuestion,
} from '../../services/dataService';
import { M3Button, M3Card, M3Dialog, M3Snackbar } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';
import { requestWebViewConfirm } from '../../utils/webViewDialogs';
import { useTelegramOptional } from '../../context/TelegramContext';

interface QuizViewProps {
  session: QuizSession;
  onComplete: (s: QuizSession) => void;
  onBack: () => void;
  onUpdateQuestion: (q: Question) => void;
  title?: string;
  isWeakPack?: boolean;
  isMistakeClinic?: boolean;
}

type StudyPhase = 'pretest' | 'pretest-complete' | 'study';

interface FeedbackMeta {
  status: 'correct' | 'wrong';
  selectedOption: string | null;
  confidence?: ConfidenceRating;
  newBox: 1 | 2 | 3;
  intervalHours: number;
  isHypercorrection: boolean;
  isPretest?: boolean;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

interface OptionButtonProps {
  option: string;
  label: string;
  displayText: string;
  isCorrect: boolean;
  isSelectedWrong: boolean;
  hasFeedback: boolean;
  onSelectOption: (option: string) => void;
}

const OptionButton = React.memo(function OptionButton({
  option,
  label,
  displayText,
  isCorrect,
  isSelectedWrong,
  hasFeedback,
  onSelectOption,
}: OptionButtonProps) {
  let cardStyle =
    'bg-[var(--md-sys-color-surface-container-lowest)] border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)]';
  let badgeStyle =
    'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]';

  if (hasFeedback) {
    if (isCorrect) {
      cardStyle =
        'bg-[var(--md-sys-color-success-container)] border-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success-container)]';
      badgeStyle = 'bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success)]';
    } else if (isSelectedWrong) {
      cardStyle =
        'bg-[var(--md-sys-color-error-container)] border-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-error-container)]';
      badgeStyle = 'bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-error)]';
    } else {
      cardStyle =
        'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)]/40 text-[var(--md-sys-color-on-surface-variant)] opacity-50';
    }
  }

  return (
    <button
      type="button"
      onClick={() => onSelectOption(option)}
      disabled={hasFeedback}
      className={`group relative w-full min-w-0 max-w-full min-h-[52px] p-3 sm:p-4 text-left rounded-[16px] sm:rounded-[18px] border transition-all flex items-center gap-3 active:scale-[0.99] cursor-pointer disabled:cursor-default m3-focus-ring shadow-[var(--md-sys-elevation-1)] ${cardStyle}`}
    >
      <span
        className={`flex-shrink-0 w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-[10px] sm:rounded-[12px] font-bold text-xs sm:text-sm transition-colors ${badgeStyle}`}
      >
        {label}
      </span>
      <span className="text-sm sm:text-base font-semibold leading-relaxed break-words wrap-anywhere min-w-0 flex-1">
        {displayText}
      </span>

      {hasFeedback && isCorrect && (
        <CheckCircle2 className="flex-shrink-0 w-5 h-5 text-[var(--md-sys-color-success)]" />
      )}
      {isSelectedWrong && (
        <XCircle className="flex-shrink-0 w-5 h-5 text-[var(--md-sys-color-error)]" />
      )}
    </button>
  );
});

export default function QuizView({
  session,
  onComplete,
  onBack,
  onUpdateQuestion,
  title,
  isWeakPack,
  isMistakeClinic,
}: QuizViewProps) {
  const { t } = useLanguage();
  const tgCtx = useTelegramOptional();
  const hasNativeBack = Boolean(tgCtx?.isTelegram && tgCtx.tg?.BackButton);
  const [userSettings, setUserSettings] = useState(() => dataService.getSettings());
  const isConfidenceGradingEnabled = Boolean(userSettings.enableConfidenceGrading);
  const initialTimerVal = userSettings.questionTimer > 0 ? userSettings.questionTimer : 0;

  useEffect(() => {
    const syncSettings = () => setUserSettings(dataService.getSettings());
    window.addEventListener('masteryquiz:settings-changed', syncSettings);
    return () => window.removeEventListener('masteryquiz:settings-changed', syncSettings);
  }, []);

  const isClinicSession = Boolean(isMistakeClinic || session.isMistakeClinic);

  const pretestQuestions = useMemo(() => {
    if (session.pretestEnabled && session.mode === 'leitner' && session.questions.length > 0) {
      return session.questions.slice(0, Math.min(5, session.questions.length));
    }
    return [];
  }, [session.pretestEnabled, session.mode, session.questions]);

  const [phase, setPhase] = useState<StudyPhase>(() =>
    pretestQuestions.length > 0 ? 'pretest' : 'study'
  );
  const [pretestIndex, setPretestIndex] = useState(0);

  const [questions, setQuestions] = useState<Question[]>(() => [...session.questions]);
  const questionsRef = useRef<Question[]>(questions);
  questionsRef.current = questions;

  const [currentQueue, setCurrentQueue] = useState<Question[]>([]);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);
  const [shuffledOptions, setShuffledOptions] = useState<string[]>([]);
  const [selectedConfidence, setSelectedConfidence] = useState<ConfidenceRating | null>(null);
  const [feedbackMeta, setFeedbackMeta] = useState<FeedbackMeta | null>(null);
  const [timer, setTimer] = useState(initialTimerVal);
  const [rounds, setRounds] = useState(session.rounds || 1);
  const [isCelebration, setIsCelebration] = useState(false);
  const [isFlagDialogOpen, setIsFlagDialogOpen] = useState(false);
  const [selectedFlagReason, setSelectedFlagReason] = useState<string | null>(null);
  const [flagToastMessage, setFlagToastMessage] = useState<string | null>(null);
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<Set<string>>(
    () => new Set(getFlaggedQuestions().map((entry) => entry.id))
  );
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const flagToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (flagToastTimerRef.current) clearTimeout(flagToastTimerRef.current);
    };
  }, []);

  const flagOptions = useMemo(
    () => [
      { value: 'Two identical answers', label: t('quiz.flagReasonIdentical') },
      { value: 'Not in syllabus', label: t('quiz.flagReasonSyllabus') },
      { value: 'Spelling/Grammar error', label: t('quiz.flagReasonSpelling') },
      { value: 'Ambiguous', label: t('quiz.flagReasonAmbiguous') },
    ],
    [t]
  );

  const handleOpenFlagDialog = useCallback(() => {
    triggerHaptic('selection');
    setSelectedFlagReason(null);
    setIsFlagDialogOpen(true);
  }, []);

  const handleCloseFlagDialog = useCallback(() => {
    setIsFlagDialogOpen(false);
    setSelectedFlagReason(null);
  }, []);

  const handleSubmitFlag = useCallback(() => {
    if (!activeQuestion || !selectedFlagReason) return;
    triggerHaptic('medium');
    saveFlaggedQuestion({
      id: activeQuestion.id,
      reason: selectedFlagReason,
      timestamp: Date.now(),
    });
    setFlaggedQuestionIds((prev) => {
      const next = new Set(prev);
      next.add(activeQuestion.id);
      return next;
    });
    setIsFlagDialogOpen(false);
    setSelectedFlagReason(null);
    setFlagToastMessage(t('quiz.flagSuccessToast'));
    if (flagToastTimerRef.current) clearTimeout(flagToastTimerRef.current);
    flagToastTimerRef.current = setTimeout(() => {
      setFlagToastMessage(null);
    }, 2800);
  }, [activeQuestion, selectedFlagReason, t]);

  const masteredCount = useMemo(() => questions.filter((q) => q.box === 3).length, [questions]);
  const total = questions.length;

  useBeforeLeave(
    'quiz-view',
    useCallback(async () => {
      if (masteredCount === total || isCelebration) return true;
      return requestWebViewConfirm({
        title: t('common.confirm'),
        message: t('quiz.leaveConfirm'),
        confirmLabel: t('common.yes'),
        isDestructive: false,
      });
    }, [masteredCount, total, isCelebration, t])
  );

  // Initialize pretest view when in pretest phase
  useEffect(() => {
    if (phase !== 'pretest') return;
    const targetQ = pretestQuestions[pretestIndex];
    if (!targetQ) {
      setPhase('pretest-complete');
      return;
    }
    setActiveQuestion(targetQ);
    setShuffledOptions(shuffleArray(targetQ.options));
    setSelectedConfidence(null);
    setFeedbackMeta(null);
    setTimer(initialTimerVal);
  }, [phase, pretestIndex, pretestQuestions, initialTimerVal]);

  const initQueue = useCallback(() => {
    const latestQuestions = questionsRef.current;

    if (session.mode === 'quick-test') {
      const queue = shuffleArray<Question>([...latestQuestions]);
      if (queue.length === 0) {
        onComplete({ ...session, questions: latestQuestions, rounds: 1, endTime: Date.now() });
        return;
      }
      const next = queue[0];
      const rest = queue.slice(1);
      setActiveQuestion(next);
      setCurrentQueue(rest);
      setShuffledOptions(shuffleArray(next.options));
      setSelectedConfidence(null);
      setFeedbackMeta(null);
      setTimer(initialTimerVal);
      return;
    }

    const box1 = latestQuestions.filter((q) => q.box === 1);
    const box2 = latestQuestions.filter((q) => q.box === 2);

    const queue: Question[] = [...shuffleArray<Question>(box1), ...shuffleArray<Question>(box2)];

    if (queue.length === 0) {
      if (isWeakPack || isClinicSession) {
        setIsCelebration(true);
      } else {
        onComplete({ ...session, questions: latestQuestions, rounds, endTime: Date.now() });
      }
      return;
    }

    const next = queue[0];
    const rest = queue.slice(1);

    setActiveQuestion(next);
    setCurrentQueue(rest);
    setShuffledOptions(shuffleArray(next.options));
    setSelectedConfidence(null);
    setFeedbackMeta(null);
    setTimer(initialTimerVal);
  }, [rounds, onComplete, session, isWeakPack, isClinicSession, initialTimerVal]);

  useEffect(() => {
    if (phase === 'study') {
      initQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, rounds, session.setId]);

  const handleAnswerRef = useRef<(ans: string | null) => void>(() => {});

  const handleAnswer = useCallback(
    (answer: string | null) => {
      if (feedbackMeta || !activeQuestion) return;
      if (timerRef.current) clearInterval(timerRef.current);

      const isCorrect = answer === activeQuestion.correctAnswer;
      triggerFeedback(isCorrect ? 'success' : 'error');

      // Cold Pretest branch: zero Leitner penalty, prime memory and advance
      if (phase === 'pretest') {
        setFeedbackMeta({
          status: isCorrect ? 'correct' : 'wrong',
          selectedOption: answer,
          newBox: activeQuestion.box,
          intervalHours: activeQuestion.intervalHours || 24,
          isHypercorrection: false,
          isPretest: true,
        });

        setTimeout(() => {
          if (pretestIndex + 1 < pretestQuestions.length) {
            setPretestIndex((idx) => idx + 1);
          } else {
            setFeedbackMeta(null);
            setActiveQuestion(null);
            setPhase('pretest-complete');
          }
        }, 1600);
        return;
      }

      if (answer !== null) {
        dataService.recordAnsweredQuestions(1);
      }

      const now = Date.now();
      const prevBox = (activeQuestion.leitnerBox ?? activeQuestion.box ?? 1) as 1 | 2 | 3;
      const prevLapses = activeQuestion.lapseCount ?? activeQuestion.wrongCount ?? 0;

      let computedBox: 1 | 2 | 3 = prevBox;
      let computedLapses = prevLapses;
      let intervalHours = 24;
      let isHypercorrection = false;
      let recordedConfidence: ConfidenceRating | undefined;

      if (isConfidenceGradingEnabled) {
        const conf: ConfidenceRating = selectedConfidence || 'unsure';
        recordedConfidence = conf;

        if (session.mode === 'quick-test') {
          computedBox = prevBox;
          computedLapses = isCorrect ? prevLapses : prevLapses + 1;
          intervalHours = isCorrect ? (conf === 'guess' ? 6 : 24) : 2;
        } else if (isCorrect) {
          computedBox = Math.min(3, prevBox + 1) as 1 | 2 | 3;
          if (conf === 'guess') {
            intervalHours = computedBox === 2 ? 6 : 24;
          } else if (conf === 'unsure') {
            intervalHours = computedBox === 2 ? 12 : 48;
          } else {
            intervalHours = computedBox === 2 ? 24 : 72;
          }
        } else {
          // Hypercorrection Penalty on high confidence error or standard miss -> Box 1
          isHypercorrection = conf === 'certain';
          computedBox = 1;
          computedLapses = prevLapses + 1;
          intervalHours = isHypercorrection ? 1 : 2;
        }
      } else {
        // Standard test-taking mode (untouched default experience)
        if (session.mode === 'quick-test') {
          computedBox = prevBox;
          computedLapses = isCorrect ? prevLapses : prevLapses + 1;
          intervalHours = isCorrect ? 24 : 2;
        } else if (isCorrect) {
          computedBox = Math.min(3, prevBox + 1) as 1 | 2 | 3;
          intervalHours = computedBox === 2 ? 24 : 72;
        } else {
          computedBox = 1;
          computedLapses = prevLapses + 1;
          intervalHours = 2;
        }
      }

      const nextReviewAt = now + intervalHours * 3600 * 1000;
      const prevHistory = Array.isArray(activeQuestion.confidenceHistory)
        ? activeQuestion.confidenceHistory
        : [];
      const nextHistory = recordedConfidence
        ? [...prevHistory, { rating: recordedConfidence, correct: isCorrect, timestamp: now }].slice(-10)
        : prevHistory;

      setFeedbackMeta({
        status: isCorrect ? 'correct' : 'wrong',
        selectedOption: answer,
        confidence: recordedConfidence,
        newBox: computedBox,
        intervalHours,
        isHypercorrection,
      });

      const updatedQuestion: Question = {
        ...activeQuestion,
        box: computedBox,
        leitnerBox: computedBox,
        wrongCount: computedLapses,
        lapseCount: computedLapses,
        lastConfidence: recordedConfidence ?? activeQuestion.lastConfidence,
        intervalHours,
        nextReviewAt,
        nextDueAt: nextReviewAt,
        lastReviewedAt: now,
        confidenceHistory: nextHistory,
      };

      const nextQuestions = questionsRef.current.map((q) =>
        q.id === updatedQuestion.id ? updatedQuestion : q
      );
      questionsRef.current = nextQuestions;
      setQuestions(nextQuestions);
      onUpdateQuestion(updatedQuestion);

      setTimeout(() => {
        setCurrentQueue((prev) => {
          if (prev.length === 0) {
            if (session.mode === 'quick-test') {
              onComplete({
                ...session,
                questions: questionsRef.current,
                rounds: 1,
                endTime: Date.now(),
              });
              return [];
            }
            setRounds((r) => r + 1);
            return [];
          }
          const next = prev[0];
          const rest = prev.slice(1);

          setActiveQuestion(next);
          setShuffledOptions(shuffleArray(next.options));
          setSelectedConfidence(null);
          setFeedbackMeta(null);
          setTimer(initialTimerVal);

          return rest;
        });
      }, 2000);
    },
    [
      feedbackMeta,
      activeQuestion,
      phase,
      pretestIndex,
      pretestQuestions.length,
      isConfidenceGradingEnabled,
      selectedConfidence,
      session,
      onUpdateQuestion,
      onComplete,
      initialTimerVal,
    ]
  );

  handleAnswerRef.current = handleAnswer;

  // Timer ticks only while options are visible (in pretest, standard mode, or after confidence selection)
  const optionsAreVisible =
    phase === 'pretest' || !isConfidenceGradingEnabled || selectedConfidence !== null;

  useEffect(() => {
    if (
      activeQuestion &&
      optionsAreVisible &&
      !feedbackMeta &&
      !isFlagDialogOpen &&
      userSettings.questionTimer > 0
    ) {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setTimer((prev) => {
          if (prev <= 1) {
            handleAnswerRef.current(null);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [activeQuestion, optionsAreVisible, feedbackMeta, isFlagDialogOpen, userSettings.questionTimer]);

  const handleSelectOption = useCallback((opt: string) => {
    triggerHaptic('light');
    handleAnswerRef.current(opt);
  }, []);

  const handleSelectConfidence = useCallback((rating: ConfidenceRating) => {
    triggerHaptic('selection');
    setSelectedConfidence(rating);
  }, []);

  const handleStartStudyFromPretest = useCallback(() => {
    triggerHaptic('medium');
    setRounds(1);
    setPhase('study');
  }, []);

  const handleBackClick = useCallback(() => {
    triggerHaptic('light');
    onBack();
  }, [onBack]);

  const progressPct = useMemo(
    () =>
      phase === 'pretest'
        ? Math.round(((pretestIndex + (feedbackMeta ? 1 : 0)) / Math.max(1, pretestQuestions.length)) * 100)
        : total > 0
          ? Math.round((masteredCount / total) * 100)
          : 0,
    [phase, pretestIndex, feedbackMeta, pretestQuestions.length, masteredCount, total]
  );

  const remainingLabel = useMemo(() => {
    const remainingCount = currentQueue.length + 1;
    return remainingCount === 1
      ? t('quiz.remainingQuestionSingular', { count: 1 })
      : t('quiz.remainingQuestions', { count: remainingCount });
  }, [currentQueue.length, t]);

  const renderedOptions = useMemo(() => {
    if (!activeQuestion) return [];
    const hasFeedback = Boolean(feedbackMeta);
    return shuffledOptions.map((opt, idx) => {
      const isCorrect = opt === activeQuestion.correctAnswer;
      const isSelectedWrong =
        feedbackMeta?.status === 'wrong' &&
        feedbackMeta.selectedOption === opt &&
        !isCorrect;
      const match = opt.match(/^([A-H])\s*[).]/i);
      const extractedLabel = match ? match[1].toUpperCase() : null;
      const displayText = opt
        .replace(/^[A-H][).]\s+/i, '')
        .replace(/^([1-9]|[1-8][0-9]|9[0-9])[).]\s+/, '')
        .trim();

      return {
        key: `${activeQuestion.id}-opt-${idx}-${opt}`,
        option: opt,
        label: extractedLabel || OPTION_LETTERS[idx] || String(idx + 1),
        displayText,
        isCorrect,
        isSelectedWrong,
        hasFeedback,
      };
    });
  }, [shuffledOptions, activeQuestion, feedbackMeta]);

  if (isCelebration) {
    return (
      <div className="min-h-full flex-1 w-full max-w-full min-w-0 overflow-x-hidden flex flex-col items-center justify-center bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)] p-4 sm:p-6 text-center">
        <M3Card
          variant="elevated"
          className={`max-w-md w-full min-w-0 p-6 sm:p-10 relative overflow-hidden ${
            isClinicSession ? 'border-[var(--md-sys-color-error)]/30' : ''
          }`}
        >
          <div
            className={`w-20 h-20 rounded-[24px] flex items-center justify-center mx-auto mb-6 ${
              isClinicSession
                ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
                : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
            }`}
          >
            <Trophy className="w-10 h-10" />
          </div>
          <h2 className="m3-headline text-3xl text-[var(--md-sys-color-on-surface)] mb-3 break-words wrap-anywhere">
            {t('quiz.celebrationTitle')}
          </h2>
          <p className="m3-body text-sm text-[var(--md-sys-color-on-surface-variant)] mb-8 leading-relaxed break-words wrap-anywhere">
            {t('quiz.celebrationDesc')}
          </p>
          <M3Button
            variant="filled"
            size="lg"
            fullWidth
            onClick={onBack}
            icon={<Home className="w-5 h-5" />}
          >
            {t('quiz.backToDashboard')}
          </M3Button>
        </M3Card>
      </div>
    );
  }

  if (phase === 'pretest-complete') {
    return (
      <div className="min-h-full flex-1 w-full max-w-full min-w-0 overflow-x-hidden flex flex-col items-center justify-center bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)] p-4 sm:p-6 text-center">
        <M3Card variant="elevated" className="max-w-md w-full min-w-0 p-6 sm:p-9 space-y-6">
          <div className="w-16 h-16 rounded-[20px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center mx-auto">
            <Sparkles className="w-8 h-8" />
          </div>
          <div className="space-y-2 min-w-0">
            <h2 className="m3-headline text-2xl sm:text-3xl text-[var(--md-sys-color-on-surface)] break-words">
              {t('quiz.pretestCompleteTitle')}
            </h2>
            <p className="m3-body text-sm sm:text-base text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
              {t('quiz.pretestCompleteDesc')}
            </p>
          </div>
          <M3Button
            variant="filled"
            size="lg"
            fullWidth
            onClick={handleStartStudyFromPretest}
            icon={<ArrowRight className="w-5 h-5" />}
          >
            {t('quiz.startStudyBtn')}
          </M3Button>
        </M3Card>
      </div>
    );
  }

  if (!activeQuestion) return null;

  return (
    <div
      className={`flex-1 min-h-0 w-full max-w-full min-w-0 overflow-x-hidden flex flex-col text-[var(--md-sys-color-on-background)] ${
        isClinicSession
          ? 'bg-[color-mix(in_srgb,var(--md-sys-color-error-container)_10%,var(--md-sys-color-background))]'
          : 'bg-[var(--md-sys-color-background)]'
      }`}
    >
      {/* Frosted Glass Top Progress Bar */}
      <header
        className={`m3-glass border-t-0 border-l-0 border-r-0 w-full max-w-full min-w-0 overflow-hidden px-3 py-2.5 sm:px-5 sm:py-3 sticky top-0 shrink-0 z-50 ${
          isClinicSession ? 'border-b border-[var(--md-sys-color-error)]/30' : ''
        }`}
      >
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 w-full min-w-0">
          <div className="flex-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 min-w-0">
            {!hasNativeBack && (
              <button
                type="button"
                onClick={handleBackClick}
                aria-label={t('quiz.backToSetsAria')}
                title={t('quiz.backToSetsAria')}
                className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)]/70 flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] transition-colors cursor-pointer m3-focus-ring"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div
              className={`flex items-center gap-1.5 min-w-0 max-w-full px-2.5 py-1 rounded-full text-xs font-semibold ${
                isClinicSession
                  ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/25'
                  : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
              }`}
            >
              {isClinicSession ? (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ClipboardList className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate max-w-[130px] sm:max-w-[190px]">
                {title ||
                  (isClinicSession
                    ? t('mistakes.clinicBadge')
                    : t('selection.setBadge', { id: session.setId }))}
              </span>
            </div>

            {phase === 'pretest' ? (
              <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold text-[var(--md-sys-color-secondary)] tabular-nums">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {t('quiz.pretestBadge', {
                    current: pretestIndex + 1,
                    total: pretestQuestions.length,
                  })}
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>{t('quiz.roundLabel', { rounds })}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  <Shuffle className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('quiz.shuffled')}</span>
                </div>
              </>
            )}
          </div>

          <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 min-w-0">
            <div className="flex justify-between gap-2 min-w-0 text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] mb-1 tabular-nums">
              <span className="truncate">
                {phase === 'pretest' ? t('quiz.pretestPenaltyFree') : t('quiz.masteryProgress')}
              </span>
              <span className="shrink-0">
                {phase === 'pretest'
                  ? `${pretestIndex + 1} / ${pretestQuestions.length}`
                  : `${masteredCount} / ${total}`}
              </span>
            </div>
            <div className="w-full h-2 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
              <motion.div
                initial={false}
                animate={{ width: `${progressPct}%` }}
                className={`h-full rounded-full ${
                  phase === 'pretest'
                    ? 'bg-[var(--md-sys-color-secondary)]'
                    : isClinicSession
                      ? 'bg-[var(--md-sys-color-error)]'
                      : 'bg-[var(--md-sys-color-success)]'
                }`}
              />
            </div>
          </div>

          <div className="order-2 md:order-3 shrink-0 self-start sm:self-center">
            <div
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-sm font-bold tabular-nums border ${
                userSettings.questionTimer === 0 || !optionsAreVisible
                  ? 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)]/60 text-[var(--md-sys-color-on-surface-variant)]'
                  : timer <= 5
                    ? 'bg-[var(--md-sys-color-error-container)] border-[var(--md-sys-color-error)]/40 text-[var(--md-sys-color-on-error-container)]'
                    : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)]/60 text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              <Timer className="w-4 h-4 shrink-0" />
              <span>{userSettings.questionTimer === 0 ? '∞' : `${timer}s`}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Solid High-Contrast Quiz Area */}
      <main className="flex-1 min-h-0 w-full max-w-full min-w-0 flex flex-col items-center overflow-y-auto overflow-x-hidden px-3 py-4 sm:p-6 pb-36 sm:pb-40">
        <div className="max-w-3xl mx-auto w-full min-w-0 space-y-4 sm:space-y-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${phase}-${activeQuestion.id}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="w-full min-w-0"
            >
              <M3Card
                variant="elevated"
                className={`w-full max-w-full min-w-0 overflow-hidden p-4 sm:p-7 ${
                  isClinicSession ? 'border-[var(--md-sys-color-error)]/35' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-3 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold min-w-0 flex-1 text-[var(--md-sys-color-on-surface-variant)] pt-1">
                    {phase === 'pretest' ? (
                      <span className="text-[var(--md-sys-color-secondary)] font-bold">
                        {t('quiz.pretestBadge', {
                          current: pretestIndex + 1,
                          total: pretestQuestions.length,
                        })}
                      </span>
                    ) : (
                      <>
                        <span
                          className={
                            isClinicSession
                              ? 'text-[var(--md-sys-color-error)] font-bold'
                              : 'text-[var(--md-sys-color-primary)] font-bold'
                          }
                        >
                          {t('quiz.boxBadge', { box: activeQuestion.box })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="min-w-0 truncate tabular-nums">
                          {remainingLabel}
                        </span>
                        {activeQuestion.packName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[180px]">{activeQuestion.packName}</span>
                          </>
                        )}
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenFlagDialog}
                    aria-label={t('quiz.flagAria')}
                    title={t('quiz.flagAria')}
                    className={`w-10 h-10 -mr-1 -mt-1 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer m3-focus-ring ${
                      flaggedQuestionIds.has(activeQuestion.id)
                        ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]'
                        : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/45'
                    }`}
                  >
                    <Flag
                      className={`w-4 h-4 ${
                        flaggedQuestionIds.has(activeQuestion.id) ? 'fill-current' : ''
                      }`}
                    />
                  </button>
                </div>
                <h2
                  className={`font-bold leading-snug text-[var(--md-sys-color-on-surface)] break-words wrap-anywhere min-w-0 ${
                    activeQuestion.stem.length > 200
                      ? 'text-lg sm:text-xl'
                      : activeQuestion.stem.length > 100
                        ? 'text-xl sm:text-2xl'
                        : 'text-2xl sm:text-3xl'
                  }`}
                >
                  {activeQuestion.stem}
                </h2>
              </M3Card>
            </motion.div>
          </AnimatePresence>

          {/* Confidence-Weighted Gate BEFORE showing options when opted in */}
          {phase === 'study' && isConfidenceGradingEnabled && !selectedConfidence && !feedbackMeta ? (
            <motion.section
              key={`conf-${activeQuestion.id}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full min-w-0 rounded-[22px] p-4 sm:p-5 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/60 space-y-3.5"
            >
              <p className="text-xs sm:text-sm font-bold text-[var(--md-sys-color-on-surface)] text-center break-words">
                {t('quiz.confidencePrompt')}
              </p>
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full min-w-0">
                <button
                  type="button"
                  onClick={() => handleSelectConfidence('guess')}
                  className="min-h-[52px] px-2.5 py-3 rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-secondary-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-bold text-xs sm:text-sm flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-all active:scale-95 cursor-pointer m3-focus-ring"
                >
                  <span aria-hidden="true" className="text-base sm:text-lg leading-none">
                    🤔
                  </span>
                  <span className="truncate">{t('quiz.confidenceGuess')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectConfidence('unsure')}
                  className="min-h-[52px] px-2.5 py-3 rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-primary-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-bold text-xs sm:text-sm flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-all active:scale-95 cursor-pointer m3-focus-ring"
                >
                  <span aria-hidden="true" className="text-base sm:text-lg leading-none">
                    😐
                  </span>
                  <span className="truncate">{t('quiz.confidenceUnsure')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectConfidence('certain')}
                  className="min-h-[52px] px-2.5 py-3 rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-tertiary-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-bold text-xs sm:text-sm flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-all active:scale-95 cursor-pointer m3-focus-ring"
                >
                  <span aria-hidden="true" className="text-base sm:text-lg leading-none">
                    🧠
                  </span>
                  <span className="truncate">{t('quiz.confidenceCertain')}</span>
                </button>
              </div>
            </motion.section>
          ) : (
            /* Options List — Always Single Vertical Column */
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-3 sm:gap-3.5 w-full min-w-0"
            >
              {renderedOptions.map((item) => (
                <OptionButton
                  key={item.key}
                  option={item.option}
                  label={item.label}
                  displayText={item.displayText}
                  isCorrect={item.isCorrect}
                  isSelectedWrong={item.isSelectedWrong}
                  hasFeedback={item.hasFeedback}
                  onSelectOption={handleSelectOption}
                />
              ))}
            </motion.div>
          )}

          {/* Feedback Banner */}
          <AnimatePresence>
            {feedbackMeta && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className={`w-full min-w-0 overflow-hidden p-4 sm:p-5 rounded-[20px] border flex items-center gap-3.5 sm:gap-4 ${
                  feedbackMeta.status === 'correct'
                    ? 'bg-[var(--md-sys-color-success-container)] border-[var(--md-sys-color-success)]/45 text-[var(--md-sys-color-on-success-container)]'
                    : feedbackMeta.isPretest
                      ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]/35 text-[var(--md-sys-color-on-primary-container)]'
                      : 'bg-[var(--md-sys-color-error-container)] border-[var(--md-sys-color-error)]/45 text-[var(--md-sys-color-on-error-container)]'
                }`}
              >
                {feedbackMeta.status === 'correct' ? (
                  <>
                    <CheckCircle2 className="w-7 h-7 text-[var(--md-sys-color-success)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-base break-words wrap-anywhere">
                        {feedbackMeta.isPretest
                          ? t('quiz.pretestCorrectMsg')
                          : t('quiz.feedbackCorrect')}
                      </p>
                      <p className="text-xs sm:text-sm opacity-90 break-words wrap-anywhere">
                        {feedbackMeta.isPretest
                          ? t('quiz.pretestPenaltyFree')
                          : !feedbackMeta.confidence
                            ? t('quiz.feedbackPromoted', { box: feedbackMeta.newBox })
                            : feedbackMeta.confidence === 'guess'
                              ? t('quiz.guessPromotedFeedback', {
                                  box: feedbackMeta.newBox,
                                  hours: feedbackMeta.intervalHours,
                                })
                              : t('quiz.promotedIntervalFeedback', {
                                  box: feedbackMeta.newBox,
                                  hours: feedbackMeta.intervalHours,
                                })}
                      </p>
                    </div>
                  </>
                ) : feedbackMeta.isPretest ? (
                  <>
                    <Sparkles className="w-7 h-7 text-[var(--md-sys-color-primary)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-base break-words wrap-anywhere">
                        {t('quiz.pretestPrimedMsg')}
                      </p>
                      <p className="text-xs sm:text-sm opacity-90 break-words wrap-anywhere">
                        {activeQuestion.correctAnswer}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <XCircle className="w-7 h-7 text-[var(--md-sys-color-error)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-base break-words wrap-anywhere">
                        {t('quiz.feedbackWrong')}
                      </p>
                      <p className="text-xs sm:text-sm opacity-90 break-words wrap-anywhere">
                        {feedbackMeta.isHypercorrection
                          ? t('quiz.hypercorrectionFeedback', {
                              answer: activeQuestion.correctAnswer,
                            })
                          : t('quiz.feedbackDemoted', {
                              answer: activeQuestion.correctAnswer,
                            })}
                      </p>
                    </div>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <M3Dialog
        isOpen={isFlagDialogOpen}
        onClose={handleCloseFlagDialog}
        title={t('quiz.flagTitle')}
        subtitle={t('quiz.flagSubtitle')}
        icon={<Flag className="w-5 h-5" />}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <M3Button
              variant="text"
              size="sm"
              onClick={handleCloseFlagDialog}
            >
              {t('common.cancel')}
            </M3Button>
            <M3Button
              variant="filled"
              size="sm"
              disabled={!selectedFlagReason}
              onClick={handleSubmitFlag}
            >
              {t('quiz.flagSubmit')}
            </M3Button>
          </div>
        }
      >
        <div className="p-4 sm:p-6 space-y-2.5">
          {flagOptions.map((opt) => {
            const isSelected = selectedFlagReason === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  triggerHaptic('selection');
                  setSelectedFlagReason(opt.value);
                }}
                className={`w-full min-h-[48px] px-4 py-3 rounded-[14px] border text-left flex items-center justify-between gap-3 transition-all cursor-pointer m3-focus-ring ${
                  isSelected
                    ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)] font-semibold'
                    : 'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)] font-medium'
                }`}
              >
                <span className="text-sm break-words">{opt.label}</span>
                <span
                  className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                    isSelected
                      ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary)]'
                      : 'border-[var(--md-sys-color-outline)]'
                  }`}
                >
                  {isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--md-sys-color-on-primary)]" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </M3Dialog>

      <M3Snackbar
        message={flagToastMessage}
        tone="success"
        icon={<CheckCircle2 className="w-4 h-4 shrink-0" />}
      />
    </div>
  );
}
