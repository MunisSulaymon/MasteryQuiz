import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';
import {
  TelegramWebApp,
  TelegramUser,
  TelegramThemeParams,
  TelegramPerformanceClass,
  HapticFeedbackType,
  getTelegramWebApp,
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

interface TelegramContextValue {
  tg: TelegramWebApp | null;
  isTelegram: boolean;
  isReady: boolean;
  initData: string;
  user: TelegramUser | null;
  colorScheme: 'light' | 'dark' | null;
  themeParams: TelegramThemeParams;
  performanceClass: TelegramPerformanceClass | null;
  isLowPerformance: boolean;
  triggerHaptic: (type?: HapticFeedbackType) => void;
  setMainButton: (id: string, config: TelegramMainButtonConfig | null) => void;
}

const TelegramContext = createContext<TelegramContextValue | undefined>(undefined);

export const TelegramProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tg, setTg] = useState<TelegramWebApp | null>(() => getTelegramWebApp());
  const [isTelegram, setIsTelegram] = useState<boolean>(() => isRunningInTelegram());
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
  const [performanceClass] = useState<TelegramPerformanceClass | null>(() =>
    detectTelegramPerformanceClass()
  );

  const isLowPerformance = performanceClass === 'LOW';

  const mainButtonStackRef = useRef<MainButtonStackEntry[]>([]);
  const activeClickHandlerRef = useRef<(() => void) | null>(null);
  const [stackRevision, setStackRevision] = useState(0);

  // Initialize Telegram WebApp SDK (ready, expand, themeChanged listener)
  useEffect(() => {
    const app = getTelegramWebApp();
    setTg(app);
    const inTelegram = isRunningInTelegram();
    setIsTelegram(inTelegram);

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
      }
    }

    setIsReady(true);

    if (!app || typeof app.onEvent !== 'function') return;

    const handleThemeChanged = () => {
      const latest = getTelegramWebApp();
      if (!latest) return;
      if (isRunningInTelegram()) {
        setColorScheme(latest.colorScheme ?? null);
      }
      setThemeParams({ ...(latest.themeParams ?? {}) });
    };

    app.onEvent('themeChanged', handleThemeChanged);
    return () => {
      try {
        app.offEvent?.('themeChanged', handleThemeChanged);
      } catch {}
    };
  }, []);

  // Apply low-end Android device CSS optimization class
  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;
    if (isLowPerformance) {
      document.body.classList.add('disable-heavy-effects');
    } else {
      document.body.classList.remove('disable-heavy-effects');
    }
    return () => {
      document.body.classList.remove('disable-heavy-effects');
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
    if (!isTelegram || !tg?.MainButton) return;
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
    } catch (err) {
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
        isReady,
        initData,
        user,
        colorScheme,
        themeParams,
        performanceClass,
        isLowPerformance,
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
