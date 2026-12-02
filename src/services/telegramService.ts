/**
 * Telegram Mini App (TMA) Service
 * Provides safe integration with Telegram WebApp JavaScript SDK
 */

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface TelegramThemeParams {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
}

export type TelegramPerformanceClass = 'LOW' | 'AVERAGE' | 'HIGH';

export type HapticFeedbackType =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'rigid'
  | 'soft'
  | 'success'
  | 'error'
  | 'warning'
  | 'selection';

export interface TelegramSafeAreaInset {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: {
    user?: TelegramUser;
    start_param?: string;
    chat_instance?: string;
    chat_type?: string;
  };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: TelegramThemeParams;
  isExpanded: boolean;
  viewportHeight: number;
  viewportStableHeight: number;
  headerColor: string;
  backgroundColor: string;
  isClosingConfirmationEnabled?: boolean;
  safeAreaInset?: TelegramSafeAreaInset;
  contentSafeAreaInset?: TelegramSafeAreaInset;
  isVersionAtLeast?: (version: string) => boolean;
  setHeaderColor?: (color: 'bg_color' | 'secondary_bg_color' | `#${string}`) => void;
  setBackgroundColor?: (color: 'bg_color' | 'secondary_bg_color' | `#${string}`) => void;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  onEvent?: (eventType: string, eventHandler: (...args: unknown[]) => void) => void;
  offEvent?: (eventType: string, eventHandler: (...args: unknown[]) => void) => void;
  BackButton: {
    isVisible: boolean;
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  MainButton: {
    text: string;
    color: string;
    textColor: string;
    isVisible: boolean;
    isActive: boolean;
    isProgressVisible: boolean;
    setText: (text: string) => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
    show: () => void;
    hide: () => void;
    enable: () => void;
    disable: () => void;
    showProgress?: (leaveActive?: boolean) => void;
    hideProgress?: () => void;
    setParams?: (params: {
      text?: string;
      color?: string;
      text_color?: string;
      is_active?: boolean;
      is_visible?: boolean;
    }) => void;
  };
  HapticFeedback: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
  openLink: (url: string, options?: { try_instant_view?: boolean }) => void;
  openTelegramLink: (url: string) => void;
  shareToStory?: (media_url: string, params?: Record<string, unknown>) => void;
  ready: () => void;
  expand: () => void;
  close: () => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

/**
 * Access the WebApp object safely
 */
export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window !== 'undefined' && window.Telegram?.WebApp) {
    return window.Telegram.WebApp;
  }
  return null;
}

/**
 * Check explicitly if window.Telegram?.WebApp?.initData is present (Telegram Mini App WebView session)
 */
export function hasTelegramInitData(): boolean {
  return typeof window !== 'undefined' && Boolean(window.Telegram?.WebApp?.initData);
}

/**
 * Check if the application is genuinely running inside a Telegram Mini App host
 * (telegram-web-app.js attaches an empty shell in normal browsers with platform === 'unknown' and empty initData)
 */
export function isRunningInTelegram(): boolean {
  const tg = getTelegramWebApp();
  if (!tg) return false;
  return Boolean(
    tg.initData ||
      tg.initDataUnsafe?.user ||
      (tg.platform && tg.platform !== 'unknown')
  );
}

/**
 * Parse Android Telegram client performance class from navigator.userAgent
 * (Telegram for Android appends LOW, AVERAGE, or HIGH performance tokens)
 */
export function detectTelegramPerformanceClass(
  userAgent?: string
): TelegramPerformanceClass | null {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (!ua) return null;
  const match = ua.match(
    /(?:Performance[/:=\s]*|[;(,\s])(LOW|AVERAGE|HIGH)(?=[;),\s]|$)/
  );
  if (!match) return null;
  return match[1] as TelegramPerformanceClass;
}

/**
 * Retrieve user info from Telegram initData
 */
export function getTelegramUser(): TelegramUser | null {
  const tg = getTelegramWebApp();
  return tg?.initDataUnsafe?.user || null;
}

export const TG_WEBAPP_DATA_SESSION_KEY = 'tg_webapp_data';
export const TG_WEBAPP_START_PARAM_SESSION_KEY = 'tg_webapp_start_param';

/**
 * Clean Telegram's #tgWebAppData=... launch hash before React Router / NavigationContext mounts.
 * Extracts and stores tgWebAppData (and any start_param) in sessionStorage, then resets hash to #/.
 */
