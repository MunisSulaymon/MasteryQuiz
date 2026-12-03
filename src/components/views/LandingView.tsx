import { User } from 'firebase/auth';
import { motion } from 'motion/react';
import { LogIn, LogOut, Loader2, ClipboardList, ChevronRight, XCircle } from 'lucide-react';
import { QuizSet } from '../../types';
import { M3Button, M3Card } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';
import { useTelegramOptional, useTelegramMainButton } from '../../context/TelegramContext';
import { hasTelegramInitData } from '../../services/telegramService';

interface LandingViewProps {
  inputText: string;
  setInputText: (v: string) => void;
  onParse: () => void;
  user: User | null;
  onLogin: () => void;
  onLogout: () => void;
  isDataLoading: boolean;
  sets: QuizSet[];
  isParsing: boolean;
  parseProgress: number;
  parseError: string | null;
  authError: string | null;
  onClearAuthError?: () => void;
  onBack?: () => void;
}

export default function LandingView({
  inputText,
  setInputText,
  onParse,
  user,
  onLogin,
  onLogout,
  isDataLoading,
  sets,
  isParsing,
  parseProgress,
  parseError,
  authError,
  onClearAuthError,
  onBack,
}: LandingViewProps) {
  const { t } = useLanguage();
  const tgCtx = useTelegramOptional();
  const hasNativeBack = Boolean(tgCtx?.isTelegram && tgCtx.tg?.BackButton);
  const isTelegramWebView = Boolean(tgCtx?.hasInitData || hasTelegramInitData());
  const subtitleParts = t('landing.subtitle').split('{leitner}');

  const mainButtonLabel = sets.length > 0 ? t('landing.continueBtn') : t('landing.parseBtn');
  const nativeMainActive = useTelegramMainButton('landing-view', {
    text: mainButtonLabel,
    onClick: onParse,
    disabled: !inputText.trim() || isParsing,
    loading: isParsing,
    visible: true,
  });

  return (
    <div className="w-full max-w-4xl min-w-0 overflow-x-hidden mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-20 flex flex-col items-center text-center space-y-6">
      <div className="w-full min-w-0 flex flex-wrap justify-between items-center gap-3">
        {onBack && !hasNativeBack ? (
          <M3Button
            variant="outlined"
            size="sm"
            onClick={onBack}
            icon={<ChevronRight className="w-4 h-4 rotate-180" />}
          >
            {t('common.backShort')}
          </M3Button>
        ) : (
          <div />
        )}

        {user ? (
          <div className="flex items-center gap-3 bg-[var(--md-sys-color-surface-container)] p-1.5 pl-3 rounded-full border border-[var(--md-sys-color-outline-variant)]/50">
            {user.photoURL && (
              <img referrerPolicy="no-referrer" src={user.photoURL} alt="" className="w-7 h-7 rounded-full" />
            )}
            <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] hidden sm:inline">
              {user.email}
            </span>
            <button
              type="button"
              onClick={onLogout}
              aria-label={t('common.signOut')}
              className="w-9 h-9 hover:bg-[var(--md-sys-color-error-container)] rounded-full text-[var(--md-sys-color-error)] flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : isTelegramWebView ? (
          <span
            title={t('auth.telegramNoGoogleTitle')}
            className="inline-flex items-center px-3 py-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] text-xs font-semibold border border-[var(--md-sys-color-outline-variant)]/50"
          >
            {t('auth.guestLocalBadge')}
          </span>
        ) : (
          <M3Button variant="tonal" size="sm" onClick={onLogin} icon={<LogIn className="w-4 h-4" />}>
            {t('portal.signInSync')}
          </M3Button>
        )}
      </div>

      <div className="space-y-3">
        <div className="w-16 h-16 mx-auto rounded-[20px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center">
          <ClipboardList className="w-8 h-8" />
        </div>
        <h1 className="m3-display text-3xl sm:text-5xl text-[var(--md-sys-color-on-surface)]">
          {t('landing.title')}
        </h1>
        <p className="m3-body text-sm sm:text-base text-[var(--md-sys-color-on-surface-variant)] max-w-xl mx-auto">
          {subtitleParts[0]}
          <span className="font-semibold text-[var(--md-sys-color-primary)]">
            {t('landing.leitnerHighlight')}
          </span>
          {subtitleParts[1] || ''}
        </p>
      </div>

      {isDataLoading && (
        <div className="flex items-center gap-2 text-[var(--md-sys-color-primary)] font-semibold text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{t('landing.restoreProgress')}</span>
        </div>
      )}

      {authError && (
        <div className="w-full rounded-[18px] bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] px-5 py-4 flex items-center justify-between gap-3 text-left border border-[var(--md-sys-color-outline-variant)]/40">
          <div className="flex items-center gap-3">
            <XCircle className="w-5 h-5 shrink-0" />
            <p className="text-sm font-medium">{authError}</p>
          </div>
          {onClearAuthError && (
            <button
              type="button"
              onClick={onClearAuthError}
              aria-label={t('common.dismissMessage')}
              className="p-1.5 hover:bg-black/10 rounded-full transition-colors cursor-pointer"
            >
              <XCircle className="w-5 h-5 opacity-70" />
            </button>
          )}
        </div>
      )}

      {parseError && (
        <div className="w-full rounded-[18px] bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] px-5 py-4 flex items-center gap-3 text-left border border-[var(--md-sys-color-error)]/30">
          <XCircle className="w-5 h-5 shrink-0" />
          <p className="text-sm font-medium">{parseError}</p>
        </div>
      )}

      {/* Solid High-Contrast Textarea Container */}
      <M3Card variant="elevated" className="w-full p-4 sm:p-6 text-left">
        <label htmlFor="question-input" className="sr-only">
          {t('landing.textareaLabel')}
        </label>
        <textarea
          id="question-input"
          className="w-full h-80 p-5 bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60 rounded-[18px] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--md-sys-color-primary)_20%,transparent)] outline-none transition-all font-mono text-sm resize-none"
          placeholder={t('landing.textareaPlaceholder')}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
        />
      </M3Card>

      {!nativeMainActive && (
        <M3Button
          id="parse-btn"
          variant="filled"
          size="lg"
          onClick={onParse}
          disabled={!inputText.trim() || isParsing}
          className="w-full sm:w-auto sm:min-w-[260px]"
        >
          {isParsing ? (
            <div className="flex flex-col items-center gap-1 w-full">
              <div className="flex items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>
                  {t('landing.parsingBtn')} {parseProgress}%
                </span>
              </div>
              <div className="w-full h-1 bg-white/25 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-white"
                  initial={{ width: 0 }}
                  animate={{ width: `${parseProgress}%` }}
                />
              </div>
            </div>
          ) : (
            <>
              <span>{mainButtonLabel}</span>
              <ChevronRight className="w-5 h-5" />
            </>
          )}
        </M3Button>
      )}
    </div>
  );
}
