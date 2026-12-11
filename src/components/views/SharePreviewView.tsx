import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  BookOpen,
  Download,
  Home,
  Loader2,
  Clock,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { M3Button, M3Card } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';
import { triggerHaptic } from '../../services/telegramService';

export interface SharedDeckResponse {
  id?: string;
  shareId?: string;
  name: string;
  color?: string;
  setSize?: number;
  questionCount?: number;
  questions: Array<{
    id?: string;
    text: string;
    options: string[];
    correctIndex?: number;
    difficulty?: 'oson' | 'orta' | 'qiyin';
    topic?: string | null;
    explanation?: string;
    sourceSnippet?: string;
    sourceReference?: string;
  }>;
}

interface SharePreviewViewProps {
  onSaveDeck: (deck: SharedDeckResponse) => Promise<void>;
  onGoHome: () => void;
}

export default function SharePreviewView({ onSaveDeck, onGoHome }: SharePreviewViewProps) {
  const { shareId } = useParams<{ shareId: string }>();
  const { t } = useLanguage();

  const [deck, setDeck] = useState<SharedDeckResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExpired, setIsExpired] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fetchSharedDeck = useCallback(async () => {
    if (!shareId) {
      setIsExpired(true);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setIsExpired(false);
    setLoadError(null);

    try {
      const res = await fetch(`/api/share/${encodeURIComponent(shareId)}`);
      if (res.status === 404) {
        setIsExpired(true);
        return;
      }
      if (!res.ok) {
        setLoadError(t('telegram.deckNotFound'));
        return;
      }
      const data = (await res.json()) as SharedDeckResponse;
      if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
        setIsExpired(true);
        return;
      }
      setDeck({ ...data, shareId });
    } catch (err) {
      console.error('Failed to fetch shared deck route:', err);
      setLoadError(t('errors.retryTryAgain'));
    } finally {
      setIsLoading(false);
    }
  }, [shareId, t]);

  useEffect(() => {
    fetchSharedDeck();
  }, [fetchSharedDeck]);

  const handleSave = async () => {
    if (!deck || isSaving) return;
    setIsSaving(true);
    triggerHaptic('medium');
    try {
      await onSaveDeck(deck);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 w-full max-w-2xl min-w-0 mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center gap-4 text-center">
        <Loader2 className="w-10 h-10 text-[var(--md-sys-color-primary)] animate-spin" />
        <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {t('share.previewLoading')}
        </p>
      </div>
    );
  }

  if (isExpired) {
    return (
      <div className="flex-1 w-full max-w-xl min-w-0 mx-auto px-4 sm:px-6 py-12 flex items-center justify-center">
        <M3Card variant="elevated" className="w-full min-w-0 p-6 sm:p-9 text-center space-y-5">
          <div className="w-16 h-16 rounded-[20px] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center mx-auto">
            <Clock className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="m3-headline text-2xl text-[var(--md-sys-color-on-surface)] break-words">
              {t('telegram.expiredTitle')}
            </h1>
            <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] break-words">
              {t('telegram.expiredMessage')}
            </p>
            <p className="text-xs sm:text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
              {t('telegram.expiredDesc')}
            </p>
          </div>
          <M3Button
            variant="filled"
            size="lg"
            fullWidth
            onClick={onGoHome}
            icon={<Home className="w-4 h-4" />}
          >
            {t('share.previewBackHome')}
          </M3Button>
        </M3Card>
      </div>
    );
  }

  if (loadError || !deck) {
    return (
      <div className="flex-1 w-full max-w-xl min-w-0 mx-auto px-4 sm:px-6 py-12 flex items-center justify-center">
        <M3Card variant="elevated" className="w-full min-w-0 p-6 sm:p-9 text-center space-y-5">
          <div className="w-16 h-16 rounded-[20px] bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="m3-headline text-xl text-[var(--md-sys-color-on-surface)]">
              {t('common.errorTitle')}
            </h1>
            <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
              {loadError || t('telegram.deckNotFound')}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <M3Button variant="filled" size="md" className="flex-1" onClick={fetchSharedDeck}>
              {t('common.retry')}
            </M3Button>
            <M3Button variant="outlined" size="md" className="flex-1" onClick={onGoHome}>
              {t('share.previewBackHome')}
            </M3Button>
          </div>
        </M3Card>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl min-w-0 overflow-x-hidden mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full min-w-0 space-y-6"
      >
        {/* Hero Deck Preview Card */}
        <M3Card variant="elevated" className="w-full min-w-0 p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-14 h-14 rounded-[18px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
              <BookOpen className="w-7 h-7" />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-primary)] font-bold">
                {t('telegram.sharedPreviewTitle')}
              </p>
              <h1 className="m3-display text-2xl sm:text-3xl text-[var(--md-sys-color-on-surface)] break-words [overflow-wrap:anywhere]">
                {deck.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm font-medium text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                <span>{t('common.questionsCount', { count: deck.questions.length })}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[var(--md-sys-color-success)] font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {t('telegram.sharedPreviewHint')}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/45">
            <M3Button
              variant="filled"
              size="lg"
              disabled={isSaving}
              onClick={handleSave}
              icon={
                isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )
              }
              className="flex-1"
            >
              {isSaving ? t('telegram.savingDeck') : t('telegram.saveToMyDecks')}
            </M3Button>
            <M3Button
              variant="outlined"
              size="lg"
              disabled={isSaving}
              onClick={onGoHome}
              icon={<Home className="w-4 h-4" />}
              className="sm:w-auto"
            >
              {t('share.previewBackHome')}
            </M3Button>
          </div>
        </M3Card>

        {/* Sample Questions List */}
        <M3Card variant="outlined" className="w-full min-w-0 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <h2 className="m3-title text-base text-[var(--md-sys-color-on-surface)]">
              {t('telegram.sharedPreviewQuestionsLabel')}
            </h2>
            <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
              {Math.min(5, deck.questions.length)} / {deck.questions.length}
            </span>
          </div>

          <div className="flex flex-col gap-3 w-full min-w-0">
            {deck.questions.slice(0, 5).map((q, idx) => (
              <div
                key={`${q.id || 'q'}-${idx}`}
                className="p-4 rounded-[16px] bg-[var(--md-sys-color-surface-container)] text-sm text-[var(--md-sys-color-on-surface)] leading-relaxed break-words [overflow-wrap:anywhere] w-full min-w-0"
              >
                <span className="font-bold text-[var(--md-sys-color-primary)] mr-2 tabular-nums">
                  {idx + 1}.
                </span>
                <span className="font-medium">{q.text}</span>
              </div>
            ))}
          </div>

          {deck.questions.length > 5 && (
            <p className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] pt-1">
              {t('telegram.sharedPreviewMoreQuestions', {
                count: deck.questions.length - 5,
              })}
            </p>
          )}
        </M3Card>
      </motion.div>
    </div>
  );
}
