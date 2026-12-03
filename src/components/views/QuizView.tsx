import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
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
} from 'lucide-react';
import { Question, QuizSession } from '../../types';
import { shuffleArray } from '../../utils';
import { triggerHaptic } from '../../services/telegramService';
import { dataService, triggerFeedback } from '../../services/dataService';
import { M3Button, M3Card } from '../m3/M3Primitives';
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
}

export default function QuizView({
  session,
  onComplete,
  onBack,
  onUpdateQuestion,
  title,
  isWeakPack,
}: QuizViewProps) {
  const { t } = useLanguage();
  const tgCtx = useTelegramOptional();
  const hasNativeBack = Boolean(tgCtx?.isTelegram && tgCtx.tg?.BackButton);
  const userSettings = useMemo(() => dataService.getSettings(), []);
  const initialTimerVal = userSettings.questionTimer > 0 ? userSettings.questionTimer : 0;

  const [questions, setQuestions] = useState<Question[]>(() => [...session.questions]);
  const [currentQueue, setCurrentQueue] = useState<Question[]>([]);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);
  const [shuffledOptions, setShuffledOptions] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [timer, setTimer] = useState(initialTimerVal);
  const [rounds, setRounds] = useState(session.rounds || 1);
  const [isCelebration, setIsCelebration] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  const handleAnswerRef = useRef<(ans: string | null) => void>(() => {});

  const handleAnswer = useCallback(
    (answer: string | null) => {
      if (feedback || !activeQuestion) return;
      if (timerRef.current) clearInterval(timerRef.current);

      const isCorrect = answer === activeQuestion.correctAnswer;
      setFeedback(isCorrect ? 'correct' : 'wrong');
      triggerFeedback(isCorrect ? 'success' : 'error');
      if (answer !== null) {
        dataService.recordAnsweredQuestions(1);
      }

      let updatedQ: Question | null = null;
      setQuestions((prev) => {
        const updated = prev.map((q) => {
          if (q.id === activeQuestion.id) {
            const newBox =
              session.mode === 'quick-test'
                ? q.box
                : isCorrect
                  ? (Math.min(3, q.box + 1) as 1 | 2 | 3)
                  : (1 as 1 | 2 | 3);

            updatedQ = {
              ...q,
              box: newBox,
              wrongCount: isCorrect ? q.wrongCount : q.wrongCount + 1,
            } as Question;
            return updatedQ;
          }
          return q;
        });

        if (updatedQ) {
          onUpdateQuestion(updatedQ);
        }
        return updated;
      });

      setTimeout(() => {
        setCurrentQueue((prev) => {
          if (prev.length === 0) {
            if (session.mode === 'quick-test') {
              onComplete({ ...session, questions, rounds: 1, endTime: Date.now() });
              return [];
            }
            setRounds((r) => r + 1);
            return [];
          }
          const next = prev[0];
          const rest = prev.slice(1);

          setActiveQuestion(next);
          setShuffledOptions(shuffleArray(next.options));
          setFeedback(null);
          setTimer(initialTimerVal);

          return rest;
        });
      }, 2000);
    },
    [feedback, activeQuestion, onUpdateQuestion, session, questions, onComplete, initialTimerVal]
  );

  handleAnswerRef.current = handleAnswer;

  const initQueue = useCallback(() => {
    if (session.mode === 'quick-test') {
      const queue = shuffleArray<Question>([...questions]);
      if (queue.length === 0) {
        onComplete({ ...session, questions, rounds: 1, endTime: Date.now() });
        return;
      }
      const next = queue[0];
      const rest = queue.slice(1);
      setActiveQuestion(next);
      setCurrentQueue(rest);
      setShuffledOptions(shuffleArray(next.options));
      setFeedback(null);
      setTimer(initialTimerVal);
      return;
    }

    const box1 = questions.filter((q) => q.box === 1);
    const box2 = questions.filter((q) => q.box === 2);

    const queue: Question[] = [...shuffleArray<Question>(box1), ...shuffleArray<Question>(box2)];

    if (queue.length === 0) {
      if (isWeakPack) {
        setIsCelebration(true);
      } else {
        onComplete({ ...session, questions, rounds, endTime: Date.now() });
      }
      return;
    }

    const next = queue[0];
    const rest = queue.slice(1);

    setActiveQuestion(next);
    setCurrentQueue(rest);
    setShuffledOptions(shuffleArray(next.options));
    setFeedback(null);
    setTimer(initialTimerVal);
  }, [questions, rounds, onComplete, session, isWeakPack, initialTimerVal]);

  useEffect(() => {
    initQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rounds, session.setId]);

  useEffect(() => {
    if (activeQuestion && !feedback && userSettings.questionTimer > 0) {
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
  }, [activeQuestion, feedback, userSettings.questionTimer]);

  if (isCelebration) {
    return (
      <div className="min-h-full flex-1 w-full max-w-full min-w-0 overflow-x-hidden flex flex-col items-center justify-center bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)] p-4 sm:p-6 text-center">
        <M3Card variant="elevated" className="max-w-md w-full min-w-0 p-6 sm:p-10 relative overflow-hidden">
          <div className="w-20 h-20 rounded-[24px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center mx-auto mb-6">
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

  if (!activeQuestion) return null;

  const progressPct = total > 0 ? Math.round((masteredCount / total) * 100) : 0;

  return (
    <div className="flex-1 w-full max-w-full min-w-0 overflow-x-hidden flex flex-col bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)]">
      {/* Frosted Glass Top Progress Bar */}
      <header className="m3-glass border-t-0 border-l-0 border-r-0 w-full max-w-full min-w-0 overflow-hidden px-3 py-2.5 md:px-6 md:py-3 sticky top-0 shrink-0 z-50">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2 w-full min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            {!hasNativeBack && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onBack();
                }}
                aria-label={t('quiz.backToSetsAria')}
                title={t('quiz.backToSetsAria')}
                className="w-10 h-10 shrink-0 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)]/70 flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] transition-colors cursor-pointer m3-focus-ring"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="flex items-center gap-1.5 min-w-0 max-w-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] px-3 py-1.5 rounded-full text-xs font-semibold">
              <ClipboardList className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[140px] sm:max-w-[200px]">
                {title || t('selection.setBadge', { id: session.setId })}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{t('quiz.roundLabel', { rounds })}</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 shrink-0 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              <span>{t('quiz.shuffled')}</span>
            </div>
          </div>

          <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 min-w-0">
            <div className="flex justify-between gap-2 min-w-0 text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] mb-1 tabular-nums">
              <span className="truncate">{t('quiz.masteryProgress')}</span>
              <span className="shrink-0">
                {masteredCount} / {total}
              </span>
            </div>
            <div className="w-full h-2 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
              <motion.div
                initial={false}
                animate={{ width: `${progressPct}%` }}
                className="h-full rounded-full bg-[var(--md-sys-color-success)]"
              />
            </div>
          </div>

          <div className="order-2 md:order-3 shrink-0">
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold tabular-nums border ${
                userSettings.questionTimer === 0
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
      <main className="flex-1 w-full max-w-full min-w-0 flex flex-col items-center overflow-y-auto overflow-x-hidden p-4 sm:p-6 pb-12">
        <div className="max-w-4xl w-full min-w-0 space-y-5 sm:space-y-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeQuestion.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="w-full min-w-0"
            >
              <M3Card variant="elevated" className="w-full max-w-full min-w-0 overflow-hidden p-5 sm:p-8">
                <div className="flex flex-wrap items-center gap-2 mb-3 text-xs font-semibold min-w-0">
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] shrink-0">
                    {t('quiz.boxBadge', { box: activeQuestion.box })}
                  </span>
                  <span className="text-[var(--md-sys-color-on-surface-variant)] min-w-0 truncate">
                    {t('quiz.remainingQuestions', { count: currentQueue.length + 1 })}
                  </span>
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

          {/* Options List — Always Single Vertical Column */}
          <div className="flex flex-col gap-4 w-full min-w-0">
            {shuffledOptions.map((opt, idx) => {
              const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
              const isCorrect = opt === activeQuestion.correctAnswer;
              const match = opt.match(/^([A-H])\s*[).]/i);
              const extractedLabel = match ? match[1].toUpperCase() : null;
              const displayOpt = opt
                .replace(/^[A-H][).]\s+/i, '')
                .replace(/^([1-9]|[1-8][0-9]|9[0-9])[).]\s+/, '')
                .trim();

              let cardStyle =
                'bg-[var(--md-sys-color-surface-container-lowest)] border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)]';
              let badgeStyle =
                'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]';

              if (feedback) {
                if (isCorrect) {
                  cardStyle =
                    'bg-[var(--md-sys-color-secondary-container)] border-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-secondary-container)]';
                  badgeStyle =
                    'bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-secondary)]';
                } else if (feedback === 'wrong') {
                  cardStyle =
                    'bg-[var(--md-sys-color-error-container)]/50 border-[var(--md-sys-color-error)]/40 text-[var(--md-sys-color-on-error-container)] opacity-70';
                } else {
                  cardStyle =
                    'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)]/40 text-[var(--md-sys-color-on-surface-variant)] opacity-60';
                }
              }

              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    handleAnswer(opt);
                  }}
                  disabled={!!feedback}
                  className={`group relative w-full min-w-0 max-w-full min-h-[56px] p-4 text-left rounded-[18px] border transition-all flex items-center gap-3.5 active:scale-[0.99] cursor-pointer disabled:cursor-default m3-focus-ring shadow-[var(--md-sys-elevation-1)] ${cardStyle}`}
                >
                  <span
                    className={`flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-[12px] font-bold text-sm transition-colors ${badgeStyle}`}
                  >
                    {extractedLabel || letters[idx] || idx + 1}
                  </span>
                  <span className="text-sm sm:text-base font-semibold leading-snug break-words wrap-anywhere min-w-0 flex-1">
                    {displayOpt}
                  </span>

                  {feedback && isCorrect && (
                    <CheckCircle2 className="flex-shrink-0 w-5 h-5 text-[var(--md-sys-color-success)]" />
                  )}
                  {feedback === 'wrong' && !isCorrect && (
                    <XCircle className="flex-shrink-0 w-5 h-5 text-[var(--md-sys-color-error)] opacity-60" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Feedback Banner */}
          <AnimatePresence>
            {feedback && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className={`w-full min-w-0 overflow-hidden p-4 sm:p-5 rounded-[20px] border flex items-center gap-3.5 sm:gap-4 ${
                  feedback === 'correct'
                    ? 'bg-[var(--md-sys-color-secondary-container)] border-[var(--md-sys-color-success)]/45 text-[var(--md-sys-color-on-secondary-container)]'
                    : 'bg-[var(--md-sys-color-error-container)] border-[var(--md-sys-color-error)]/45 text-[var(--md-sys-color-on-error-container)]'
                }`}
              >
                {feedback === 'correct' ? (
                  <>
                    <CheckCircle2 className="w-7 h-7 text-[var(--md-sys-color-success)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-base break-words wrap-anywhere">{t('quiz.feedbackCorrect')}</p>
                      <p className="text-xs sm:text-sm opacity-90 break-words wrap-anywhere">
                        {t('quiz.feedbackPromoted', { box: Math.min(3, activeQuestion.box + 1) })}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <XCircle className="w-7 h-7 text-[var(--md-sys-color-error)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-base break-words wrap-anywhere">{t('quiz.feedbackWrong')}</p>
                      <p className="text-xs sm:text-sm opacity-90 break-words wrap-anywhere">
                        {t('quiz.feedbackDemoted', { answer: activeQuestion.correctAnswer })}
                      </p>
                    </div>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