export function cleanTelegramHashPayload(): { cleaned: boolean; rawData: string | null } {
  if (typeof window === 'undefined') {
    return { cleaned: false, rawData: null };
  }

  const hash = window.location.hash || '';
  if (!hash.includes('tgWebAppData')) {
    return { cleaned: false, rawData: null };
  }

  let rawData: string | null = null;
  try {
    const stripped = hash.replace(/^#\/?/, '');
    const params = new URLSearchParams(stripped);
    rawData = params.get('tgWebAppData') || stripped;
    const startParam = params.get('tgWebAppStartParam') || params.get('startapp');

    if (typeof sessionStorage !== 'undefined') {
      if (rawData) {
        sessionStorage.setItem(TG_WEBAPP_DATA_SESSION_KEY, rawData);
      }
      if (startParam) {
        sessionStorage.setItem(TG_WEBAPP_START_PARAM_SESSION_KEY, startParam);
      }
    }
  } catch (e) {
    console.warn('[Telegram TMA] Failed to extract tgWebAppData before cleaning hash:', e);
  }

  try {
    window.history.replaceState(
      null,
      '',
      window.location.pathname + (window.location.search || '') + '#/'
    );
  } catch (e) {
    console.warn('[Telegram TMA] Failed to clean Telegram URL hash:', e);
  }

  return { cleaned: true, rawData };
}

/**
 * Get start_param passed to the Mini App (e.g., ?startapp=pack_123 or t.me/bot?startapp=pack_123)
 */
export function getTelegramStartParam(): string | null {
  const tg = getTelegramWebApp();
  if (tg?.initDataUnsafe?.start_param) {
    return tg.initDataUnsafe.start_param;
  }
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromSearch = params.get('startapp') || params.get('tgWebAppStartParam');
    if (fromSearch) return fromSearch;
    try {
      const fromSession = sessionStorage.getItem(TG_WEBAPP_START_PARAM_SESSION_KEY);
      if (fromSession) return fromSession;
    } catch {}
  }
  return null;
}

/**
 * Initialize Telegram WebApp settings (expand viewport, notify ready)
 */
export function initTelegramApp() {
  const tg = getTelegramWebApp();
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      if (isRunningInTelegram() && tg.colorScheme === 'dark') {
        document.documentElement.classList.add('dark');
      }
    } catch (e) {
      console.warn('[Telegram TMA] Failed to initialize WebApp settings:', e);
    }
  }
}

function isHapticsPreferenceEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const raw = localStorage.getItem('masteryquiz_guest_data');
    if (!raw) return true;
    const parsed = JSON.parse(raw);
    if (parsed?.settings && typeof parsed.settings.hapticsEnabled === 'boolean') {
      return parsed.settings.hapticsEnabled;
    }
  } catch {}
  return true;
}

/**
 * Unified Telegram Haptic Feedback trigger with graceful browser fallback
 */
export function triggerHaptic(type: HapticFeedbackType = 'light'): void {
  try {
    if (!isHapticsPreferenceEnabled()) return;
    if (!isRunningInTelegram()) return;
    const haptics = getTelegramWebApp()?.HapticFeedback;
    if (!haptics) return;

    if (type === 'success' || type === 'error' || type === 'warning') {
      haptics.notificationOccurred(type);
    } else if (type === 'selection') {
      haptics.selectionChanged();
    } else {
      haptics.impactOccurred(type);
    }
  } catch {}
}

/**
 * Tactile Haptic Feedback Bridge (backward-compatible object API)
 */
export const telegramHaptics = {
  tap: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft' = 'light') => {
    triggerHaptic(style);
  },
  success: () => {
    triggerHaptic('success');
  },
  error: () => {
    triggerHaptic('error');
  },
  warning: () => {
    triggerHaptic('warning');
  },
  selection: () => {
    triggerHaptic('selection');
  },
};

/**
 * Share a study pack directly to Telegram group chats or friends
 */
export function sharePackToTelegram(
  pack: { id: string; name: string; questionCount: number },
  customText?: string
) {
  const baseUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://mastery-quiz-three.vercel.app';
  const shareUrl = `${baseUrl}/exam?startapp=pack_${pack.id}#/packs`;
  const shareText =
    customText ||
    `🎓 "${pack.name}" test töplamini birga örganamiz!\n📊 ${pack.questionCount} ta savol (Leitner tizimi böyiça 100% özlaştiriş)\n\n👇 Boşlaş uçun bosing:`;

  const telegramShareLink = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;

  const tg = getTelegramWebApp();
  if (isRunningInTelegram() && tg && typeof tg.openTelegramLink === 'function') {
    tg.openTelegramLink(telegramShareLink);
  } else {
    window.open(telegramShareLink, '_blank', 'noopener,noreferrer');
  }
}
