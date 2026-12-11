import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  ShieldAlert,
  Brain,
  Sparkles,
  Cpu,
  Share2,
  Timer,
  ExternalLink,
  Settings,
  Info,
  BookOpen,
  SlidersHorizontal,
  Rocket,
  Zap,
  Wrench,
} from 'lucide-react';
import { M3Button, M3Card, M3Tabs, M3TabOption } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';
import { useTelegramOptional } from '../../context/TelegramContext';
import { triggerHaptic } from '../../services/telegramService';
import { CURRENT_APP_VERSION } from '../../data/changelog';
import {
  isNewsItemUnread,
  useLatestNews,
} from '../../services/newsService';

export const GITHUB_REPO_URL = 'https://github.com/MunisSulaymon/MasteryQuiz';
export const APP_VERSION = `v${CURRENT_APP_VERSION}`;

type AboutTabId = 'guide' | 'whats-new';

interface AboutHelpViewProps {
  onOpenSettings?: () => void;
  initialTab?: AboutTabId;
}

function GitHubMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

interface FeatureGuideItem {
  id: string;
  icon: React.ReactNode;
  name: string;
  what: string;
  how: string;
  accent?: 'error' | 'primary' | 'secondary';
}

export default function AboutHelpView({
  onOpenSettings,
  initialTab = 'guide',
}: AboutHelpViewProps) {
  const { language, t } = useLanguage();
  const tgCtx = useTelegramOptional();
  const [activeTab, setActiveTab] = useState<AboutTabId>(initialTab);
  const { items: newsItems, lastSeenId, unreadCount, markAllSeen } = useLatestNews();

  const initialSeenRef = React.useRef<string | null>(lastSeenId);
  React.useEffect(() => {
    if (activeTab === 'whats-new' && unreadCount > 0) {
      const timer = window.setTimeout(() => {
        markAllSeen();
      }, 1200);
      return () => window.clearTimeout(timer);
    }
  }, [activeTab, unreadCount, markAllSeen]);

  const aboutTabs: M3TabOption<AboutTabId>[] = useMemo(
    () => [
      { id: 'guide', label: t('about.tabGuide'), icon: <BookOpen className="w-4 h-4" /> },
      {
        id: 'whats-new',
        label:
          unreadCount > 0
            ? `${t('about.tabWhatsNew')} (${unreadCount})`
            : t('about.tabWhatsNew'),
        icon: <Sparkles className="w-4 h-4" />,
      },
    ],
    [t, unreadCount]
  );

  const handleGitHubClick: React.MouseEventHandler<HTMLAnchorElement> = (e) => {
    triggerHaptic('light');
    if (tgCtx?.isTelegram && tgCtx.tg?.openLink) {
      e.preventDefault();
      tgCtx.tg.openLink(GITHUB_REPO_URL);
    }
  };

  const studyFeatures: FeatureGuideItem[] = [
    {
      id: 'weakness-vault',
      icon: <ShieldAlert className="w-5 h-5" />,
      name: t('about.featWeaknessName'),
      what: t('about.featWeaknessWhat'),
      how: t('about.featWeaknessHow'),
      accent: 'error',
    },
    {
      id: 'confidence-grading',
      icon: <Brain className="w-5 h-5" />,
      name: t('about.featConfidenceName'),
      what: t('about.featConfidenceWhat'),
      how: t('about.featConfidenceHow'),
      accent: 'primary',
    },
    {
      id: 'warmup-pretest',
      icon: <Sparkles className="w-5 h-5" />,
      name: t('about.featPretestName'),
      what: t('about.featPretestWhat'),
      how: t('about.featPretestHow'),
      accent: 'secondary',
    },
  ];

  const examAndPlatformFeatures: FeatureGuideItem[] = [
    {
      id: 'ai-generator',
      icon: <Cpu className="w-5 h-5" />,
      name: t('about.featAiName'),
      what: t('about.featAiWhat'),
      how: t('about.featAiHow'),
      accent: 'primary',
    },
    {
      id: 'deck-sharing',
      icon: <Share2 className="w-5 h-5" />,
      name: t('about.featShareName'),
      what: t('about.featShareWhat'),
      how: t('about.featShareHow'),
      accent: 'secondary',
    },
    {
      id: 'focus-timer',
      icon: <Timer className="w-5 h-5" />,
      name: t('about.featTimerName'),
      what: t('about.featTimerWhat'),
      how: t('about.featTimerHow'),
      accent: 'primary',
    },
  ];

  const settingsReference = [
    {
      key: 'confidence',
      name: t('about.refConfidenceName'),
      defaultValue: t('about.refConfidenceDefault'),
      description: t('about.refConfidenceDesc'),
    },
    {
      key: 'pretest',
      name: t('about.refPretestName'),
      defaultValue: t('about.refPretestDefault'),
      description: t('about.refPretestDesc'),
    },
    {
      key: 'timer',
      name: t('about.refTimerName'),
      defaultValue: t('about.refTimerDefault'),
      description: t('about.refTimerDesc'),
    },
    {
      key: 'set-size',
      name: t('about.refSetSizeName'),
      defaultValue: t('about.refSetSizeDefault'),
      description: t('about.refSetSizeDesc'),
    },
    {
      key: 'exam-time',
      name: t('about.refExamTimeName'),
      defaultValue: t('about.refExamTimeDefault'),
      description: t('about.refExamTimeDesc'),
    },
    {
      key: 'sound',
      name: t('about.refSoundName'),
      defaultValue: t('about.refSoundDefault'),
      description: t('about.refSoundDesc'),
    },
    {
      key: 'haptics',
      name: t('about.refHapticsName'),
      defaultValue: t('about.refHapticsDefault'),
      description: t('about.refHapticsDesc'),
    },
    {
      key: 'daily-goal',
      name: t('about.refGoalName'),
      defaultValue: t('about.refGoalDefault'),
      description: t('about.refGoalDesc'),
    },
    {
      key: 'theme',
      name: t('about.refThemeName'),
      defaultValue: t('about.refThemeDefault'),
      description: t('about.refThemeDesc'),
    },
  ];

  const renderFeatureGroup = (title: string, items: FeatureGuideItem[]) => (
    <M3Card variant="elevated" className="w-full min-w-0 overflow-hidden">
      <div className="px-5 py-4 sm:px-6 border-b border-[var(--md-sys-color-outline-variant)]/45 bg-[var(--md-sys-color-surface-container-low)]/75">
        <h3 className="m3-title text-base sm:text-lg text-[var(--md-sys-color-on-surface)] break-words">
          {title}
        </h3>
      </div>

      <div className="divide-y divide-[var(--md-sys-color-outline-variant)]/45">
        {items.map((item) => {
          const iconContainerClass =
            item.accent === 'error'
              ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
              : item.accent === 'secondary'
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]';

          return (
            <div key={item.id} className="p-5 sm:p-6 flex items-start gap-4 min-w-0">
              <div
                className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 mt-0.5 ${iconContainerClass}`}
              >
                {item.icon}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <h4 className="text-base font-bold text-[var(--md-sys-color-on-surface)] break-words wrap-anywhere">
                  {item.name}
                </h4>
                <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words wrap-anywhere">
                  <span className="font-semibold text-[var(--md-sys-color-on-surface)]">
                    {t('about.labelWhatDoes')}
                  </span>{' '}
                  {item.what}
                </p>
                <p className="text-xs sm:text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words wrap-anywhere">
                  <span className="font-semibold text-[var(--md-sys-color-primary)]">
                    {t('about.labelHowEnable')}
                  </span>{' '}
                  {item.how}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </M3Card>
  );

  return (
    <div className="w-full max-w-4xl min-w-0 overflow-x-hidden mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 space-y-8">
      {/* Section A: About MasteryQuiz */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
      >
        <M3Card variant="elevated" className="m3-glass p-5 sm:p-8 space-y-6 w-full min-w-0">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-[16px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
              <Info className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums break-words">
                {t('about.metaLine')}
              </p>
              <h1 className="m3-display text-2xl sm:text-4xl text-[var(--md-sys-color-on-surface)] text-balance break-words">
                {t('about.pageTitle')}
              </h1>
              <p className="m3-body text-sm sm:text-base text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                {t('about.pageSubtitle')}
              </p>
            </div>
          </div>

          <div className="pt-5 border-t border-[var(--md-sys-color-outline-variant)]/45 space-y-2.5 min-w-0">
            <h2 className="m3-title text-base sm:text-lg text-[var(--md-sys-color-on-surface)]">
              {t('about.missionHeading')}
            </h2>
            <p className="text-sm sm:text-base text-[var(--md-sys-color-on-surface-variant)] leading-relaxed max-w-3xl break-words">
              {t('about.missionBody')}
            </p>
          </div>

          <div className="pt-5 border-t border-[var(--md-sys-color-outline-variant)]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
            <div className="flex items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
              <span>{t('about.versionLabel')}:</span>
              <span className="font-mono font-bold text-[var(--md-sys-color-primary)]">
                {APP_VERSION}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
              {onOpenSettings && (
                <M3Button
                  variant="tonal"
                  size="lg"
                  onClick={onOpenSettings}
                  icon={<Settings className="w-4 h-4" />}
                >
                  {t('about.openSettingsBtn')}
                </M3Button>
              )}
              <M3Button
                variant="filled"
                size="lg"
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                onAnchorClick={handleGitHubClick}
                icon={<GitHubMark className="w-4 h-4" />}
              >
                <span>{t('about.githubBtn')}</span>
                <ExternalLink className="w-4 h-4 opacity-85" />
              </M3Button>
            </div>
          </div>
        </M3Card>
      </motion.section>

      {/* Section Switcher: Feature Guide vs What's New (Yangiliklar) */}
      <M3Tabs
        tabs={aboutTabs}
        activeTab={activeTab}
        onChange={(tab) => {
          triggerHaptic('selection');
          setActiveTab(tab);
        }}
        idPrefix="about"
        ariaLabel={t('about.pageTitle')}
      />

      {activeTab === 'whats-new' && (
        <section
          role="tabpanel"
          id="about-panel-whats-new"
          aria-labelledby="about-tab-whats-new"
          className="space-y-4 min-w-0"
        >
          <div className="space-y-1 px-1">
            <div className="flex items-center gap-2.5 text-[var(--md-sys-color-primary)]">
              <Sparkles className="w-5 h-5 shrink-0" />
              <h2 className="m3-headline text-xl sm:text-2xl text-[var(--md-sys-color-on-surface)] break-words">
                {t('about.whatsNewHeading')}
              </h2>
            </div>
            <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
              {t('about.whatsNewSubtitle')}
            </p>
          </div>

          <M3Card variant="elevated" className="w-full min-w-0 overflow-hidden">
            <div className="divide-y divide-[var(--md-sys-color-outline-variant)]/45">
              {newsItems.map((entry, idx) => {
                const isNew = isNewsItemUnread(idx, newsItems, initialSeenRef.current);
                const catLabelKey =
                  entry.category === 'fix'
                    ? 'whatsNew.catFix'
                    : entry.category === 'improvement'
                      ? 'whatsNew.catImprovement'
                      : 'whatsNew.catFeature';
                const catBadgeClass =
                  entry.category === 'fix'
                    ? 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]'
                    : entry.category === 'improvement'
                      ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                      : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]';
                const CatIcon =
                  entry.category === 'fix'
                    ? Wrench
                    : entry.category === 'improvement'
                      ? Zap
                      : Rocket;
                const localizedTitle =
                  entry.title[language] || entry.title.en || entry.title.uz;
                const localizedSummary =
                  entry.summary[language] || entry.summary.en || entry.summary.uz;

                return (
                  <article
                    key={entry.id}
                    className={`p-5 sm:p-6 space-y-2 min-w-0 break-words ${
                      isNew
                        ? 'bg-[color-mix(in_srgb,var(--md-sys-color-primary-container)_20%,transparent)]'
                        : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${catBadgeClass}`}
                      >
                        <CatIcon className="w-3.5 h-3.5 shrink-0" />
                        {t(catLabelKey)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.date}</span>
                      {isNew && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--md-sys-color-primary)] font-bold">
                            {t('whatsNew.latestTag')}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-[var(--md-sys-color-on-surface)] break-words wrap-anywhere">
                      {localizedTitle}
                    </h3>

                    <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words wrap-anywhere">
                      {localizedSummary}
                    </p>
                  </article>
                );
              })}
            </div>
          </M3Card>
        </section>
      )}

      {activeTab === 'guide' && (
        <div
          role="tabpanel"
          id="about-panel-guide"
          aria-labelledby="about-tab-guide"
          className="space-y-8 min-w-0"
        >
          {/* Section B: Feature Guide */}
          <section className="space-y-4 min-w-0">
            <div className="space-y-1 px-1">
              <div className="flex items-center gap-2.5 text-[var(--md-sys-color-primary)]">
                <BookOpen className="w-5 h-5 shrink-0" />
                <h2 className="m3-headline text-xl sm:text-2xl text-[var(--md-sys-color-on-surface)] break-words">
                  {t('about.guideHeading')}
                </h2>
              </div>
              <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                {t('about.guideSubtitle')}
              </p>
            </div>

            <div className="space-y-5 min-w-0">
              {renderFeatureGroup(t('about.catStudyCognitive'), studyFeatures)}
              {renderFeatureGroup(t('about.catExamShare'), examAndPlatformFeatures)}
            </div>
          </section>

          {/* Section C: Settings Quick-Reference */}
          <section className="space-y-4 min-w-0">
            <div className="space-y-1 px-1">
              <div className="flex items-center gap-2.5 text-[var(--md-sys-color-secondary)]">
                <SlidersHorizontal className="w-5 h-5 shrink-0" />
                <h2 className="m3-headline text-xl sm:text-2xl text-[var(--md-sys-color-on-surface)] break-words">
                  {t('about.refHeading')}
                </h2>
              </div>
              <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                {t('about.refSubtitle')}
              </p>
            </div>

            <M3Card variant="elevated" className="w-full min-w-0 overflow-hidden">
              {/* Desktop / Tablet Column Headers */}
              <div className="hidden sm:grid sm:grid-cols-12 gap-4 px-6 py-3.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] border-b border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-low)]/75">
                <div className="sm:col-span-4">{t('about.colSetting')}</div>
                <div className="sm:col-span-2">{t('about.colDefault')}</div>
                <div className="sm:col-span-6">{t('about.colMeaning')}</div>
              </div>

              <div className="divide-y divide-[var(--md-sys-color-outline-variant)]/45">
                {settingsReference.map((row) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-4 px-5 py-4 sm:px-6 items-start min-w-0"
                  >
                    <div className="sm:col-span-4 font-semibold text-sm text-[var(--md-sys-color-on-surface)] break-words wrap-anywhere">
                      {row.name}
                    </div>
                    <div className="sm:col-span-2 text-xs font-semibold text-[var(--md-sys-color-primary)] tabular-nums break-words">
                      {row.defaultValue}
                    </div>
                    <div className="sm:col-span-6 text-xs sm:text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words wrap-anywhere">
                      {row.description}
                    </div>
                  </div>
                ))}
              </div>
            </M3Card>
          </section>
        </div>
      )}
    </div>
  );
}
