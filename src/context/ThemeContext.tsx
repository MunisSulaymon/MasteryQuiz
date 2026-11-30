import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { dataService, ThemeColorSeed } from '../services/dataService';
import { getTelegramWebApp } from '../services/telegramService';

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
  const tg = getTelegramWebApp();
  if (tg?.colorScheme === 'dark') return true;
  if (tg?.colorScheme === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    const saved = dataService.getSettings().theme;
    return saved || 'system';
  });
  const [colorSeed, setColorSeedState] = useState<ThemeColorSeed>(() => {
    const saved = dataService.getSettings().colorSeed;
    return saved || 'indigo';
  });
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemPrefersDark());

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
  }, [resolvedTheme, colorSeed]);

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
