import React from 'react';
import { ChevronRight, Home } from 'lucide-react';
import { useNavigation, AppView } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { TranslationKey } from '../../translations';

const VIEW_KEYS: Record<AppView, TranslationKey> = {
  landing: 'view.landing',
  packs: 'view.packs',
  selection: 'view.selection',
  quiz: 'view.quiz',
  drill: 'view.drill',
  summary: 'view.summary',
  victory: 'view.victory',
  mistakes: 'view.mistakes',
  share: 'view.share',
  about: 'view.about',
  exam: 'view.exam',
  'exam-run': 'view.examRun',
  'exam-results': 'view.examResults',
};

export const Breadcrumb: React.FC = () => {
  const { state, reset } = useNavigation();
  const { t } = useLanguage();
  const { stack } = state;

  if (stack.length <= 1) return null;

  return (
    <nav
      className="flex items-center gap-1.5 overflow-x-auto py-1 no-scrollbar scroll-smooth min-w-0"
      aria-label={t('nav.breadcrumbAria')}
    >
      <button
        type="button"
        onClick={() => reset('landing')}
        aria-label={t('nav.breadcrumbHomeAria')}
        className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)]/60 transition-colors shrink-0 cursor-pointer m3-focus-ring"
      >
        <Home className="w-4 h-4" />
      </button>

      {stack.map((entry, idx) => {
        if (entry.view === 'landing') return null;
        const isCurrent = idx === stack.length - 1;
        const viewKey = VIEW_KEYS[entry.view];

        return (
          <React.Fragment key={idx}>
            <ChevronRight className="w-3.5 h-3.5 text-[var(--md-sys-color-outline)] shrink-0" aria-hidden="true" />
            <span
              aria-current={isCurrent ? 'page' : undefined}
              className={`text-xs font-semibold whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full ${
                isCurrent
                  ? 'text-[var(--md-sys-color-on-primary-container)] bg-[var(--md-sys-color-primary-container)]/75'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              {entry.title || (viewKey ? t(viewKey) : entry.view)}
            </span>
          </React.Fragment>
        );
      })}
    </nav>
  );
};
