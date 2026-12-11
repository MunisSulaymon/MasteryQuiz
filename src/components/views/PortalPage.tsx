import React from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  HelpCircle,
  Settings,
  LogIn,
  LogOut,
  ClipboardCheck,
  ArrowRight,
  Info,
  CheckCircle2,
  Cloud,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { QuizPack } from '../../types';
import SettingsModal from '../modals/SettingsModal';
import HelpModal from '../modals/HelpModal';
import { AnimatePresence } from 'motion/react';
import { dataService, triggerFeedback } from '../../services/dataService';
import { triggerHaptic, hasTelegramInitData } from '../../services/telegramService';
import { M3Button, M3Card } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';
import { useTelegramOptional } from '../../context/TelegramContext';
import FinancialShieldCard from './FinancialShieldCard';

interface PortalPageProps {
  user: User | null;
  packs: QuizPack[];
  onLogin: () => void;
  onLogout: () => void;
  isAuthLoading: boolean;
  onStudy: () => void;
  onExam: () => void;
  onMistakes?: () => void;
  mistakeCount?: number;
  onRefreshData?: () => void;
  onOpenSettings?: () => void;
  onOpenHelp?: () => void;
  onOpenAbout?: () => void;
  onOpenWhatsNew?: () => void;
  unreadNewsCount?: number;
}

