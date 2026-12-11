import {
  ALLOWED_WEBHOOK_UPDATES as ALLOWED_WEBHOOK_UPDATES_JS,
  initTelegramBot as initBotJs,
  getTelegramBotStatus as getStatusJs,
  handleTelegramMessage as handleMessageJs,
  handleTelegramCallbackQuery as handleCallbackQueryJs,
  handleTelegramInlineQuery as handleInlineQueryJs,
  handleTelegramUpdate as handleUpdateJs,
  markUserOnboardingEngaged as markEngagedJs,
  getUserDailyGoal as getGoalJs,
  resolveTelegramBotToken as resolveTokenJs,
  normalizeAppUrl as normalizeAppUrlJs,
  normalizeBotUsername as normalizeBotUsernameJs,
  normalizeBotToken as normalizeBotTokenJs,
} from '../../api/_telegramBot.js';

export interface BotState {
  configured: boolean;
  active: boolean;
  username: string;
  botName: string | null;
  appUrl: string;
  error?: string | null;
}

export const ALLOWED_WEBHOOK_UPDATES: readonly string[] = ALLOWED_WEBHOOK_UPDATES_JS;
export const normalizeBotUsername = (raw?: string): string => normalizeBotUsernameJs(raw);
export const normalizeAppUrl = (raw?: string): string => normalizeAppUrlJs(raw);
export const normalizeBotToken = (raw?: string): string => normalizeBotTokenJs(raw);
export const resolveTelegramBotToken = (): string => resolveTokenJs();
export const initTelegramBot = (): Promise<BotState> => initBotJs();
export const getTelegramBotStatus = (): BotState => getStatusJs();
export const getUserDailyGoal = (userId: number): number | null => getGoalJs(userId);
export const markUserOnboardingEngaged = (chatId: number): boolean => markEngagedJs(chatId);
export const handleTelegramMessage = (
  token: string,
  appUrl: string,
  message: any,
  options?: { apiBaseUrl?: string }
): Promise<void> => handleMessageJs(token, appUrl, message, options);
export const handleTelegramCallbackQuery = (
  token: string,
  appUrl: string,
  callbackQuery: any,
  options?: { apiBaseUrl?: string }
): Promise<void> => handleCallbackQueryJs(token, appUrl, callbackQuery, options);
export const handleTelegramInlineQuery = (
  token: string,
  appUrl: string,
  inlineQuery: any
): Promise<void> => handleInlineQueryJs(token, appUrl, inlineQuery);
export const handleTelegramUpdate = (
  token: string,
  appUrl: string,
  update: any,
  options?: { apiBaseUrl?: string }
): Promise<void> => handleUpdateJs(token, appUrl, update, options);
