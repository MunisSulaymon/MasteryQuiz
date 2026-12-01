import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AppLanguage, translations, TranslationKey } from '../translations';
import { dataService } from '../services/dataService';

const LANGUAGE_STORAGE_KEY = 'masteryquiz_language';

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function getInitialLanguage(): AppLanguage {
  if (typeof window !== 'undefined') {
    try {
      const savedDirect = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (savedDirect === 'uz' || savedDirect === 'en') {
        return savedDirect;
      }
    } catch {
      // Ignore storage access failures
    }
  }
  const fromSettings = dataService.getSettings().language;
  if (fromSettings === 'en' || fromSettings === 'uz') {
    return fromSettings;
  }
  return 'uz';
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    const val = params[key];
    return val !== undefined ? String(val) : match;
  });
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => getInitialLanguage());

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
      } catch {
        // Ignore storage write failures
      }
    }
  }, [language]);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    dataService.updateSettings({ language: lang });
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'uz' ? 'en' : 'uz');
  }, [language, setLanguage]);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>): string => {
      const dict = translations[language] ?? translations.uz;
      const template = dict[key] ?? translations.uz[key] ?? String(key);
      return interpolate(template, params);
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
