import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useCallback,
  useRef,
} from 'react';
import {
  TelegramWebApp,
  TelegramUser,
  TelegramThemeParams,
  TelegramPerformanceClass,
  TelegramSafeAreaInset,
  HapticFeedbackType,
  getTelegramWebApp,
  hasTelegramInitData,
  isRunningInTelegram,
  detectTelegramPerformanceClass,
  triggerHaptic as triggerSdkHaptic,
} from '../services/telegramService';

export interface TelegramMainButtonConfig {
  text: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  visible?: boolean;
  color?: string;
  textColor?: string;
}

interface MainButtonStackEntry {
  id: string;
  config: TelegramMainButtonConfig;
}

const ZERO_INSETS: TelegramSafeAreaInset = { top: 0, bottom: 0, left: 0, right: 0 };

function normalizeInset(inset?: Partial<TelegramSafeAreaInset> | null): TelegramSafeAreaInset {
  return {
    top: typeof inset?.top === 'number' && Number.isFinite(inset.top) ? Math.max(0, inset.top) : 0,
    bottom: typeof inset?.bottom === 'number' && Number.isFinite(inset.bottom) ? Math.max(0, inset.bottom) : 0,
    left: typeof inset?.left === 'number' && Number.isFinite(inset.left) ? Math.max(0, inset.left) : 0,
    right: typeof inset?.right === 'number' && Number.isFinite(inset.right) ? Math.max(0, inset.right) : 0,
  };
}

interface TelegramContextValue {
  tg: TelegramWebApp | null;
  isTelegram: boolean;
  hasInitData: boolean;
  isReady: boolean;
  initData: string;
  user: TelegramUser | null;
  colorScheme: 'light' | 'dark' | null;
  themeParams: TelegramThemeParams;
  performanceClass: TelegramPerformanceClass | null;
  isLowPerformance: boolean;
  viewportStableHeight: number;
  safeAreaInset: TelegramSafeAreaInset;
  contentSafeAreaInset: TelegramSafeAreaInset;
  isMainButtonVisible: boolean;
  triggerHaptic: (type?: HapticFeedbackType) => void;
  setMainButton: (id: string, config: TelegramMainButtonConfig | null) => void;
}

const TelegramContext = createContext<TelegramContextValue | undefined>(undefined);

