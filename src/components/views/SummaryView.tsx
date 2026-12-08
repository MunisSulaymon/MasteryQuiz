import { useRef, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Trophy,
  Clock,
  RotateCcw,
  XCircle,
  Zap,
  ArrowRight,
  CloudOff,
  CheckCircle2,
  Loader2,
  Send,
} from 'lucide-react';
import { Question, QuizPack, QuizSession } from '../../types';
import { createShareSession } from '../../services/telegramService';
import { dataService } from '../../services/dataService';
import { M3Button, M3Card, M3Snackbar } from '../m3/M3Primitives';
import ShareModal, { ShareModalData } from '../modals/ShareModal';
import { useLanguage } from '../../context/LanguageContext';
import { useTelegramMainButton } from '../../context/TelegramContext';

interface SummaryViewProps {
  session: QuizSession;
  pack?: QuizPack | null;
  totalPackQuestions?: number;
  onRetry: () => void;
  onNextSet: () => void;
  onHome: () => void;
  user: User | null;
  onLogout: () => void;
  onDrill: (questions: Question[]) => void;
  onSave: (questions: Question[]) => Promise<void>;
  previousBest?: number;
  onShare?: (pack: QuizPack, customText?: string) => void | Promise<void>;
}

export default function SummaryView({
  session,
  pack,
  totalPackQuestions,
  onRetry,
  onNextSet,
  onHome,
  user,
  onDrill,
  onSave,
  previousBest: propPreviousBest,
  onShare,
}: SummaryViewProps) {
  const { t } = useLanguage();
  const [previousBest] = useState(propPreviousBest);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [shareToast, setShareToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [localShareData, setLocalShareData] = useState<ShareModalData | null>(null);
  const shareTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
    };
  }, []);
  const nativeMainActive = useTelegramMainButton('summary-view', {
    text: t('summary.nextSet'),
    onClick: onNextSet,
    visible: true,
  });
  const duration = Math.floor((session.endTime! - session.startTime) / 1000);
  const minutes = Math.floor(duration / 60);
  const seconds = duration % 60;

  const isQuickTest = session.mode === 'quick-test';
  const improvement = previousBest ? previousBest - session.rounds : 0;

  const troublesome = useRef(
    session.questions.filter((q) => q.wrongCount >= 3).sort((a, b) => b.wrongCount - a.wrongCount)
  ).current;

  useEffect(() => {
    const performSave = async () => {
      setSaveStatus('saving');
      try {
        await onSave(session.questions);
        setSaveStatus(user ? 'saved' : 'idle');
      } catch (err) {
        console.error('Summary save failed:', err);
        setSaveStatus('error');
      }
    };
    performSave();
  }, [user, session.questions, onSave]);

  const snackbarMsg =
    shareToast?.message ??
    (saveStatus === 'saving'
      ? t('summary.savingProgress')
      : saveStatus === 'saved'
        ? t('summary.savedProgress')
        : saveStatus === 'error'
          ? t('summary.saveFailed')
          : null);

  const snackbarTone = shareToast
    ? shareToast.tone
    : saveStatus === 'saved'
      ? 'success'
      : saveStatus === 'error'
        ? 'error'
        : 'default';

  return (
    <div className="w-full max-w-3xl min-w-0 overflow-x-hidden mx-auto px-4 sm:px-6 py-8 sm:py-12 text-center space-y-8">
      <M3Snackbar
        message={snackbarMsg}
        tone={snackbarTone}
        icon={
          saveStatus === 'saving' && !shareToast ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : snackbarTone === 'success' ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <CloudOff className="w-4 h-4" />
          )
        }
      />

      <div className="space-y-3">
        <div className="inline-flex w-20 h-20 rounded-[24px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] items-center justify-center mb-2">
          <Trophy className="w-10 h-10" />
        </div>
        <h2 className="m3-display text-3xl sm:text-5xl text-[var(--md-sys-color-on-surface)]">
          {isQuickTest ? t('summary.quickTestDone') : t('summary.setMastered')}
        </h2>
        <p className="m3-body text-base text-[var(--md-sys-color-on-surface-variant)]">
          {isQuickTest ? t('summary.quickTestDesc') : t('summary.setMasteredDesc')}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <M3Card variant="elevated" className="p-6 text-left">
          <div className="w-10 h-10 rounded-[12px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center mb-4">
            <Clock className="w-5 h-5" />
          </div>
          <p className="m3-label text-[var(--md-sys-color-on-surface-variant)] mb-1">
            {t('summary.timeSpent')}
          </p>
          <p className="m3-headline text-3xl text-[var(--md-sys-color-on-surface)] tabular-nums">
            {t('summary.durationFmt', { min: minutes, sec: seconds })}
          </p>
        </M3Card>

        <M3Card variant="elevated" className="p-6 text-left">
          <div className="w-10 h-10 rounded-[12px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center mb-4">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div className="flex justify-between items-start gap-2">
            <div>
              <p className="m3-label text-[var(--md-sys-color-on-surface-variant)] mb-1">
                {isQuickTest ? t('summary.questionsLabel') : t('summary.totalRoundsLabel')}
              </p>
              <p className="m3-headline text-3xl text-[var(--md-sys-color-on-surface)] tabular-nums">
                {isQuickTest
                  ? t('common.countUnit', { count: session.questions.length })
                  : t('summary.roundsUnit', { count: session.rounds })}
              </p>
            </div>
            {previousBest && !isQuickTest && (
              <div className="text-right">
                <p className="m3-label text-[var(--md-sys-color-on-surface-variant)] mb-1">
                  {t('summary.comparisonLabel')}
                </p>
                <p
                  className={`text-sm font-bold ${
                    improvement > 0
                      ? 'text-[var(--md-sys-color-success)]'
                      : improvement < 0
                        ? 'text-[var(--md-sys-color-warning)]'
                        : 'text-[var(--md-sys-color-on-surface-variant)]'
                  }`}
                >
                  {improvement > 0
                    ? t('summary.roundsDeltaFaster', { count: improvement })
                    : improvement < 0
                      ? t('summary.roundsDeltaSlower', { count: Math.abs(improvement) })
                      : t('summary.roundsSame')}
                </p>
                <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  {t('summary.previousBest', { count: previousBest })}
                </p>
              </div>
            )}
          </div>
        </M3Card>
      </div>

      {troublesome.length > 0 && (
        <M3Card
          variant="filled"
          className="p-6 text-left bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] space-y-5"
        >
          <div className="flex items-center gap-3">
            <XCircle className="w-6 h-6 text-[var(--md-sys-color-error)]" />
            <h3 className="m3-title text-lg">{t('summary.troublesomeTitle')}</h3>
          </div>
          <div className="space-y-2.5">
            {troublesome.map((q, idx) => (
              <div
                key={`${q.id || 'q'}-${idx}`}
                className="flex justify-between items-center gap-3 py-2 border-b border-[var(--md-sys-color-outline-variant)]/40 last:border-0"
              >
                <span className="text-sm font-medium truncate">{q.stem}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-error)] text-xs font-bold shrink-0 tabular-nums">
                  {t('summary.wrongTimes', { count: q.wrongCount })}
                </span>
              </div>
            ))}
          </div>
          <M3Button
            variant="filled"
            size="lg"
            fullWidth
            onClick={() => onDrill(troublesome)}
            icon={<Zap className="w-5 h-5" />}
          >
            {t('summary.drillWeakBtn', { count: troublesome.length })}
          </M3Button>
        </M3Card>
      )}

      <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
        {!nativeMainActive && (
          <M3Button
            variant="filled"
            size="lg"
            onClick={onNextSet}
            icon={<ArrowRight className="w-5 h-5" />}
            className="w-full sm:w-auto"
          >
            {t('summary.nextSet')}
          </M3Button>
        )}
        <M3Button
          variant="tonal"
          size="lg"
          onClick={async () => {
            const resolvedCount = pack
              ? Math.max(
                  await dataService.resolvePackQuestionCount(pack),
                  totalPackQuestions || 0,
                  session.questions.length
                )
              : session.questions.length;
            const text = pack?.name
              ? t('telegram.shareDeckWithCount', { name: pack.name, count: resolvedCount })
              : t('summary.shareText', {
                  setId: session.setId,
                  min: minutes,
                  sec: seconds,
                });
            if (pack && onShare) {
              await onShare(pack, text);
              return;
            }
            try {
              const payload = pack
                ? await dataService.prepareDeckSharePayload(pack)
                : {
                    name: `Set ${session.setId}`,
                    questions: session.questions,
                  };
              const created = await createShareSession(payload);
              setLocalShareData({
                shareId: created.shareId,
                deckName: created.deckName,
                questionCount: created.questionCount,
                telegramUrl: created.telegramUrl,
                webUrl: created.webUrl,
                shareText: text,
              });
            } catch {
              setShareToast({ message: t('telegram.shareCreateError'), tone: 'error' });
              if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
              shareTimerRef.current = window.setTimeout(() => setShareToast(null), 2600);
            }
          }}
          icon={<Send className="w-4 h-4" />}
          className="w-full sm:w-auto"
        >
          {t('packs.shareBtn')}
        </M3Button>
        <ShareModal
          shareData={localShareData}
          onClose={() => setLocalShareData(null)}
          onToast={(message, tone) => {
            setShareToast({ message, tone: tone === 'error' ? 'error' : 'success' });
            if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
            shareTimerRef.current = window.setTimeout(() => setShareToast(null), 2600);
          }}
        />
        <M3Button variant="outlined" size="lg" onClick={onRetry} className="w-full sm:w-auto">
          {t('summary.retry')}
        </M3Button>
        <M3Button variant="text" size="lg" onClick={onHome} className="w-full sm:w-auto">
          {t('summary.setsMenu')}
        </M3Button>
      </div>
    </div>
  );
}
