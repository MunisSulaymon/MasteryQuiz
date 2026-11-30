import React from 'react';
import { ChevronRight, Home } from 'lucide-react';
import { useNavigation, AppView } from '../../context/NavigationContext';

const VIEW_NAMES: Record<AppView, string> = {
  landing: 'Asosiy',
  packs: "To'plamlar",
  selection: 'Tanlov',
  quiz: "O'rganish",
  drill: 'Takrorlash',
  summary: 'Xulosa',
  victory: "G'alaba",
  exam: 'Imtihon',
  'exam-run': 'Imtihon jarayoni',
  'exam-results': 'Natijalar',
};

export const Breadcrumb: React.FC = () => {
  const { state, reset } = useNavigation();
  const { stack } = state;

  if (stack.length <= 1) return null;

  return (
    <nav
      className="flex items-center gap-1.5 overflow-x-auto py-1 no-scrollbar scroll-smooth min-w-0"
      aria-label="Breadcrumb"
    >
      <button
        type="button"
        onClick={() => reset('landing')}
        aria-label="Asosiy sahifaga qaytish"
        className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)]/60 transition-colors shrink-0 cursor-pointer m3-focus-ring"
      >
        <Home className="w-4 h-4" />
      </button>

      {stack.map((entry, idx) => {
        if (entry.view === 'landing') return null;
        const isCurrent = idx === stack.length - 1;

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
              {entry.title || VIEW_NAMES[entry.view] || entry.view}
            </span>
          </React.Fragment>
        );
      })}
    </nav>
  );
};
