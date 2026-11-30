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
import { Question, QuizSession } from '../../types';
import { getTelegramWebApp } from '../../services/telegramService';
import { M3Button, M3Card, M3Snackbar } from '../m3/M3Primitives';

interface SummaryViewProps {
  session: QuizSession;
  onRetry: () => void;
  onNextSet: () => void;
  onHome: () => void;
  user: User | null;
  onLogout: () => void;
  onDrill: (questions: Question[]) => void;
  onSave: (questions: Question[]) => Promise<void>;
  previousBest?: number;
}

export default function SummaryView({
  session,
  onRetry,
  onNextSet,
  onHome,
  user,
  onDrill,
  onSave,
  previousBest: propPreviousBest,
}: SummaryViewProps) {
  const [previousBest] = useState(propPreviousBest);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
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
      if (!user) return;
      setSaveStatus('saving');
      try {
        await onSave(session.questions);
        setSaveStatus('saved');
      } catch (err) {
        console.error('Summary save failed:', err);
        setSaveStatus('error');
      }
    };
    performSave();
  }, [user, session.questions, onSave]);

  const snackbarMsg =
    saveStatus === 'saving'
      ? 'Progress saqlanmoqda...'
      : saveStatus === 'saved'
        ? 'Progress saqlandi'
        : saveStatus === 'error'
          ? 'Saqlab bo‘lmadi (oflayn)'
          : null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 text-center space-y-8">
      <M3Snackbar
        message={snackbarMsg}
        tone={saveStatus === 'saved' ? 'success' : saveStatus === 'error' ? 'error' : 'default'}
        icon={
          saveStatus === 'saving' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : saveStatus === 'saved' ? (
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
          {isQuickTest ? 'Test yakunlandi!' : "Bo'lim o'zlashtirildi!"}
        </h2>
        <p className="m3-body text-base text-[var(--md-sys-color-on-surface-variant)]">
          {isQuickTest
            ? "Tezkor xotira tekshiruvini muvaffaqiyatli tugatdingiz."
            : "Ushbu bo'limdagi barcha savollarni 100% o'zlashtirdingiz."}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <M3Card variant="elevated" className="p-6 text-left">
          <div className="w-10 h-10 rounded-[12px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center mb-4">
            <Clock className="w-5 h-5" />
          </div>
          <p className="m3-label text-[var(--md-sys-color-on-surface-variant)] mb-1">Sarflangan vaqt</p>
          <p className="m3-headline text-3xl text-[var(--md-sys-color-on-surface)] tabular-nums">
            {minutes}m {seconds}s
          </p>
        </M3Card>

        <M3Card variant="elevated" className="p-6 text-left">
          <div className="w-10 h-10 rounded-[12px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center mb-4">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div className="flex justify-between items-start gap-2">
            <div>
              <p className="m3-label text-[var(--md-sys-color-on-surface-variant)] mb-1">
                {isQuickTest ? 'Savollar' : 'Jami raundlar'}
              </p>
              <p className="m3-headline text-3xl text-[var(--md-sys-color-on-surface)] tabular-nums">
                {isQuickTest ? session.questions.length : session.rounds} {isQuickTest ? 'ta' : 'raund'}
              </p>
            </div>
            {previousBest && !isQuickTest && (
              <div className="text-right">
                <p className="m3-label text-[var(--md-sys-color-on-surface-variant)] mb-1">Solishtirish</p>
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
                    ? `-${improvement} raund`
                    : improvement < 0
                      ? `+${Math.abs(improvement)} raund`
                      : 'Avvalgidek'}
                </p>
                <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  Oldingi: {previousBest}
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
            <h3 className="m3-title text-lg">Qiyinchilik tug'dirgan savollar</h3>
          </div>
          <div className="space-y-2.5">
            {troublesome.map((q) => (
              <div
                key={q.id}
                className="flex justify-between items-center gap-3 py-2 border-b border-[var(--md-sys-color-outline-variant)]/40 last:border-0"
              >
                <span className="text-sm font-medium truncate">{q.stem}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-error)] text-xs font-bold shrink-0 tabular-nums">
                  {q.wrongCount} xato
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
            Zaif savollarni mashq qilish ({troublesome.length})
          </M3Button>
        </M3Card>
      )}

      <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
        <M3Button
          variant="filled"
          size="lg"
          onClick={onNextSet}
          icon={<ArrowRight className="w-5 h-5" />}
          className="w-full sm:w-auto"
        >
          Keyingi bo'lim
        </M3Button>
        <M3Button
          variant="tonal"
          size="lg"
          onClick={() => {
            const baseUrl =
              typeof window !== 'undefined'
                ? window.location.origin
                : 'https://mastery-quiz-three.vercel.app';
            const text = `🎉 MasteryQuiz: ${session.setId}-bo'lim muvaffaqiyatli yakunlandi!\n⏱ Vaqt: ${minutes}m ${seconds}s\n\n👇 Siz ham bilimingizni sinab ko'ring:`;
            const url = `${baseUrl}/exam?startapp=set_${session.setId}#/packs`;
            const shareLink = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
            const tg = getTelegramWebApp();
            if (tg && typeof tg.openTelegramLink === 'function') {
              tg.openTelegramLink(shareLink);
            } else {
              window.open(shareLink, '_blank', 'noopener,noreferrer');
            }
          }}
          icon={<Send className="w-4 h-4" />}
          className="w-full sm:w-auto"
        >
          Telegramda ulashish
        </M3Button>
        <M3Button variant="outlined" size="lg" onClick={onRetry} className="w-full sm:w-auto">
          Qayta ishlash
        </M3Button>
        <M3Button variant="text" size="lg" onClick={onHome} className="w-full sm:w-auto">
          Bo'limlar menyusi
        </M3Button>
      </div>
    </div>
  );
}
