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
  showShareMenu?: (
    params: { text?: string; url?: string },
    callback?: (shared?: boolean) => void
  ) => void;
  shareMessage?: (
    msgId: string,
    callback?: (sent?: boolean) => void
  ) => void;
  showConfirm?: (message: string, callback?: (confirmed: boolean) => void) => void;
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
 * Retrieve raw Telegram WebApp initData, falling back to sessionStorage if cleaned from URL hash
 */
export function getTelegramInitData(): string {
  if (typeof window === 'undefined') return '';
  const live = window.Telegram?.WebApp?.initData?.trim();
  if (live) return live;
  if (typeof sessionStorage !== 'undefined') {
    try {
      const stored = sessionStorage.getItem(TG_WEBAPP_DATA_SESSION_KEY)?.trim();
      if (stored) return stored;
    } catch {}
  }
  return '';
}

/**
 * Check explicitly if Telegram WebApp initData is present (Telegram Mini App WebView session)
 */
export function hasTelegramInitData(): boolean {
  return Boolean(getTelegramInitData());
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

export const TELEGRAM_BOT_USERNAME = 'MasteryQuizBot';
export const STANDARD_WEB_SHARE_ORIGIN = 'https://mastery-quiz-three.vercel.app';

/**
 * Normalize and bound deckId so `deck_${id}` stays safely within Telegram's 64-512 char startapp payload limit.
 */
export function formatShortDeckId(deckId: string | number): string {
  const raw = String(deckId ?? '').trim();
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '');
  return cleaned.slice(0, 59);
}

/**
 * Construct a Telegram Mini App deep link in the format:
 * https://t.me/MasteryQuizBot?startapp=deck_{deckId}
 */
export function buildTelegramDeckDeepLink(
  deckId: string | number,
  botUsername: string = TELEGRAM_BOT_USERNAME
): string {
  const shortId = formatShortDeckId(deckId);
  if (!shortId) {
    return `https://t.me/${botUsername}`;
  }
  return `https://t.me/${botUsername}?startapp=deck_${shortId}`;
}

/**
 * Construct a Telegram Mini App ephemeral share deep link in the format:
 * https://t.me/MasteryQuizBot?startapp=share_{shareId}
 */
export function buildTelegramShareDeepLink(
  shareId: string,
  botUsername: string = TELEGRAM_BOT_USERNAME
): string {
  const shortId = formatShortDeckId(shareId);
  if (!shortId) {
    return `https://t.me/${botUsername}`;
  }
  return `https://t.me/${botUsername}?startapp=share_${shortId}`;
}

/**
 * Construct a standard web share link in the format:
 * https://mastery-quiz-three.vercel.app/share/{shareId}
 */
export function buildWebShareLink(shareId: string): string {
  const shortId = formatShortDeckId(shareId);
  if (!shortId) {
    return STANDARD_WEB_SHARE_ORIGIN;
  }
  return `${STANDARD_WEB_SHARE_ORIGIN}/share/${encodeURIComponent(shortId)}`;
}

export function buildTelegramShareUrl(url: string, text?: string): string {
  const params = new URLSearchParams();
  params.set('url', url);
  if (text) {
    params.set('text', text);
  }
  return `https://t.me/share/url?${params.toString()}`;
}

export type TelegramStartTarget =
  | { type: 'share'; id: string }
  | { type: 'deck'; id: string }
  | { type: 'draft'; id: string }
  | { type: 'view'; view: 'packs' | 'exam'; tab?: 'ai'; sync?: boolean }
  | { type: 'goal'; goal: number };

/**
 * Parse incoming Telegram start_param into ephemeral `share_`, local `deck_`/`pack_`,
 * DM `draft_<userId>`, onboarding `study` / `sync` / `ai_generator` / `exam` view routes, or `goal_<N>` targets.
 */