export const TelegramProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tg, setTg] = useState<TelegramWebApp | null>(() => getTelegramWebApp());
  const [isTelegram, setIsTelegram] = useState<boolean>(() => isRunningInTelegram());
  const [hasInitData, setHasInitData] = useState<boolean>(() => hasTelegramInitData());
  const [isReady, setIsReady] = useState<boolean>(false);
  const [colorScheme, setColorScheme] = useState<'light' | 'dark' | null>(() => {
    const app = getTelegramWebApp();
    if (!isRunningInTelegram()) return null;
    return app?.colorScheme ?? null;
  });
  const [themeParams, setThemeParams] = useState<TelegramThemeParams>(() => {
    const app = getTelegramWebApp();
    return app?.themeParams ?? {};
  });
  const [viewportStableHeight, setViewportStableHeight] = useState<number>(() => {
    const app = getTelegramWebApp();
    if (!isRunningInTelegram()) return 0;
    if (typeof app?.viewportStableHeight === 'number' && app.viewportStableHeight > 0) {
      return app.viewportStableHeight;
    }
    if (typeof app?.viewportHeight === 'number' && app.viewportHeight > 0) {
      return app.viewportHeight;
    }
    return typeof window !== 'undefined' ? window.innerHeight : 0;
  });
  const [safeAreaInset, setSafeAreaInset] = useState<TelegramSafeAreaInset>(() => {
    const app = getTelegramWebApp();
    if (!isRunningInTelegram()) return ZERO_INSETS;
    return normalizeInset(app?.safeAreaInset);
  });
  const [contentSafeAreaInset, setContentSafeAreaInset] = useState<TelegramSafeAreaInset>(() => {
    const app = getTelegramWebApp();
    if (!isRunningInTelegram()) return ZERO_INSETS;
    return normalizeInset(app?.contentSafeAreaInset);
  });
  const [performanceClass] = useState<TelegramPerformanceClass | null>(() =>
    detectTelegramPerformanceClass()
  );
  const [isMainButtonVisible, setIsMainButtonVisible] = useState<boolean>(false);

  const isLowPerformance = performanceClass === 'LOW';

  const mainButtonStackRef = useRef<MainButtonStackEntry[]>([]);
  const activeClickHandlerRef = useRef<(() => void) | null>(null);
  const [stackRevision, setStackRevision] = useState(0);

  // Initialize Telegram WebApp SDK before first paint (ready, expand, themeChanged, viewportChanged, safeArea events)
  useLayoutEffect(() => {
    const app = getTelegramWebApp();
    setTg(app);
    const inTelegram = isRunningInTelegram();
    setIsTelegram(inTelegram);
    setHasInitData(hasTelegramInitData());

    if (app) {
      try {
        app.ready();
        app.expand();
      } catch (err) {
        console.warn('[TelegramContext] Failed to call ready/expand:', err);
      }
      if (inTelegram) {
        setColorScheme(app.colorScheme ?? null);
        setThemeParams(app.themeParams ?? {});
        const nextHeight =
          typeof app.viewportStableHeight === 'number' && app.viewportStableHeight > 0
            ? app.viewportStableHeight
            : typeof app.viewportHeight === 'number' && app.viewportHeight > 0
              ? app.viewportHeight
              : typeof window !== 'undefined'
                ? window.innerHeight
                : 0;
        if (nextHeight > 0) {
          setViewportStableHeight(nextHeight);
        }
        setSafeAreaInset(normalizeInset(app.safeAreaInset));
        setContentSafeAreaInset(normalizeInset(app.contentSafeAreaInset));
      }
    }

    setIsReady(true);

    const handleViewportChanged = () => {
      const latest = getTelegramWebApp();
      if (!latest || !isRunningInTelegram()) return;
      const nextHeight =
        typeof latest.viewportStableHeight === 'number' && latest.viewportStableHeight > 0
          ? latest.viewportStableHeight
          : typeof latest.viewportHeight === 'number' && latest.viewportHeight > 0
            ? latest.viewportHeight
            : typeof window !== 'undefined'
              ? window.innerHeight
              : 0;
      if (nextHeight > 0) {
        setViewportStableHeight(nextHeight);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleViewportChanged);
    }

    if (!app || typeof app.onEvent !== 'function') {
      return () => {
        if (typeof window !== 'undefined') {
          window.removeEventListener('resize', handleViewportChanged);
        }
      };
    }

    const handleThemeChanged = () => {
      const latest = getTelegramWebApp();
      if (!latest) return;
      if (isRunningInTelegram()) {
        setColorScheme(latest.colorScheme ?? null);
      }
      setThemeParams({ ...(latest.themeParams ?? {}) });
    };

    const handleSafeAreaChanged = () => {
      const latest = getTelegramWebApp();
      if (!latest || !isRunningInTelegram()) return;
      setSafeAreaInset(normalizeInset(latest.safeAreaInset));
      setContentSafeAreaInset(normalizeInset(latest.contentSafeAreaInset));
    };

    app.onEvent('themeChanged', handleThemeChanged);
    app.onEvent('viewportChanged', handleViewportChanged);
    app.onEvent('safeAreaChanged', handleSafeAreaChanged);
    app.onEvent('contentSafeAreaChanged', handleSafeAreaChanged);

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleViewportChanged);
      }
      try {
        app.offEvent?.('themeChanged', handleThemeChanged);
        app.offEvent?.('viewportChanged', handleViewportChanged);
        app.offEvent?.('safeAreaChanged', handleSafeAreaChanged);
        app.offEvent?.('contentSafeAreaChanged', handleSafeAreaChanged);
      } catch {}
    };
  }, []);

  // Expose Telegram safe area insets & viewportStableHeight as root CSS variables synchronously
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const rootStyle = document.documentElement.style;

    if (!isTelegram) {
      rootStyle.removeProperty('--tg-safe-top');
      rootStyle.removeProperty('--tg-safe-bottom');
      rootStyle.removeProperty('--tg-safe-left');
      rootStyle.removeProperty('--tg-safe-right');
      rootStyle.removeProperty('--tg-viewport-stable-height');
      return;
    }

    const totalTop = safeAreaInset.top + contentSafeAreaInset.top;
    const totalBottom = safeAreaInset.bottom + contentSafeAreaInset.bottom;
    const totalLeft = safeAreaInset.left + contentSafeAreaInset.left;
    const totalRight = safeAreaInset.right + contentSafeAreaInset.right;

    rootStyle.setProperty('--tg-safe-top', `${totalTop}px`);
    rootStyle.setProperty('--tg-safe-bottom', `${totalBottom}px`);
    rootStyle.setProperty('--tg-safe-left', `${totalLeft}px`);
    rootStyle.setProperty('--tg-safe-right', `${totalRight}px`);

    if (viewportStableHeight > 0) {
      rootStyle.setProperty('--tg-viewport-stable-height', `${viewportStableHeight}px`);
    } else {
      rootStyle.removeProperty('--tg-viewport-stable-height');
    }

    return () => {
      rootStyle.removeProperty('--tg-safe-top');
      rootStyle.removeProperty('--tg-safe-bottom');
      rootStyle.removeProperty('--tg-safe-left');
      rootStyle.removeProperty('--tg-safe-right');
      rootStyle.removeProperty('--tg-viewport-stable-height');
    };
  }, [isTelegram, safeAreaInset, contentSafeAreaInset, viewportStableHeight]);

  // Apply low-end Android device CSS optimization class on <html> so portals inherit overrides
  useEffect(() => {
    if (typeof document === 'undefined' || !document.documentElement) return;
    if (isLowPerformance) {
      document.documentElement.classList.add('disable-heavy-effects');
    } else {
      document.documentElement.classList.remove('disable-heavy-effects');
    }
    return () => {
      document.documentElement.classList.remove('disable-heavy-effects');
    };
  }, [isLowPerformance]);

  const setMainButton = useCallback((id: string, config: TelegramMainButtonConfig | null) => {
    const stack = mainButtonStackRef.current;
    const idx = stack.findIndex((item) => item.id === id);

    if (!config || config.visible === false) {
      if (idx !== -1) {
        stack.splice(idx, 1);
        setStackRevision((r) => r + 1);
      }
      return;
    }

    if (idx !== -1) {
      stack[idx] = { id, config };
    } else {
      stack.push({ id, config });
    }
    setStackRevision((r) => r + 1);
  }, []);

  // Sync top-of-stack declarative MainButton configuration to tg.MainButton
  useEffect(() => {
    if (!isTelegram || !tg?.MainButton) {
      setIsMainButtonVisible(false);
      return;
    }
    const mainBtn = tg.MainButton;

    if (activeClickHandlerRef.current) {
      try {
        mainBtn.offClick(activeClickHandlerRef.current);
      } catch {}
      activeClickHandlerRef.current = null;
    }

    const activeEntry =
      mainButtonStackRef.current[mainButtonStackRef.current.length - 1];

    if (!activeEntry || activeEntry.config.visible === false) {
      setIsMainButtonVisible(false);
      try {
        mainBtn.hideProgress?.();
        mainBtn.hide();
      } catch {}
      return;
    }

    const { text, onClick, disabled, loading } = activeEntry.config;

    try {
      mainBtn.setText(text);
      if (disabled || loading) {
        mainBtn.disable();
      } else {
        mainBtn.enable();
      }

      if (loading) {
        mainBtn.showProgress?.(false);
      } else {
        mainBtn.hideProgress?.();
      }

      const wrappedClick = () => {
        triggerSdkHaptic('medium');
        onClick();
      };
      activeClickHandlerRef.current = wrappedClick;
      mainBtn.onClick(wrappedClick);
      mainBtn.show();
      setIsMainButtonVisible(true);
    } catch (err) {
      setIsMainButtonVisible(false);
      console.warn('[TelegramContext] MainButton sync error:', err);
    }

    return () => {
      if (activeClickHandlerRef.current) {
        try {
          mainBtn.offClick(activeClickHandlerRef.current);
        } catch {}
        activeClickHandlerRef.current = null;
      }
    };
  }, [isTelegram, tg, stackRevision]);

  const triggerHaptic = useCallback((type: HapticFeedbackType = 'light') => {
    triggerSdkHaptic(type);
  }, []);

  const initData = isTelegram ? tg?.initData ?? '' : '';
  const user = isTelegram ? tg?.initDataUnsafe?.user ?? null : null;

  return (
    <TelegramContext.Provider
      value={{
        tg,
        isTelegram,
        hasInitData,
        isReady,
        initData,
        user,
        colorScheme,
        themeParams,
        performanceClass,
        isLowPerformance,
        viewportStableHeight,
        safeAreaInset,
        contentSafeAreaInset,
        isMainButtonVisible,
        triggerHaptic,
        setMainButton,
      }}
    >
      {children}
    </TelegramContext.Provider>
  );
};

