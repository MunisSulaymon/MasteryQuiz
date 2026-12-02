import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { dataService, ThemeColorSeed } from '../services/dataService';
import { getTelegramWebApp, isRunningInTelegram } from '../services/telegramService';
import { useTelegramOptional } from './TelegramContext';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  colorSeed: ThemeColorSeed;
  setThemeMode: (mode: ThemeMode) => void;
  setColorSeed: (seed: ThemeColorSeed) => void;
  cycleThemeMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined') return false;
  if (isRunningInTelegram()) {
    const tg = getTelegramWebApp();
    if (tg?.colorScheme === 'dark') return true;
    if (tg?.colorScheme === 'light') return false;
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const tgCtx = useTelegramOptional();

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    if (isRunningInTelegram()) {
      const tgScheme = getTelegramWebApp()?.colorScheme;
      if (tgScheme === 'dark' || tgScheme === 'light') {
        return tgScheme;
      }
    }
    const saved = dataService.getSettings().theme;
    return saved || 'system';
  });
  const [colorSeed, setColorSeedState] = useState<ThemeColorSeed>(() => {
    const saved = dataService.getSettings().colorSeed;
    return saved || 'indigo';
  });
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemPrefersDark());

  const prevTgSchemeRef = useRef<'light' | 'dark' | null>(tgCtx?.colorScheme ?? null);

  // Sync with TelegramContext reactive colorScheme changes
  useEffect(() => {
    if (!tgCtx?.isTelegram || !tgCtx.colorScheme) return;
    setSystemDark(tgCtx.colorScheme === 'dark');
    if (prevTgSchemeRef.current !== tgCtx.colorScheme) {
      prevTgSchemeRef.current = tgCtx.colorScheme;
      setThemeModeState(tgCtx.colorScheme);
      dataService.updateSettings({ theme: tgCtx.colorScheme });
    }
  }, [tgCtx?.isTelegram, tgCtx?.colorScheme]);

  // Direct Telegram WebApp themeChanged listener (works even if ThemeProvider is mounted standalone)
  useEffect(() => {
    const tg = getTelegramWebApp();
    if (!tg || typeof tg.onEvent !== 'function') return;

    const handleTelegramThemeChanged = () => {
      const latest = getTelegramWebApp();
      if (!latest) return;
      const scheme = latest.colorScheme;
      if (scheme === 'dark' || scheme === 'light') {
        setSystemDark(scheme === 'dark');
        setThemeModeState(scheme);
        dataService.updateSettings({ theme: scheme });
      }
    };

    tg.onEvent('themeChanged', handleTelegramThemeChanged);
    return () => {
      try {
        tg.offEvent?.('themeChanged', handleTelegramThemeChanged);
      } catch {}
    };
  }, []);

  // Standard browser system dark-mode listener
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => setSystemDark(getSystemPrefersDark());
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const resolvedTheme: ResolvedTheme =
    themeMode === 'system' ? (systemDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-seed', colorSeed);

    if (tgCtx?.isTelegram && tgCtx.tg) {
      try {
        const bgHex = resolvedTheme === 'dark' ? '#101219' : '#F6F7FB';
        tgCtx.tg.setHeaderColor?.(bgHex);
        tgCtx.tg.setBackgroundColor?.(bgHex);
      } catch {}
    }
  }, [resolvedTheme, colorSeed, tgCtx?.isTelegram, tgCtx?.tg]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    dataService.updateSettings({ theme: mode });
  }, []);

  const setColorSeed = useCallback((seed: ThemeColorSeed) => {
    setColorSeedState(seed);
    dataService.updateSettings({ colorSeed: seed });
  }, []);

  const cycleThemeMode = useCallback(() => {
    const order: ThemeMode[] = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(themeMode) + 1) % order.length];
    setThemeMode(next);
  }, [themeMode, setThemeMode]);

  return (
    <ThemeContext.Provider
      value={{
        themeMode,
        resolvedTheme,
        colorSeed,
        setThemeMode,
        setColorSeed,
        cycleThemeMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
