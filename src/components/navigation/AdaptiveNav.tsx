import React from 'react';
import { Link } from 'react-router-dom';
import { Home, BookOpen, ClipboardCheck, Settings, HelpCircle, Sun, Moon, Monitor, Info } from 'lucide-react';
import { AppView } from '../../context/NavigationContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { cn } from '../../lib/utils';
import { triggerHaptic } from '../../services/telegramService';

interface AdaptiveNavProps {
  currentView: AppView;
  onNavigate: (view: 'landing' | 'packs' | 'exam' | 'about') => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  unreadNewsCount?: number;
}

export const AdaptiveNav: React.FC<AdaptiveNavProps> = ({
  currentView,
  onNavigate,
  onOpenSettings,
  onOpenHelp,
  unreadNewsCount = 0,
}) => {
  const { themeMode, cycleThemeMode } = useTheme();
  const { t } = useLanguage();

  // Hide global navigation chrome during immersive study/exam sessions
  if (currentView === 'quiz' || currentView === 'drill' || currentView === 'exam-run') {
    return null;
  }

  const isStudyActive =
    currentView === 'packs' ||
    currentView === 'selection' ||
    currentView === 'summary' ||
    currentView === 'victory' ||
    currentView === 'mistakes';

  const isExamActive = currentView === 'exam' || currentView === 'exam-results';
  const isPortalActive = currentView === 'landing';
  const isAboutActive = currentView === 'about';

  const navItems: Array<{
    id: string;
    label: string;
    icon: typeof Home;
    active: boolean;
    to?: string;
    onClick: () => void;
  }> = [
    {
      id: 'landing',
      label: t('nav.home'),
      icon: Home,
      active: isPortalActive,
      to: '/',
      onClick: () => onNavigate('landing'),
    },
    {
      id: 'packs',
      label: t('nav.study'),
      icon: BookOpen,
      active: isStudyActive,
      to: '/#/packs',
      onClick: () => onNavigate('packs'),
    },
    {
      id: 'exam',
      label: t('nav.exam'),
      icon: ClipboardCheck,
      active: isExamActive,
      to: '/exam',
      onClick: () => onNavigate('exam'),
    },
    {
      id: 'settings',
      label: t('nav.settings'),
      icon: Settings,
      active: false,
      onClick: onOpenSettings,
    },
    {
      id: 'help',
      label: t('nav.help'),
      icon: HelpCircle,
      active: isAboutActive,
      onClick: onOpenHelp,
    },
  ];

  const desktopNavItems = [
    ...navItems.slice(0, 4),
    {
      id: 'about',
      label: t('nav.about'),
      icon: Info,
      active: isAboutActive,
      to: '/about',
      onClick: () => onNavigate('about'),
    },
    {
      ...navItems[4],
      active: false,
    },
  ];

  const ThemeIcon = themeMode === 'dark' ? Moon : themeMode === 'light' ? Sun : Monitor;
  const themeLabel =
    themeMode === 'dark'
      ? t('settings.themeDarkLong')
      : themeMode === 'light'
        ? t('settings.themeLightLong')
        : t('settings.themeSystemLong');

  return (
    <>
      {/* Desktop Navigation Rail (Material 3 Glass Rail — in-flow shrink-0 flex sibling) */}
      <aside
        aria-label={t('nav.ariaMain')}
        className="hidden md:flex shrink-0 w-[84px] h-full z-[58] m3-glass border-y-0 border-l-0 flex-col items-center justify-between py-5 px-2 overflow-y-auto no-scrollbar"
      >
        <div className="flex flex-col items-center gap-6 w-full">
          {/* Brand Emblem */}
          <Link
            to="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                triggerHaptic('light');
                onNavigate('landing');
              }
            }}
            aria-label={t('nav.ariaHome')}
            className="w-12 h-12 rounded-[16px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-extrabold text-lg tracking-tight flex items-center justify-center shadow-[var(--md-sys-elevation-2)] hover:brightness-105 active:scale-95 transition-all cursor-pointer m3-focus-ring"
          >
            MQ
          </Link>

          {/* Rail Destinations */}
          <nav className="flex flex-col items-center gap-2.5 w-full">
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              const inner = (
                <>
                  <div
                    className={cn(
                      'relative w-14 h-8 rounded-full flex items-center justify-center transition-all duration-200',
                      item.active
                        ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                        : 'text-[var(--md-sys-color-on-surface-variant)] group-hover:bg-[var(--md-sys-color-surface-container-highest)]/70'
                    )}
                  >
                    <Icon className="w-5 h-5" />
                    {item.id === 'about' && unreadNewsCount > 0 && (
                      <span
                        aria-label={t('whatsNew.unreadBadge', { count: unreadNewsCount })}
                        className="absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-[10px] font-bold flex items-center justify-center leading-none tabular-nums"
                      >
                        {unreadNewsCount > 9 ? '9+' : unreadNewsCount}
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      'text-[11px] font-semibold tracking-tight whitespace-nowrap',
                      item.active
                        ? 'text-[var(--md-sys-color-on-surface)]'
                        : 'text-[var(--md-sys-color-on-surface-variant)]'
                    )}
                  >
                    {item.label}
                  </span>
                </>
              );

              if (item.to) {
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                        e.preventDefault();
                        triggerHaptic('light');
                        item.onClick();
                      }
                    }}
                    aria-current={item.active ? 'page' : undefined}
                    className="group flex flex-col items-center gap-1 w-full py-1 cursor-pointer m3-focus-ring rounded-xl"
                  >
                    {inner}
                  </Link>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    item.onClick();
                  }}
                  aria-current={item.active ? 'page' : undefined}
                  className="group flex flex-col items-center gap-1 w-full py-1 cursor-pointer m3-focus-ring rounded-xl"
                >
                  {inner}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Theme Cycle Trigger */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection');
            cycleThemeMode();
          }}
          title={themeLabel}
          aria-label={t('nav.themeAria', { label: themeLabel })}
          className="w-12 h-12 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center border border-[var(--md-sys-color-outline-variant)]/50 transition-all active:scale-95 cursor-pointer m3-focus-ring"
        >
          <ThemeIcon className="w-5 h-5" />
        </button>
      </aside>

      {/* Mobile Bottom Navigation Bar (Material 3 Glass Bar) */}
      <nav
        aria-label={t('nav.ariaMobile')}
        className="md:hidden fixed tg-safe-bottom-nav left-0 right-0 w-full max-w-full z-[58] m3-glass border-b-0 border-l-0 border-r-0"
      >
        <div className="h-full max-w-md mx-auto grid grid-cols-5 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const inner = (
              <>
                <div
                  className={cn(
                    'relative w-12 h-7 rounded-full flex items-center justify-center transition-all duration-200',
                    item.active
                      ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                      : 'text-[var(--md-sys-color-on-surface-variant)]'
                  )}
                >
                  <Icon className="w-5 h-5" />
                  {item.id === 'help' && unreadNewsCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 right-2.5 w-2 h-2 rounded-full bg-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-surface)]"
                    />
                  )}
                </div>
                <span
                  className={cn(
                    'text-[10px] font-semibold leading-none whitespace-nowrap',
                    item.active
                      ? 'text-[var(--md-sys-color-on-surface)]'
                      : 'text-[var(--md-sys-color-on-surface-variant)]'
                  )}
                >
                  {item.label}
                </span>
              </>
            );

            if (item.to) {
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      e.preventDefault();
                      triggerHaptic('light');
                      item.onClick();
                    }
                  }}
                  aria-current={item.active ? 'page' : undefined}
                  className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] cursor-pointer m3-focus-ring rounded-xl"
                >
                  {inner}
                </Link>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  item.onClick();
                }}
                aria-current={item.active ? 'page' : undefined}
                className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] cursor-pointer m3-focus-ring rounded-xl"
              >
                {inner}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