export function parseTelegramStartTarget(
  startParam: string | null | undefined
): TelegramStartTarget | null {
  if (!startParam || typeof startParam !== 'string') return null;
  const trimmed = startParam.trim();
  const lower = trimmed.toLowerCase();

  if (lower === 'sync') {
    return { type: 'view', view: 'packs', sync: true };
  }
  if (lower === 'study' || lower === 'packs' || lower === 'review') {
    return { type: 'view', view: 'packs' };
  }
  if (lower === 'ai_generator' || lower === 'ai') {
    return { type: 'view', view: 'exam', tab: 'ai' };
  }
  if (lower === 'exam') {
    return { type: 'view', view: 'exam' };
  }
  if (lower.startsWith('goal_')) {
    const parsedGoal = Number(lower.slice(5));
    if (Number.isFinite(parsedGoal) && parsedGoal > 0 && parsedGoal <= 500) {
      return { type: 'goal', goal: Math.round(parsedGoal) };
    }
  }
  if (trimmed.startsWith('draft_') && trimmed.length > 6) {
    return { type: 'draft', id: trimmed.slice(6) };
  }
  if (trimmed.startsWith('share_') && trimmed.length > 6) {
    return { type: 'share', id: trimmed.slice(6) };
  }
  if (trimmed.startsWith('deck_') && trimmed.length > 5) {
    return { type: 'deck', id: trimmed.slice(5) };
  }
  if (trimmed.startsWith('pack_') && trimmed.length > 5) {
    return { type: 'deck', id: trimmed.slice(5) };
  }
  return null;
}

/**
 * Parse incoming Telegram start_param (supports `deck_XYZ` and legacy `pack_XYZ`).
 */
export function parseTelegramDeckStartParam(
  startParam: string | null | undefined
): string | null {
  const parsed = parseTelegramStartTarget(startParam);
  return parsed?.type === 'deck' ? parsed.id : null;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (copied) return true;
    } catch {}
  }

  return false;
}

export interface ShareDeckResult {
  method:
    | 'showShareMenu'
    | 'telegramShareSheet'
    | 'webShare'
    | 'clipboard'
    | 'cancelled'
    | 'failed';
  url: string;
  copied: boolean;
}

/**
 * Share a quiz/deck using:
 * 1. Telegram WebApp showShareMenu()
 * 2. Telegram native share sheet via openTelegramLink('https://t.me/share/url?...')
 * 3. Web Share API (navigator.share)
 * 4. Clipboard fallback as absolute last resort
 */
export async function shareDeckWithTelegram(options: {
  deckId: string | number;
  deckName?: string;
  text?: string;
  url?: string;
}): Promise<ShareDeckResult> {
  const url = options.url || buildTelegramDeckDeepLink(options.deckId);
  const text =
    options.text ||
    (options.deckName
      ? `Test your knowledge with this ${options.deckName} quiz!`
      : 'Test your knowledge with this MasteryQuiz deck!');

  const tg = getTelegramWebApp();

  // 1. Telegram native showShareMenu (if exposed by client)
  if (tg && typeof tg.showShareMenu === 'function') {
    try {
      triggerHaptic('light');
      let syncCallbackFailed = false;
      const maybePromise = tg.showShareMenu({ text, url }, (shared) => {
        if (shared === false) syncCallbackFailed = true;
      }) as unknown;
      if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
        await maybePromise;
      }
      if (!syncCallbackFailed) {
        return { method: 'showShareMenu', url, copied: false };
      }
    } catch (e) {
      console.warn('[Telegram TMA] showShareMenu failed, trying Telegram share sheet:', e);
    }
  }

  // 2. Telegram native friend/group picker via t.me/share/url inside Telegram Mini App
  if (tg && isRunningInTelegram() && typeof tg.openTelegramLink === 'function') {
    try {
      triggerHaptic('light');
      const tgShareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
      tg.openTelegramLink(tgShareUrl);
      return { method: 'telegramShareSheet', url, copied: false };
    } catch (e) {
      console.warn('[Telegram TMA] openTelegramLink share failed, trying Web Share API:', e);
    }
  }

  // 3. Web Share API (browsers / Desktop OS share sheet)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      triggerHaptic('light');
      await navigator.share({
        title: options.deckName || 'MasteryQuiz',
        text,
        url,
      });
      return { method: 'webShare', url, copied: false };
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        return { method: 'cancelled', url, copied: false };
      }
      console.warn('[Share] navigator.share failed, falling back to clipboard:', e);
    }
  }

  // 4. Absolute last resort: copy link to clipboard
  const copied = await copyTextToClipboard(url);
  if (copied) {
    triggerHaptic('success');
    return { method: 'clipboard', url, copied: true };
  }

  triggerHaptic('error');
  return { method: 'failed', url, copied: false };
}

