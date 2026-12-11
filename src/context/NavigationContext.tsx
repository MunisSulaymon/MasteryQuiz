import React, { createContext, useContext, useReducer, useEffect, useCallback, ReactNode, useRef } from 'react';

import { cleanTelegramHashPayload } from '../services/telegramService';

export type AppView =
  | 'landing'
  | 'packs'
  | 'selection'
  | 'quiz'
  | 'drill'
  | 'summary'
  | 'victory'
  | 'mistakes'
  | 'share'
  | 'about'
  | 'exam'
  | 'exam-run'
  | 'exam-results';

export const VALID_APP_VIEWS: ReadonlySet<AppView> = new Set<AppView>([
  'landing',
  'packs',
  'selection',
  'quiz',
  'drill',
  'summary',
  'victory',
  'mistakes',
  'share',
  'about',
  'exam',
  'exam-run',
  'exam-results',
]);

export function sanitizeView(view: unknown): AppView {
  if (typeof view === 'string' && VALID_APP_VIEWS.has(view as AppView)) {
    return view as AppView;
  }
  return 'landing';
}

export function parseHashView(rawHash: string): AppView {
  if (!rawHash || rawHash.includes('tgWebAppData')) {
    return 'landing';
  }
  const cleaned = rawHash.replace(/^#\/?/, '').split(/[?&]/)[0]?.trim() || '';
  if (!cleaned) {
    return 'landing';
  }
  return sanitizeView(cleaned);
}

export interface NavigationState {
  stack: NavigationEntry[];
}

export interface NavigationEntry {
  view: AppView;
  params?: any;
  title?: string;
}

type NavigationAction =
  | { type: 'PUSH'; entry: NavigationEntry }
  | { type: 'POP' }
  | { type: 'REPLACE'; entry: NavigationEntry }
  | { type: 'RESET'; entry: NavigationEntry };

interface NavigationContextType {
  state: NavigationState;
  push: (view: AppView, params?: any, title?: string) => Promise<boolean>;
  pop: () => Promise<boolean>;
  replace: (view: AppView, params?: any, title?: string) => Promise<boolean>;
  reset: (view: AppView, params?: any, title?: string) => Promise<boolean>;
  registerGuard: (id: string, guard: () => Promise<boolean> | boolean) => void;
  unregisterGuard: (id: string) => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

function normalizeEntry(entry: NavigationEntry): NavigationEntry {
  return {
    ...entry,
    view: sanitizeView(entry?.view),
  };
}

function navigationReducer(state: NavigationState, action: NavigationAction): NavigationState {
  switch (action.type) {
    case 'PUSH': {
      const safeEntry = normalizeEntry(action.entry);
      return { ...state, stack: [...state.stack, safeEntry] };
    }
    case 'POP': {
      if (state.stack.length <= 1) {
        return state;
      }
      return { ...state, stack: state.stack.slice(0, -1) };
    }
    case 'REPLACE': {
      const safeEntry = normalizeEntry(action.entry);
      const replaceStack = [...state.stack];
      replaceStack[replaceStack.length - 1] = safeEntry;
      return { ...state, stack: replaceStack };
    }
    case 'RESET': {
      const safeEntry = normalizeEntry(action.entry);
      return { stack: [safeEntry] };
    }
    default:
      return state;
  }
}

function getInitialNavigationState(): NavigationState {
  if (typeof window === 'undefined') return { stack: [{ view: 'landing' }] };
  if (window.location.hash.includes('tgWebAppData')) return { stack: [{ view: 'landing' }] };
  const fromHash = parseHashView(window.location.hash);
  const fromPath: AppView =
    window.location.pathname.startsWith('/share/')
      ? 'share'
      : window.location.pathname === '/mistakes'
        ? 'mistakes'
        : window.location.pathname === '/about'
          ? 'about'
          : window.location.pathname === '/exam'
            ? 'exam'
            : 'landing';
  const initialView = fromHash !== 'landing' ? fromHash : fromPath;
  return {
    stack: initialView !== 'landing' ? [{ view: 'landing' }, { view: initialView }] : [{ view: 'landing' }],
  };
}

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(navigationReducer, undefined, getInitialNavigationState);

  const guards = useRef<Record<string, () => Promise<boolean> | boolean>>({});

  const isProgrammaticPopRef = useRef(false);

  const registerGuard = useCallback((id: string, guard: () => Promise<boolean> | boolean) => {
    guards.current[id] = guard;
  }, []);

  const unregisterGuard = useCallback((id: string) => {
    delete guards.current[id];
  }, []);

  const checkGuards = (): Promise<boolean> | boolean => {
    const guardsList = Object.values(guards.current) as (() => Promise<boolean> | boolean)[];
    if (guardsList.length === 0) {
      return true;
    }

    const runRemaining = async (startIndex: number): Promise<boolean> => {
      for (let i = startIndex; i < guardsList.length; i++) {
        const guard = guardsList[i];
        if (typeof guard === 'function') {
          const canProceed = await guard();
          if (canProceed === false) {
            return false;
          }
        }
      }
      return true;
    };

    for (let i = 0; i < guardsList.length; i++) {
      const guard = guardsList[i];
      if (typeof guard !== 'function') continue;
      const res = guard();
      if (res && typeof (res as Promise<boolean>).then === 'function') {
        return (res as Promise<boolean>).then((canProceed) =>
          canProceed === false ? false : runRemaining(i + 1)
        );
      }
      if (res === false) {
        return false;
      }
    }
    return true;
  };

  const runWithGuards = (onAllowed: () => void): Promise<boolean> => {
    const result = checkGuards();
    if (typeof result === 'boolean') {
      if (!result) return Promise.resolve(false);
      onAllowed();
      return Promise.resolve(true);
    }
    return result.then((canProceed) => {
      if (!canProceed) return false;
      onAllowed();
      return true;
    });
  };

  const push = useCallback((view: AppView, params?: any, title?: string) => {
    const safeView = sanitizeView(view);
    return runWithGuards(() => {
      dispatch({ type: 'PUSH', entry: { view: safeView, params, title } });
      window.history.pushState({ view: safeView, params, title }, '', `#/${safeView}`);
    });
  }, []);

  const pop = useCallback(() => {
    return runWithGuards(() => {
      if (state.stack.length > 1) {
        isProgrammaticPopRef.current = true;
        dispatch({ type: 'POP' });
        const targetView = sanitizeView(state.stack[state.stack.length - 2]?.view);
        window.history.replaceState({ view: targetView }, '', `#/${targetView}`);
        setTimeout(() => {
          isProgrammaticPopRef.current = false;
        }, 150);
      } else {
        // Fallback for single-entry stacks (e.g. directly loading #/packs or refreshing)
        const current = state.stack[0]?.view;
        if (current && current !== 'landing') {
          isProgrammaticPopRef.current = true;
          dispatch({ type: 'RESET', entry: { view: 'landing' } });
          window.history.replaceState({ view: 'landing' }, '', '#/landing');
          setTimeout(() => {
            isProgrammaticPopRef.current = false;
          }, 150);
        }
      }
    });
  }, [state.stack]);

  const replace = useCallback((view: AppView, params?: any, title?: string) => {
    const safeView = sanitizeView(view);
    return runWithGuards(() => {
      dispatch({ type: 'REPLACE', entry: { view: safeView, params, title } });
      window.history.replaceState({ view: safeView, params, title }, '', `#/${safeView}`);
    });
  }, []);

  const reset = useCallback((view: AppView, params?: any, title?: string) => {
    const safeView = sanitizeView(view);
    return runWithGuards(() => {
      dispatch({ type: 'RESET', entry: { view: safeView, params, title } });
      window.history.replaceState({ view: safeView, params, title }, '', `#/${safeView}`);
    });
  }, []);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if (isProgrammaticPopRef.current) {
        isProgrammaticPopRef.current = false;
        return;
      }

      if (window.location.hash.includes('tgWebAppData')) {
        cleanTelegramHashPayload();
      }

      const targetView = parseHashView(window.location.hash);

      // Avoid unnecessary state updates if we're already on the right view at the top of the stack
      const currentView = state.stack[state.stack.length - 1]?.view;
      if (currentView === targetView) return;

      // Check if target is the previous one in stack (meaning browser back was clicked)
      if (state.stack.length > 1 && state.stack[state.stack.length - 2]?.view === targetView) {
        dispatch({ type: 'POP' });
      } else {
        dispatch({ type: 'RESET', entry: { view: targetView, params: event.state?.params } });
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [state.stack]);

  // Clean Telegram payloads or unknown hashes safely on mount
  useEffect(() => {
    if (window.location.hash.includes('tgWebAppData')) {
      cleanTelegramHashPayload();
      return;
    }

    const rawHash = window.location.hash;
    const parsedFromHash = parseHashView(rawHash);
    if (
      parsedFromHash === 'landing' &&
      rawHash &&
      rawHash !== '#/' &&
      rawHash !== '#/landing'
    ) {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + (window.location.search || '') + '#/'
      );
    }
  }, []);

  return (
    <NavigationContext.Provider value={{ state, push, pop, replace, reset, registerGuard, unregisterGuard }}>
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigation() {
  const context = useContext(NavigationContext);
  if (!context) throw new Error('useNavigation must be used within NavigationProvider');
  return context;
}