export function useTelegram(): TelegramContextValue {
  const ctx = useContext(TelegramContext);
  if (!ctx) {
    throw new Error('useTelegram must be used within a TelegramProvider');
  }
  return ctx;
}

export function useTelegramOptional(): TelegramContextValue | null {
  return useContext(TelegramContext) ?? null;
}

/**
 * Declarative hook to control Telegram's native MainButton from any view or modal.
 * Gracefully does nothing when running outside Telegram.
 */
export function useTelegramMainButton(
  id: string,
  config: TelegramMainButtonConfig | null
): boolean {
  const ctx = useTelegramOptional();
  const isNativeActive = Boolean(ctx?.isTelegram && ctx?.tg?.MainButton);

  const onClickRef = useRef(config?.onClick);
  onClickRef.current = config?.onClick;

  const visible = config ? config.visible !== false : false;
  const text = config?.text ?? '';
  const disabled = Boolean(config?.disabled);
  const loading = Boolean(config?.loading);
  const color = config?.color;
  const textColor = config?.textColor;

  useEffect(() => {
    if (!ctx || !isNativeActive || !visible) {
      ctx?.setMainButton(id, null);
      return;
    }

    ctx.setMainButton(id, {
      text,
      disabled,
      loading,
      visible: true,
      color,
      textColor,
      onClick: () => onClickRef.current?.(),
    });
  }, [ctx, isNativeActive, id, visible, text, disabled, loading, color, textColor]);

  useEffect(() => {
    return () => {
      ctx?.setMainButton(id, null);
    };
  }, [ctx, id]);

  return isNativeActive && visible;
}