export interface ShareableDeckPayload {
  id?: string;
  name: string;
  color?: string;
  setSize?: number;
  questionCount?: number;
  questions: Array<{
    id?: string;
    text?: string;
    stem?: string;
    options: string[];
    correctIndex?: number;
    correctAnswer?: string;
    difficulty?: 'oson' | 'orta' | 'qiyin';
    topic?: string | null;
  }>;
}

export interface CreatedShareSession {
  shareId: string;
  telegramUrl: string;
  webUrl: string;
  deckName: string;
  questionCount: number;
}

/**
 * Upload deck snapshot to Upstash Redis via POST /api/share/create (7-day TTL, no login required),
 * and return the shareId + both Telegram Mini App deep link and Standard Web link without
 * automatically opening any native share sheet.
 */
export async function createShareSession(
  deck: ShareableDeckPayload
): Promise<CreatedShareSession> {
  const tgInitData = getTelegramInitData();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (tgInitData) {
    headers['x-telegram-init-data'] = tgInitData;
  }

  const response = await fetch('/api/share/create', {
    method: 'POST',
    headers,
    body: JSON.stringify({ deck }),
  });

  if (!response.ok) {
    let errCode = `HTTP_${response.status}`;
    try {
      const body = await response.json();
      if (body?.error) errCode = String(body.error);
    } catch {}
    throw new Error(errCode);
  }

  const data = (await response.json()) as { shareId?: string };
  const shareId = typeof data?.shareId === 'string' ? data.shareId.trim() : '';
  if (!shareId) {
    throw new Error('INVALID_SHARE_RESPONSE');
  }

  return {
    shareId,
    telegramUrl: buildTelegramShareDeepLink(shareId),
    webUrl: buildWebShareLink(shareId),
    deckName: deck.name || 'Quiz Deck',
    questionCount:
      typeof deck.questionCount === 'number'
        ? deck.questionCount
        : Array.isArray(deck.questions)
          ? deck.questions.length
          : 0,
  };
}

/**
 * Explicitly invoke Telegram share flow from the Share Modal:
 * - Inside Telegram Mini App: calls Telegram.WebApp.showShareMenu() (with openTelegramLink fallback)
 * - Outside Telegram: returns the https://t.me/share/url?url=... URL for external link navigation
 */