export default function PortalPage({
  user,
  packs,
  onLogin,
  onLogout,
  isAuthLoading,
  onStudy,
  onExam,
  onMistakes,
  mistakeCount,
  onRefreshData,
  onOpenSettings,
  onOpenHelp,
  onOpenAbout,
  onOpenWhatsNew,
  unreadNewsCount = 0,
}: PortalPageProps) {
  const { t } = useLanguage();
  const [resolvedMistakeCount, setResolvedMistakeCount] = React.useState<number>(
    typeof mistakeCount === 'number' ? mistakeCount : 0
  );

  React.useEffect(() => {
    if (typeof mistakeCount === 'number') {
      setResolvedMistakeCount(mistakeCount);
      return;
    }
    let cancelled = false;
    dataService
      .getMistakeClinicCards()
      .then((cards) => {
        if (!cancelled) setResolvedMistakeCount(cards.length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mistakeCount, packs.length]);
  const tgCtx = useTelegramOptional();
  const isTelegramWebView = Boolean(tgCtx?.hasInitData || hasTelegramInitData());
  const [showTooltip, setShowTooltip] = React.useState(false);
  const [localSettings, setLocalSettings] = React.useState(false);
  const [localHelp, setLocalHelp] = React.useState(false);
  const [guestNoticeDismissed, setGuestNoticeDismissed] = React.useState(() => {
    return localStorage.getItem('portal_tg_guest_notice_dismissed') === 'true';
  });
  const [dismissedTooltip, setDismissedTooltip] = React.useState(() => {
    return localStorage.getItem('portal_tooltip_dismissed') === 'true';
  });

  const totalPacks = packs.length;
  const totalQuestions = React.useMemo(
    () => packs.reduce((acc, p) => acc + (p.questionCount || 0), 0),
    [packs]
  );

  React.useEffect(() => {
    if (!dismissedTooltip && totalPacks === 0) {
      setShowTooltip(true);
    }
  }, [dismissedTooltip, totalPacks]);

  const handleDismissTooltip = () => {
    setShowTooltip(false);
    setDismissedTooltip(true);
    localStorage.setItem('portal_tooltip_dismissed', 'true');
  };

  const openSettings = () => {
    triggerFeedback('click');
    if (onOpenSettings) onOpenSettings();
    else setLocalSettings(true);
  };

  const openHelp = () => {
    triggerFeedback('click');
    if (onOpenHelp) onOpenHelp();
    else setLocalHelp(true);
  };

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden text-[var(--md-sys-color-on-background)]">
      <div className="w-full max-w-4xl min-w-0 mx-auto px-4 sm:px-6 pt-5 sm:pt-8 pb-10 space-y-6">
        {/* Hero Header + Account Bar */}
        <motion.header
          initial={{ y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 min-w-0"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-[18px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-[var(--md-sys-elevation-2)] flex items-center justify-center font-extrabold text-xl tracking-tight shrink-0">
              MQ
            </div>
            <div className="min-w-0">
              <h1 className="m3-display text-3xl sm:text-4xl text-[var(--md-sys-color-on-surface)] break-words">
                Mastery<span className="text-[var(--md-sys-color-primary)]">Quiz</span>
              </h1>
              <p className="m3-body text-sm sm:text-base text-[var(--md-sys-color-on-surface-variant)] mt-0.5 break-words">
                {t('portal.tagline')}
              </p>
            </div>
          </div>

          {/* Account & Quick Utility Actions */}
          <div className="flex items-center gap-2.5 flex-wrap min-w-0 shrink-0">
            {onOpenWhatsNew && (
              <button
                type="button"
                onClick={() => {
                  triggerFeedback('click');
                  onOpenWhatsNew();
                }}
                aria-label={t('whatsNew.openBtn')}
                title={t('whatsNew.openBtn')}
                className="relative w-11 h-11 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
              >
                <Sparkles className="w-5 h-5" />
                {unreadNewsCount > 0 && (
                  <span
                    aria-label={t('whatsNew.unreadBadge', { count: unreadNewsCount })}
                    className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-[10px] font-bold flex items-center justify-center leading-none tabular-nums ring-2 ring-[var(--md-sys-color-background)]"
                  >
                    {unreadNewsCount > 9 ? '9+' : unreadNewsCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={openSettings}
              aria-label={t('portal.openSettings')}
              className="w-11 h-11 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
              title={t('portal.openSettings')}
            >
              <Settings className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={openHelp}
              aria-label={t('portal.openHelpAria')}
              className="w-11 h-11 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
              title={t('portal.openHelp')}
            >
              <HelpCircle className="w-5 h-5" />
            </button>

            {user ? (
              <div className="flex items-center gap-2.5 pl-3 pr-1.5 py-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/50">
                <div className="text-left">
                  <p className="text-[11px] font-semibold text-[var(--md-sys-color-on-surface)] leading-tight truncate max-w-[120px]">
                    {user.displayName || user.email?.split('@')[0]}
                  </p>
                  <p className="text-[10px] text-[var(--md-sys-color-on-surface-variant)] leading-tight">
                    {t('sync.cloudConnected')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label={t('common.signOutAria')}
                  title={t('common.signOut')}
                  className="w-9 h-9 rounded-full bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-error-container)] flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : isTelegramWebView ? (
              <span
                title={t('auth.telegramNoGoogleTitle')}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] text-xs font-semibold border border-[var(--md-sys-color-outline-variant)]/60"
              >
                {t('auth.guestLocalBadge')}
              </span>
            ) : (
              <M3Button
                variant="tonal"
                size="md"
                onClick={onLogin}
                disabled={isAuthLoading}
                icon={<LogIn className="w-4 h-4" />}
              >
                {t('common.signIn')}
              </M3Button>
            )}
          </div>
        </motion.header>

        {/* Onboarding Tooltip */}
        {showTooltip && (
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="rounded-[24px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[var(--md-sys-color-outline-variant)]/40"
          >
            <div className="flex gap-3.5 items-start">
              <div className="w-10 h-10 rounded-[14px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] flex items-center justify-center shrink-0">
                <Info className="w-5 h-5" />
              </div>
              <div>
                <h2 className="m3-title text-base sm:text-lg">{t('portal.welcomeTitle')}</h2>
                <p className="text-sm opacity-90 mt-0.5 leading-relaxed">{t('portal.welcomeDesc')}</p>
              </div>
            </div>
            <M3Button variant="filled" size="md" onClick={handleDismissTooltip}>
              {t('common.understand')}
            </M3Button>
          </motion.div>
        )}

        {/* Guest Cloud Sync Prompt (Standard Browser) vs Guest/Local Notice (Telegram WebView) */}
        {!user && !isAuthLoading && (
          isTelegramWebView ? (
            !guestNoticeDismissed && (
              <div className="w-full text-left rounded-[22px] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[var(--md-sys-color-outline-variant)]/50">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-[14px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                      {t('auth.telegramNoGoogleTitle')}
                    </p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                      {t('auth.telegramNoGoogleDesc')}
                    </p>
                  </div>
                </div>
                <M3Button
                  variant="tonal"
                  size="sm"
                  onClick={() => {
                    setGuestNoticeDismissed(true);
                    localStorage.setItem('portal_tg_guest_notice_dismissed', 'true');
                  }}
                  className="shrink-0 w-full sm:w-auto"
                >
                  {t('auth.continueGuestLocal')}
                </M3Button>
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={onLogin}
              className="w-full text-left rounded-[22px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] p-4 sm:px-5 flex items-center gap-4 hover:brightness-95 transition-all group cursor-pointer m3-focus-ring border border-[var(--md-sys-color-outline-variant)]/40"
            >
              <div className="w-11 h-11 rounded-[14px] bg-[var(--md-sys-color-secondary)] text-[var(--md-sys-color-on-secondary)] flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="m3-label text-[var(--md-sys-color-secondary)]">{t('portal.cloudSaveLabel')}</p>
                <p className="text-sm sm:text-base font-semibold truncate">{t('portal.cloudSavePrompt')}</p>
              </div>
              <ArrowRight className="w-5 h-5 shrink-0 group-hover:translate-x-1 transition-transform" />
            </button>
          )
        )}

        {/* Main Platform Cards — Flexbox column by default, side-by-side on xl+ with strict min-w-0 shrinking */}
        <main className="flex flex-col xl:flex-row gap-4 w-full max-w-full min-w-0">
          {/* Study Platform Card */}
          <M3Card
            variant="elevated"
            onClick={() => {
              triggerHaptic('medium');
              onStudy();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onStudy();
              }
            }}
            className="flex-1 min-w-0 w-full max-w-full p-5 sm:p-7 flex flex-col justify-between gap-6 cursor-pointer hover:shadow-[var(--md-sys-elevation-3)] hover:-translate-y-0.5 active:scale-[0.99] m3-focus-ring relative overflow-hidden group"
          >
            <div className="space-y-4 min-w-0 w-full">
              <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
                <div className="w-14 h-14 rounded-[18px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                  <BookOpen className="w-7 h-7" />
                </div>
                {totalPacks > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-primary)] break-words whitespace-normal">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {t('common.packsCount', { count: totalPacks })}
                  </span>
                )}
              </div>

              <div className="min-w-0 w-full">
                <h2 className="m3-headline text-2xl text-[var(--md-sys-color-on-surface)] break-words whitespace-normal">
                  {t('portal.studyPlatformTitle')}
                </h2>
                <p className="m3-body text-sm text-[var(--md-sys-color-on-surface-variant)] mt-1.5 leading-relaxed break-words whitespace-normal">
                  {t('portal.studyPlatformDesc')}
                </p>
              </div>
            </div>

            <div className="space-y-4 pt-3 border-t border-[var(--md-sys-color-outline-variant)]/50 min-w-0 w-full">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] tabular-nums min-w-0">
                <span className="break-words whitespace-normal">{t('portal.totalPacksLabel', { count: totalPacks })}</span>
                <span className="break-words whitespace-normal">{t('portal.totalQuestionsLabel', { count: totalQuestions })}</span>
              </div>
              <M3Button
                variant="filled"
                size="lg"
                fullWidth
                onClick={(e) => {
                  e.stopPropagation();
                  onStudy();
                }}
                icon={<ArrowRight className="w-4 h-4" />}
              >
                {t('portal.openPlatform')}
              </M3Button>
            </div>
          </M3Card>

          {/* Exam Platform Card */}
          <M3Card
            variant="elevated"
            onClick={() => {
              triggerHaptic('medium');
              onExam();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onExam();
              }
            }}
            className="flex-1 min-w-0 w-full max-w-full p-5 sm:p-7 flex flex-col justify-between gap-6 cursor-pointer hover:shadow-[var(--md-sys-elevation-3)] hover:-translate-y-0.5 active:scale-[0.99] m3-focus-ring relative overflow-hidden group"
          >
            <div className="space-y-4 min-w-0 w-full">
              <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
                <div className="w-14 h-14 rounded-[18px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-7 h-7" />
                </div>
                <span className="text-xs font-semibold text-[var(--md-sys-color-secondary)] break-words whitespace-normal">
                  {t('portal.hemisStandard')}
                </span>
              </div>

              <div className="min-w-0 w-full">
                <h2 className="m3-headline text-2xl text-[var(--md-sys-color-on-surface)] break-words whitespace-normal">
                  {t('portal.examPlatformTitle')}
                </h2>
                <p className="m3-body text-sm text-[var(--md-sys-color-on-surface-variant)] mt-1.5 leading-relaxed break-words whitespace-normal">
                  {t('portal.examPlatformDesc')}
                </p>
              </div>
            </div>

            <div className="space-y-4 pt-3 border-t border-[var(--md-sys-color-outline-variant)]/50 min-w-0 w-full">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] min-w-0">
                <span className="break-words whitespace-normal">{t('portal.examModesSummary')}</span>
                <span className="break-words whitespace-normal">{t('portal.timeControl')}</span>
              </div>
              <M3Button
                variant="tonal"
                size="lg"
                fullWidth
                onClick={(e) => {
                  e.stopPropagation();
                  onExam();
                }}
                icon={<ArrowRight className="w-4 h-4" />}
              >
                {t('portal.openPlatform')}
              </M3Button>
            </div>
          </M3Card>
        </main>

        {/* Scholarship & Loan Shield (Moliyaviy Qalqon) */}
        <section className="w-full max-w-full min-w-0">
          <FinancialShieldCard onPractice={onExam} onOpenSettings={openSettings} />
        </section>

        {/* Weakness Vault (Mistake Clinic) Prominent Entry */}
        {onMistakes && (
          <section className="w-full max-w-full min-w-0">
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                triggerHaptic('medium');
                onMistakes();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onMistakes();
                }
              }}
              className="w-full max-w-full min-w-0 rounded-[24px] p-5 sm:p-6 border border-[var(--md-sys-color-error)]/30 bg-[color-mix(in_srgb,var(--md-sys-color-error-container)_38%,var(--md-sys-color-surface-container-lowest))] shadow-[var(--md-sys-elevation-1)] hover:shadow-[var(--md-sys-elevation-2)] hover:-translate-y-0.5 active:scale-[0.99] transition-all cursor-pointer m3-focus-ring flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <div className="w-12 h-12 rounded-[16px] bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/25 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
                    <h2 className="m3-title text-lg sm:text-xl text-[var(--md-sys-color-on-surface)] break-words">
                      {t('portal.mistakesTitle')}
                    </h2>
                    {resolvedMistakeCount > 0 && (
                      <span className="text-xs font-bold text-[var(--md-sys-color-error)] tabular-nums">
                        · {t('portal.mistakesCount', { count: resolvedMistakeCount })}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--md-sys-color-on-surface-variant)] break-words">
                    {t('portal.mistakesSubtitle')}
                  </p>
                </div>
              </div>

              <M3Button
                variant="destructive"
                size="md"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('medium');
                  onMistakes();
                }}
                icon={<ArrowRight className="w-4 h-4" />}
                className="w-full sm:w-auto shrink-0"
              >
                {t('portal.mistakesBtn')}
              </M3Button>
            </div>
          </section>
        )}
      </div>

      {/* Standalone fallback modals if rendered outside App shell */}
      <AnimatePresence>
        {localSettings && (
          <SettingsModal
            key="local-settings"
            isOpen={localSettings}
            onClose={() => setLocalSettings(false)}
            user={user}
            onRefreshData={onRefreshData}
          />
        )}
        {localHelp && (
          <HelpModal
            key="local-help"
            isOpen={localHelp}
            onClose={() => setLocalHelp(false)}
            onOpenAbout={onOpenAbout}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