export async function triggerTelegramShare(options: {
  shareId: string;
  deckName?: string;
  text?: string;
}): Promise<ShareDeckResult> {
  const url = buildTelegramShareDeepLink(options.shareId);
  const text =
    options.text ||
    (options.deckName
      ? `Test your knowledge with this ${options.deckName} quiz!`
      : 'Test your knowledge with this MasteryQuiz deck!');

  const tg = getTelegramWebApp();

  if (tg && typeof tg.showShareMenu === 'function') {
    try {
      triggerHaptic('light');
      let syncCallbackFailed = false;
      const maybePromise = tg.showShareMenu({ text, url }, (shared) => {
        if (shared === false) syncCallbackFailed = true;
      }) as unknown;
      if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
        await maybePromise;
      }
      if (!syncCallbackFailed) {
        return { method: 'showShareMenu', url, copied: false };
      }
    } catch (e) {
      console.warn('[Telegram TMA] showShareMenu failed, falling back to Telegram share URL:', e);
    }
  }

  const tgShareUrl = buildTelegramShareUrl(url, text);

  if (tg && isRunningInTelegram() && typeof tg.openTelegramLink === 'function') {
    try {
      triggerHaptic('light');
      tg.openTelegramLink(tgShareUrl);
      return { method: 'telegramShareSheet', url, copied: false };
    } catch (e) {
      console.warn('[Telegram TMA] openTelegramLink share failed:', e);
    }
  }

  return { method: 'telegramShareSheet', url: tgShareUrl, copied: false };
}

/**
 * Create an ephemeral share snapshot via POST /api/share/create without auto-launching share sheets.
 */
export async function shareDeck(
  deck: ShareableDeckPayload,
  _customText?: string
): Promise<CreatedShareSession> {
  return createShareSession(deck);
}

/**
 * Share a study pack directly via Telegram share menu (with Web Share / clipboard fallback)
 */
export async function sharePackToTelegram(
  pack: { id: string; name: string; questionCount?: number },
  customText?: string
): Promise<ShareDeckResult> {
  return shareDeckWithTelegram({
    deckId: pack.id,
    deckName: pack.name,
    text:
      customText ||
      `Test your knowledge with this ${pack.name} quiz!`,
  });
}

export function canUseTelegramShareMessage(): boolean {
  const tg = getTelegramWebApp();
  return Boolean(getTelegramInitData() && typeof tg?.shareMessage === 'function');
}

export type PrepareSharePayload =
  | {
      type?: 'exam';
      score: number;
      deckName?: string;
      shareId?: string;
      language?: 'uz' | 'en';
    }
  | {
      type: 'shield';
      gpa: number;
      tier: 'critical' | 'caution' | 'safe';
      language?: 'uz' | 'en';
    };

export interface NativeShareMessageResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
}

/**
 * Prepare an inline message via POST /api/telegram/prepare-share and open Telegram's
 * native share drawer via WebApp.shareMessage(prepared_message_id).
 */
export async function sharePreparedMessageWithTelegram(
  payload: PrepareSharePayload
): Promise<NativeShareMessageResult> {
  const tg = getTelegramWebApp();
  const initData = getTelegramInitData();
  if (!initData || typeof tg?.shareMessage !== 'function') {
    return { ok: false, error: 'SHARE_MESSAGE_UNAVAILABLE' };
  }

  try {
    const response = await fetch('/api/telegram/prepare-share', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-telegram-init-data': initData,
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      prepared_message_id?: string;
      error?: string;
    };

    if (!response.ok || !data?.prepared_message_id) {
      triggerHaptic('error');
      return { ok: false, error: data?.error || `HTTP_${response.status}` };
    }

    const preparedId = data.prepared_message_id;
    triggerHaptic('light');

    return await new Promise<NativeShareMessageResult>((resolve) => {
      let settled = false;
      const finish = (res: NativeShareMessageResult) => {
        if (settled) return;
        settled = true;
        resolve(res);
      };

      const timer = window.setTimeout(() => {
        finish({ ok: true });
      }, 30000);

      try {
        tg.shareMessage!(preparedId, (sent) => {
          window.clearTimeout(timer);
          if (sent === false) {
            finish({ ok: false, cancelled: true });
          } else {
            triggerHaptic('success');
            finish({ ok: true });
          }
        });
      } catch (err: any) {
        window.clearTimeout(timer);
        triggerHaptic('error');
        finish({ ok: false, error: err?.message || 'SHARE_FAILED' });
      }
    });
  } catch (err: any) {
    triggerHaptic('error');
    return { ok: false, error: err?.message || 'NETWORK_ERROR' };
  }
}
