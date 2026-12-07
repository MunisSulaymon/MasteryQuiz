/**
 * Telegram Bot & Mini App Server Engine (Shared ESM module for Vercel & Express)
 * Lightweight, zero-dependency Telegram Bot API client using native Node.js fetch
 */

import {
  countDueCardsToday,
  formatPreferredTime,
  formatUtcOffsetLabel,
  getHabitUser,
  parsePreferredTime,
  resolveBotLanguageFromCode,
  upsertHabitUser,
} from './_habitStore.js';

const BOT_TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{20,}$/;
const PRESET_REMINDER_TIMES = ['07:00', '09:00', '12:00', '18:00', '20:00', '22:00'];

export function normalizeBotUsername(raw) {
  const cleaned = (raw || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
    .replace(/^(t\.me|telegram\.me)\//i, '')
    .replace(/^@+/, '')
    .split(/[/?#]/)[0]
    .trim();
  return cleaned || 'MasteryQuizBot';
}

export function normalizeAppUrl(raw) {
  const cleaned = (raw || 'https://mastery-quiz-three.vercel.app')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\/+$/, '');
  return cleaned || 'https://mastery-quiz-three.vercel.app';
}

export function normalizeBotToken(raw) {
  if (!raw) return '';
  return String(raw)
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^https?:\/\/api\.telegram\.org\/bot/i, '')
    .replace(/^bot(?=\d+:)/i, '')
    .trim();
}

let verifiedBotToken = '';

function getCandidateBotTokens() {
  const primary = normalizeBotToken(process.env.TELEGRAM_BOT_TOKEN);
  const fallback = normalizeBotToken(process.env.BOT_TOKEN);
  return Array.from(new Set([primary, fallback].filter(Boolean)));
}

export function resolveTelegramBotToken() {
  if (verifiedBotToken && BOT_TOKEN_PATTERN.test(verifiedBotToken)) {
    return verifiedBotToken;
  }
  const candidates = getCandidateBotTokens();
  const validPatternMatch = candidates.find((t) => BOT_TOKEN_PATTERN.test(t));
  return validPatternMatch || candidates[0] || '';
}

export function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildBotStartAppDeepLink(botUsername, startParam = 'study') {
  const cleanUsername = normalizeBotUsername(botUsername || process.env.TELEGRAM_BOT_USERNAME);
  return `https://t.me/${cleanUsername}?startapp=${encodeURIComponent(startParam)}`;
}

let botState = {
  configured: false,
  active: false,
  username: normalizeBotUsername(process.env.TELEGRAM_BOT_USERNAME),
  botName: null,
  appUrl: normalizeAppUrl(process.env.APP_URL),
  error: null,
};

let pollingActive = false;
let lastUpdateId = 0;

/**
 * Make an HTTP request to Telegram Bot API
 */
export async function callTelegramApi(token, method, payload, timeoutMs = 8000, options = {}) {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    try {
      const parsed = JSON.parse(text);
      if (!parsed?.ok && !options?.quiet) {
        console.warn(`[Telegram Bot] API ${method} failed:`, parsed?.error_code, parsed?.description);
      }
      return parsed;
    } catch {
      return {
        ok: false,
        error_code: response.status,
        description: text || `HTTP ${response.status}`,
      };
    }
  } catch (err) {
    if (!options?.quiet) {
      console.warn(`[Telegram Bot] API ${method} network/timeout error:`, err?.message || err);
    }
    return {
      ok: false,
      error_code: 504,
      description: err?.message || 'Request failed or timed out',
    };
  }
}

/**
 * Initialize and verify Telegram Bot (used in persistent Node/Express runtime)
 */
export async function initTelegramBot() {
  const candidates = getCandidateBotTokens();
  const envUsername = normalizeBotUsername(process.env.TELEGRAM_BOT_USERNAME);
  const appUrl = normalizeAppUrl(process.env.APP_URL);

  botState.appUrl = appUrl;
  botState.username = envUsername;

  if (candidates.length === 0) {
    console.log('[Telegram Bot] TELEGRAM_BOT_TOKEN is not set. Bot engine in standby.');
    botState = {
      configured: false,
      active: false,
      username: envUsername,
      botName: null,
      appUrl,
      error: 'TELEGRAM_BOT_TOKEN is not configured',
    };
    return botState;
  }

  const validCandidates = candidates.filter((c) => BOT_TOKEN_PATTERN.test(c));
  if (validCandidates.length === 0) {
    console.log(
      '[Telegram Bot] Configured bot token does not match BotFather format (<id>:<secret>). Bot engine in standby.'
    );
    botState = {
      configured: true,
      active: false,
      username: envUsername,
      botName: null,
      appUrl,
      error: 'Invalid BotFather token format',
    };
    return botState;
  }

  try {
    console.log('[Telegram Bot] Connecting to Telegram Bot API...');
    let token = validCandidates[0];
    let meRes = null;

    for (const candidate of validCandidates) {
      const res = await callTelegramApi(candidate, 'getMe', undefined, 8000, { quiet: true });
      if (res.ok) {
        token = candidate;
        meRes = res;
        break;
      }
      meRes = res;
    }

    if (!meRes?.ok) {
      verifiedBotToken = '';
      const reason = meRes?.description || 'Unauthorized';
      console.log(
        `[Telegram Bot] Telegram bot token standby (${reason}). Set a valid TELEGRAM_BOT_TOKEN in Secrets to enable live bot polling.`
      );
      botState = {
        configured: true,
        active: false,
        username: envUsername,
        botName: null,
        appUrl,
        error: reason,
      };
      return botState;
    }

    verifiedBotToken = token;
    const botInfo = meRes.result;
    console.log(`[Telegram Bot] Successfully connected as @${botInfo.username} (${botInfo.first_name})`);

    botState = {
      configured: true,
      active: true,
      username: normalizeBotUsername(botInfo.username || envUsername),
      botName: botInfo.first_name,
      appUrl,
      error: null,
    };

    try {
      const menuRes = await callTelegramApi(token, 'setChatMenuButton', {
        menu_button: {
          type: 'web_app',
          text: '📱 MasteryQuiz',
          web_app: { url: appUrl },
        },
      });
      if (menuRes.ok) {
        console.log(`[Telegram Bot] Configured native WebApp menu button pointing to ${appUrl}`);
      }
    } catch (e) {
      console.warn('[Telegram Bot] Could not set chat menu button:', e);
    }

    try {
      await callTelegramApi(token, 'setMyCommands', {
        commands: [
          { command: 'start', description: "MasteryQuiz Mini App'ni işga tuşiriş" },
          { command: 'review', description: 'Bugungi takrorlaş kartalarini tekşiriş' },
          { command: 'settings', description: 'Kunlik eslatma va vaqtini sozlaş' },
          { command: 'quiz', description: 'Tezkor sinov va test maşqi' },
          { command: 'packs', description: 'Mavjud fanlar töplamlari röyxati' },
          { command: 'help', description: 'Qöllanma va Leitner tizimi' },
        ],
      });
      console.log('[Telegram Bot] Bot command list registered.');
    } catch (e) {
      console.warn('[Telegram Bot] Could not set bot commands:', e);
    }

    if (!pollingActive) {
      pollingActive = true;
      startLongPolling(token, appUrl);
    }

    return botState;
  } catch (err) {
    console.warn('[Telegram Bot] Unexpected initialization error:', err?.message || err);
    botState = {
      configured: true,
      active: false,
      username: envUsername,
      botName: null,
      appUrl,
      error: err?.message || 'Connection failed',
    };
    return botState;
  }
}

const userDailyGoals = new Map();
const pendingOnboardingNudges = new Map();

export function getUserDailyGoal(userId) {
  return userDailyGoals.get(userId)?.goal ?? null;
}

export function markUserOnboardingEngaged(chatId) {
  if (!Number.isFinite(chatId)) return false;
  const existing = pendingOnboardingNudges.get(chatId);
  if (existing) {
    clearTimeout(existing);
    pendingOnboardingNudges.delete(chatId);
    return true;
  }
  return false;
}

function buildMiniAppStartUrl(appUrl, startParam) {
  const cleanAppUrl = normalizeAppUrl(appUrl);
  const separator = cleanAppUrl.includes('?') ? '&' : '?';
  return `${cleanAppUrl}${separator}startapp=${encodeURIComponent(startParam)}`;
}

function scheduleOnboardingNudge(token, appUrl, chatId, lang = 'uz') {
  markUserOnboardingEngaged(chatId);

  const studyUrl = buildMiniAppStartUrl(appUrl, 'study');
  const timer = setTimeout(async () => {
    pendingOnboardingNudges.delete(chatId);
    try {
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text:
          lang === 'en'
            ? 'Still thinking? Start with a quick 5-minute practice quiz!'
            : 'Hali öylanmoqdami? Unda oddiy testdan boşlang!',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: lang === 'en' ? '📚 Start Quick Practice' : '📚 Oddiy testni boşlaş',
                web_app: { url: studyUrl },
              },
            ],
          ],
        },
      });
    } catch (err) {
      console.warn(`[Telegram Bot] Failed to send 30s nudge to chat ${chatId}:`, err?.message || err);
    }
  }, 30_000);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  pendingOnboardingNudges.set(chatId, timer);
}

/**
 * Build bilingual (2026 Uzbek / English) daily reminder payload for Cron Worker
 */
export function buildDailyReminderMessage(profile, dueCount, botUsername) {
  const lang = profile?.languageCode === 'en' ? 'en' : 'uz';
  const safeName = escapeHtml(profile?.firstName || (lang === 'en' ? 'Student' : 'Talaba'));
  const studyDeepLink = buildBotStartAppDeepLink(botUsername, 'study');

  if (lang === 'en') {
    const cardLabel = dueCount === 1 ? 'card' : 'cards';
    return {
      text:
        `☀️ Good morning, <b>${safeName}</b>!\n\n` +
        `You have <b>${dueCount} ${cardLabel}</b> due today. Ready to review?`,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '▶️ Start Review',
              url: studyDeepLink,
            },
          ],
        ],
      },
    };
  }

  return {
    text:
      `☀️ Xayrli tong, <b>${safeName}</b>!\n\n` +
      `Bugun takrorlaş uçun <b>${dueCount} ta karta</b> tayyor. Takrorlaşga tayyormisiz?`,
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: '▶️ Takrorlaşni boşlaş',
            url: studyDeepLink,
          },
        ],
      ],
    },
  };
}

function buildReviewReplyPayload(profile, dueCount, botUsername) {
  const lang = profile?.languageCode === 'en' ? 'en' : 'uz';
  const studyDeepLink = buildBotStartAppDeepLink(botUsername, 'study');

  if (dueCount > 0) {
    if (lang === 'en') {
      const cardLabel = dueCount === 1 ? 'card' : 'cards';
      return {
        text:
          `⏰ <b>Spaced Repetition Review</b>\n\n` +
          `You have <b>${dueCount} ${cardLabel}</b> due for review today.`,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '▶️ Start Review',
                url: studyDeepLink,
              },
            ],
          ],
        },
      };
    }

    return {
      text:
        `⏰ <b>Bugungi takrorlaş</b>\n\n` +
        `Sizda takrorlaş uçun <b>${dueCount} ta karta</b> tayyor.`,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '▶️ Takrorlaşni boşlaş',
              url: studyDeepLink,
            },
          ],
        ],
      },
    };
  }

  return {
    text:
      lang === 'en'
        ? "You're all caught up! Great job. ✅"
        : 'Siz barça kartalarni takrorlab böldingiz! Ajoyib iş. ✅',
  };
}

function buildSettingsMessagePayload(profile, cleanAppUrl) {
  const lang = profile?.languageCode === 'en' ? 'en' : 'uz';
  const enabled = Boolean(profile?.reminderEnabled);
  const currentTime =
    profile?.preferredTime ||
    formatPreferredTime(profile?.preferredHour ?? 9, profile?.preferredMinute ?? 0);
  const tzLabel = formatUtcOffsetLabel(profile?.timezoneOffsetMinutes);
  const dueCount = countDueCardsToday(
    profile?.dueTimestamps || [],
    Date.now(),
    profile?.timezoneOffsetMinutes
  );

  const text =
    lang === 'en'
      ? `⚙️ <b>Daily Reminder Settings</b>\n\n` +
        `• Status: <b>${enabled ? '🔔 Enabled' : '🔕 Disabled'}</b>\n` +
        `• Preferred time: <b>${currentTime}</b> (${tzLabel})\n` +
        `• Cards due today: <b>${dueCount}</b>\n\n` +
        `Toggle reminders on/off or pick your daily notification time below:`
      : `⚙️ <b>Kunlik eslatma sozlamalari</b>\n\n` +
        `• Holat: <b>${enabled ? '🔔 Yoqilgan' : '🔕 Öçirilgan'}</b>\n` +
        `• Bildirişnomalar vaqti: <b>${currentTime}</b> (${tzLabel})\n` +
        `• Bugun takrorlaş kerak: <b>${dueCount} ta karta</b>\n\n` +
        `Eslatmani yoqing/öçiring yoki qulay vaqtni tanlang:`;

  const toggleBtnText =
    lang === 'en'
      ? enabled
        ? '🔕 Turn Off Reminders'
        : '🔔 Turn On Reminders'
      : enabled
        ? '🔕 Eslatmani öçiriş'
        : '🔔 Eslatmani yoqiş';

  const makeTimeBtn = (slot) => ({
    text: slot === currentTime ? `✓ ${slot}` : slot,
    callback_data: `reminder_time_${slot}`,
  });

  const inlineKeyboard = [
    [{ text: toggleBtnText, callback_data: 'reminder_toggle' }],
    PRESET_REMINDER_TIMES.slice(0, 3).map(makeTimeBtn),
    PRESET_REMINDER_TIMES.slice(3, 6).map(makeTimeBtn),
    [
      {
        text: lang === 'en' ? '🕒 Custom Time (HH:MM)' : '🕒 Boşqa vaqt (SS:DD)',
        callback_data: 'reminder_time_custom',
      },
      {
        text: lang === 'en' ? '📱 Open App' : '📱 Ilovani oçiş',
        web_app: { url: buildMiniAppStartUrl(cleanAppUrl, 'study') },
      },
    ],
  ];

  return {
    text,
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: inlineKeyboard,
    },
  };
}

async function ensureHabitProfileFromTelegramUser(from, chatId) {
  const userId = from?.id;
  if (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) {
    return null;
  }

  const existing = await getHabitUser(userId);
  const detectedLang = resolveBotLanguageFromCode(
    from?.language_code,
    existing?.languageCode || 'uz'
  );
  const firstName =
    typeof from?.first_name === 'string' && from.first_name.trim()
      ? from.first_name.trim()
      : existing?.firstName || (detectedLang === 'en' ? 'Student' : 'Talaba');

  if (existing) {
    if (
      existing.chatId !== chatId ||
      existing.languageCode !== detectedLang ||
      existing.firstName !== firstName
    ) {
      return upsertHabitUser(userId, {
        chatId: Number.isSafeInteger(Number(chatId)) ? Number(chatId) : existing.chatId,
        firstName,
        languageCode: detectedLang,
      });
    }
    return existing;
  }

  return upsertHabitUser(userId, {
    chatId: Number.isSafeInteger(Number(chatId)) ? Number(chatId) : Number(userId),
    firstName,
    languageCode: detectedLang,
    reminderEnabled: true,
    preferredHour: 9,
    preferredMinute: 0,
  });
}

/**
 * Handle incoming callback_query updates from Telegram inline keyboards
 */
export async function handleTelegramCallbackQuery(token, appUrl, callbackQuery) {
  if (!callbackQuery || !callbackQuery.id) return;

  const cleanAppUrl = normalizeAppUrl(appUrl);
  const data = typeof callbackQuery.data === 'string' ? callbackQuery.data.trim() : '';
  const chatId = callbackQuery.message?.chat?.id ?? callbackQuery.from?.id;
  const messageId = callbackQuery.message?.message_id;
  const userId = callbackQuery.from?.id ?? chatId;

  if (typeof chatId === 'number') {
    markUserOnboardingEngaged(chatId);
  }

  let profile = null;
  try {
    profile = await ensureHabitProfileFromTelegramUser(callbackQuery.from, chatId);
  } catch (err) {
    console.warn('[Telegram Bot] Failed to sync habit profile in callback:', err?.message || err);
  }

  const lang = resolveBotLanguageFromCode(
    callbackQuery.from?.language_code,
    profile?.languageCode || 'uz'
  );
  const userName = escapeHtml(
    callbackQuery.from?.first_name || (lang === 'en' ? 'Student' : 'Talaba')
  );

  if (data === 'reminder_toggle') {
    if (profile) {
      profile = await upsertHabitUser(profile.telegramUserId, {
        reminderEnabled: !profile.reminderEnabled,
        awaitingCustomTime: false,
        settingsUpdatedAt: Date.now(),
      });
    }

    const isEnabled = Boolean(profile?.reminderEnabled);
    await callTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
      text:
        lang === 'en'
          ? isEnabled
            ? '🔔 Daily reminders turned ON'
            : '🔕 Daily reminders turned OFF'
          : isEnabled
            ? '🔔 Kunlik eslatmalar yoqildi'
            : '🔕 Kunlik eslatmalar öçirildi',
    });

    if (typeof chatId === 'number' && typeof messageId === 'number' && profile) {
      const payload = buildSettingsMessagePayload(profile, cleanAppUrl);
      await callTelegramApi(token, 'editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        ...payload,
      });
    }
    return;
  }

  if (data.startsWith('reminder_time_')) {
    const rawSelection = data.slice('reminder_time_'.length);

    if (rawSelection === 'custom') {
      if (profile) {
        profile = await upsertHabitUser(profile.telegramUserId, {
          awaitingCustomTime: true,
        });
      }

      await callTelegramApi(token, 'answerCallbackQuery', {
        callback_query_id: callbackQuery.id,
      });

      if (typeof chatId === 'number') {
        await callTelegramApi(token, 'sendMessage', {
          chat_id: chatId,
          text:
            lang === 'en'
              ? '🕒 Please reply with your preferred daily time in <b>24-hour HH:MM</b> format (e.g., <code>08:30</code> or <code>21:15</code>):'
              : '🕒 Özingizga qulay kunlik vaqtni <b>24 soatlik SS:DD</b> formatida yozib yuboring (masalan: <code>08:30</code> yoki <code>21:15</code>):',
          parse_mode: 'HTML',
        });
      }
      return;
    }

    const parsed = parsePreferredTime(rawSelection);
    if (parsed && profile) {
      profile = await upsertHabitUser(profile.telegramUserId, {
        reminderEnabled: true,
        preferredHour: parsed.hour,
        preferredMinute: parsed.minute,
        awaitingCustomTime: false,
        settingsUpdatedAt: Date.now(),
      });

      await callTelegramApi(token, 'answerCallbackQuery', {
        callback_query_id: callbackQuery.id,
        text:
          lang === 'en'
            ? `⏰ Reminder time set to ${parsed.formatted}`
            : `⏰ Eslatma vaqti ${parsed.formatted} etib belgilandi`,
      });

      if (typeof chatId === 'number' && typeof messageId === 'number') {
        const payload = buildSettingsMessagePayload(profile, cleanAppUrl);
        await callTelegramApi(token, 'editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          ...payload,
        });
      }
      return;
    }
  }

  if (data === 'set_goal') {
    await callTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
    });

    if (typeof chatId === 'number') {
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text:
          lang === 'en'
            ? 'How many questions per day would you like to aim for? Start small!'
            : 'Kuniga neçta savol işlaşni xohlaysiz? Kiçikdan boşlang!',
        reply_markup: {
          inline_keyboard: [
            [
              { text: lang === 'en' ? '10 questions' : '10 ta', callback_data: 'goal_10' },
              { text: lang === 'en' ? '20 questions' : '20 ta', callback_data: 'goal_20' },
              { text: lang === 'en' ? '30 questions' : '30 ta', callback_data: 'goal_30' },
            ],
          ],
        },
      });
    }
    return;
  }

  if (data === 'goal_10' || data === 'goal_20' || data === 'goal_30') {
    const goal = Number(data.replace('goal_', ''));
    if (typeof userId === 'number' && Number.isFinite(goal)) {
      userDailyGoals.set(userId, {
        goal,
        updatedAt: Date.now(),
        userName: callbackQuery.from?.first_name || (lang === 'en' ? 'Student' : 'Talaba'),
      });
      console.log(`[Telegram Bot] Saved daily goal for user ${userId}: ${goal} questions/day`);
    }

    await callTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
      text:
        lang === 'en'
          ? `✅ Daily goal: ${goal} questions!`
          : `✅ Kunlik maqsad: ${goal} ta savol!`,
    });

    if (typeof chatId === 'number') {
      const goalAppUrl = buildMiniAppStartUrl(cleanAppUrl, `goal_${goal}`);
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text:
          lang === 'en'
            ? `✅ Great choice, <b>${userName}</b>!\n\n` +
              `Your daily goal is set to <b>${goal} questions</b>. Start your quick 5-minute session now:`
            : `✅ Ajoyib tanlov, <b>${userName}</b>!\n\n` +
              `Kunlik maqsadingiz <b>${goal} ta savol</b> etib belgilandi. Bugungi ilk 5 daqiqalik maşqni hoziroq boşlang:`,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: lang === 'en' ? '🚀 Open App & Start' : '🚀 Ilovani oçiş va boşlaş',
                web_app: { url: goalAppUrl },
              },
            ],
          ],
        },
      });
    }
    return;
  }

  if (data === 'start_test' || data === 'start_ai') {
    const targetParam = data === 'start_ai' ? 'ai_generator' : 'study';
    const targetUrl = buildMiniAppStartUrl(cleanAppUrl, targetParam);
    await callTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
    });
    if (typeof chatId === 'number') {
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text:
          data === 'start_ai'
            ? lang === 'en'
              ? '🤖 Tap below to open the AI Question Generator:'
              : '🤖 AI Savol Generatorini oçiş uçun tugmani bosing:'
            : lang === 'en'
              ? '📚 Tap below to start studying:'
              : '📚 Test maşqini boşlaş uçun tugmani bosing:',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text:
                  data === 'start_ai'
                    ? lang === 'en'
                      ? '🤖 AI Question Generator'
                      : '🤖 AI Savol Generatori'
                    : lang === 'en'
                      ? '📚 Start Study'
                      : '📚 Testni boşlaş',
                web_app: { url: targetUrl },
              },
            ],
          ],
        },
      });
    }
    return;
  }

  await callTelegramApi(token, 'answerCallbackQuery', {
    callback_query_id: callbackQuery.id,
  });
}

/**
 * Handle incoming message updates from Telegram
 */
export async function handleTelegramMessage(token, appUrl, message) {
  if (!message || !message.text) return;

  const cleanAppUrl = normalizeAppUrl(appUrl);
  const botUsername = normalizeBotUsername(botState.username || process.env.TELEGRAM_BOT_USERNAME);
  const chatId = message.chat.id;
  const text = message.text.trim();
  const isCommand = text.startsWith('/');
  const normalizedCommand = isCommand ? text.split(/[\s@]/)[0].toLowerCase() : '';

  if (typeof chatId === 'number') {
    markUserOnboardingEngaged(chatId);
  }

  let profile = null;
  try {
    profile = await ensureHabitProfileFromTelegramUser(message.from, chatId);
  } catch (err) {
    console.warn('[Telegram Bot] Failed to sync habit profile in message:', err?.message || err);
  }

  const lang = resolveBotLanguageFromCode(
    message.from?.language_code,
    profile?.languageCode || 'uz'
  );
  const userName = escapeHtml(
    message.from?.first_name || (lang === 'en' ? 'Student' : 'Talaba')
  );

  // If the user tapped "Custom Time (HH:MM)" in /settings and sent a time string
  if (!isCommand && profile?.awaitingCustomTime) {
    const parsedTime = parsePreferredTime(text);
    if (!parsedTime) {
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text:
          lang === 'en'
            ? '⚠️ Invalid time format. Please send time as <b>HH:MM</b> (for example <code>08:30</code> or <code>20:00</code>), or send /settings to cancel.'
            : '⚠️ Vaqt formati notöğri. Iltimos, <b>SS:DD</b> formatida yuboring (masalan: <code>08:30</code> yoki <code>20:00</code>) yoki bekor qiliş uçun /settings yuboring.',
        parse_mode: 'HTML',
      });
      return;
    }

    profile = await upsertHabitUser(profile.telegramUserId, {
      reminderEnabled: true,
      preferredHour: parsedTime.hour,
      preferredMinute: parsedTime.minute,
      awaitingCustomTime: false,
      settingsUpdatedAt: Date.now(),
    });

    const settingsPayload = buildSettingsMessagePayload(profile, cleanAppUrl);
    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      ...settingsPayload,
    });
    return;
  }

  // Clear pending custom-time prompt if user invoked a slash command
  if (isCommand && profile?.awaitingCustomTime) {
    try {
      profile = await upsertHabitUser(profile.telegramUserId, {
        awaitingCustomTime: false,
      });
    } catch {}
  }

  if (normalizedCommand === '/start') {
    const parts = text.split(' ');
    const startParam = parts.length > 1 ? parts.slice(1).join(' ').trim() : null;

    const studyWebAppUrl = buildMiniAppStartUrl(cleanAppUrl, 'study');
    const aiWebAppUrl = buildMiniAppStartUrl(cleanAppUrl, 'ai_generator');

    const welcomeMsg =
      lang === 'en'
        ? `Hello, <b>${userName}</b>! 👋\n\n` +
          `🎓 <b>MasteryQuiz</b> — smart exam prep and spaced repetition for university students:\n\n` +
          `• 📝 <b>HEMIS Exam Simulator</b> — real-time timer and grading standards\n` +
          `• 🧠 <b>Leitner 3-Box System</b> — master every missed card to 100%\n` +
          `• 🤖 <b>AI Question Generator</b> — turn lecture notes into quizzes in seconds\n\n` +
          `👇 Where would you like to start?`
        : `Assalomu alaykum, <b>${userName}</b>! 👋\n\n` +
          `🎓 <b>MasteryQuiz</b> — talabalar uçun aqlli test va imtihon platformasi:\n\n` +
          `• 📝 <b>HEMIS imtihon simulyatsiyasi</b> — real vaqt nazorati va baholaş mezonlari\n` +
          `• 🧠 <b>Leitner 3-quti tizimi</b> — xato savollarni 100% özlaştirgunça takrorlaş\n` +
          `• 🤖 <b>AI Savol Generatori</b> — matn yoki konspektdan soniyalar içida test tuziş\n\n` +
          `👇 Qayerdan boşlaymiz?`;

    const inlineKeyboard = [];
    if (startParam) {
      inlineKeyboard.push([
        {
          text: lang === 'en' ? '🔗 Open Shared Deck' : '🔗 Ulaşilgan töplamni oçiş',
          web_app: { url: buildMiniAppStartUrl(cleanAppUrl, startParam) },
        },
      ]);
    }

    inlineKeyboard.push(
      [
        {
          text: lang === 'en' ? '📚 Start Study' : '📚 Testni boşlaş',
          web_app: { url: studyWebAppUrl },
        },
      ],
      [
        {
          text: lang === 'en' ? '🤖 AI Question Generator' : '🤖 AI Savol Generatori',
          web_app: { url: aiWebAppUrl },
        },
      ],
      [
        {
          text: lang === 'en' ? '⚙️ Daily Goal (5 min)' : '⚙️ Kunlik maqsad (5 daqiqa)',
          callback_data: 'set_goal',
        },
      ]
    );

    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text: welcomeMsg,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: inlineKeyboard,
      },
    });

    if (!startParam && typeof chatId === 'number' && !process.env.VERCEL) {
      scheduleOnboardingNudge(token, cleanAppUrl, chatId, lang);
    }
    return;
  }

  if (normalizedCommand === '/review') {
    const dueCount = countDueCardsToday(
      profile?.dueTimestamps || [],
      Date.now(),
      profile?.timezoneOffsetMinutes
    );
    const reviewPayload = buildReviewReplyPayload(
      profile || { languageCode: lang },
      dueCount,
      botUsername
    );
    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      ...reviewPayload,
    });
    return;
  }

  if (normalizedCommand === '/settings') {
    const settingsPayload = buildSettingsMessagePayload(
      profile || {
        languageCode: lang,
        reminderEnabled: true,
        preferredHour: 9,
        preferredMinute: 0,
        preferredTime: '09:00',
        timezoneOffsetMinutes: 300,
        dueTimestamps: [],
      },
      cleanAppUrl
    );
    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      ...settingsPayload,
    });
    return;
  }

  if (normalizedCommand === '/quiz') {
    const quizMsg =
      lang === 'en'
        ? `⚡ <b>Quick Practice Mode</b>\n\n` +
          `Ready to test your knowledge? Launch a focused study session from any of your decks.\n\n` +
          `You can customize timers and set sizes anytime.`
        : `⚡ <b>Tezkor Sinov Rejimi</b>\n\n` +
          `Bilimingizni sinaşga tayyormisiz? Istalgan töplamdan tezkor test topşirişingiz mumkin.\n\n` +
          `Taymer va savollar sonini sozlaşingiz mumkin.`;

    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text: quizMsg,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: lang === 'en' ? '⚡ Start Quiz' : '⚡ Testni boşlaş',
              web_app: { url: buildMiniAppStartUrl(cleanAppUrl, 'study') },
            },
          ],
        ],
      },
    });
    return;
  }

  if (normalizedCommand === '/packs') {
    const packsMsg =
      lang === 'en'
        ? `📚 <b>Your Quiz Decks</b>\n\n` +
          `Import your course questions or generate new decks with AI.\n\n` +
          `All your study progress stays synced.`
        : `📚 <b>Test Töplamlari</b>\n\n` +
          `Siz öz fanlaringiz testlarini kiritişingiz yoki AI generatori orqali yangi töplamlar tuzişingiz mumkin.\n\n` +
          `Barça töplamlaringiz avtomatik saqlanadi.`;

    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text: packsMsg,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: lang === 'en' ? '📂 Open My Decks' : '📂 Töplamlarni köriş',
              web_app: { url: buildMiniAppStartUrl(cleanAppUrl, 'study') },
            },
          ],
        ],
      },
    });
    return;
  }

  if (normalizedCommand === '/help') {
    const helpMsg =
      lang === 'en'
        ? `ℹ️ <b>MasteryQuiz Guide</b>\n\n` +
          `<b>1. How does the Leitner system work?</b>\n` +
          `Correct answers move a card up to the next box with longer intervals. Wrong answers reset it back to Box 1.\n\n` +
          `<b>2. Daily Habit Reminders</b>\n` +
          `Use /review to check cards due today, and /settings to toggle daily reminders and choose your preferred time.\n\n` +
          `<b>3. Commands:</b>\n` +
          `/start - Open main menu & Mini App\n` +
          `/review - Check cards due today\n` +
          `/settings - Configure daily reminders\n` +
          `/quiz - Quick practice session\n` +
          `/packs - Open your quiz decks\n` +
          `/help - Show this guide`
        : `ℹ️ <b>MasteryQuiz Qöllanma</b>\n\n` +
          `<b>1. Leitner usuli qanday işlaydi?</b>\n` +
          `Savolga töğri javob bersangiz keyingi qutiga ötadi. Xato qilsangiz — yana 1-qutiga qaytadi.\n\n` +
          `<b>2. Kunlik takrorlaş eslatmalari</b>\n` +
          `Bugun takrorlaş kerak bölgan kartalarni köriş uçun /review, eslatma vaqtini sozlaş uçun /settings buyruğini yuboring.\n\n` +
          `<b>3. Bot buyruqlari:</b>\n` +
          `/start - Boş menyu va ilovani oçiş\n` +
          `/review - Bugungi takrorlaş kartalari\n` +
          `/settings - Kunlik eslatma sozlamalari\n` +
          `/quiz - Tezkor test topşiriş\n` +
          `/packs - Mavjud töplamlar\n` +
          `/help - Qöllanma`;

    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text: helpMsg,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: lang === 'en' ? '📱 Open Full Guide' : '📱 Ilovada töliq qöllanmani oçiş',
              web_app: { url: cleanAppUrl },
            },
          ],
        ],
      },
    });
    return;
  }

  await callTelegramApi(token, 'sendMessage', {
    chat_id: chatId,
    text:
      lang === 'en'
        ? 'Hi! Tap below to launch MasteryQuiz, or send /review and /settings:'
        : 'Salom! MasteryQuiz ilovasini işga tuşiriş uçun tugmani bosing yoki /review va /settings buyruqlaridan foydalaning:',
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: lang === 'en' ? '🚀 Open MasteryQuiz' : '🚀 MasteryQuiz ilovasi',
            web_app: { url: cleanAppUrl },
          },
        ],
      ],
    },
  });
}

/**
 * Unified Telegram Update dispatcher (used by both webhook and long polling)
 */
export async function handleTelegramUpdate(token, appUrl, update) {
  if (!update || typeof update !== 'object') return;
  if (update.callback_query) {
    await handleTelegramCallbackQuery(token, appUrl, update.callback_query);
    return;
  }
  if (update.message) {
    await handleTelegramMessage(token, appUrl, update.message);
  }
}

async function startLongPolling(token, appUrl) {
  console.log('[Telegram Bot] Starting update long-polling worker...');

  const poll = async () => {
    if (!pollingActive) return;
    try {
      const res = await callTelegramApi(
        token,
        'getUpdates',
        {
          offset: lastUpdateId + 1,
          timeout: 20,
          allowed_updates: ['message', 'callback_query'],
        },
        25000
      );

      if (res.ok && Array.isArray(res.result)) {
        for (const update of res.result) {
          lastUpdateId = update.update_id;
          await handleTelegramUpdate(token, appUrl, update);
        }
      } else if (!res.ok) {
        if (res.error_code === 401) {
          console.warn('[Telegram Bot] Polling stopped: Bot token unauthorized.');
          pollingActive = false;
          botState.active = false;
          botState.error = res.description || 'Unauthorized';
          return;
        }
        if (res.error_code === 409) {
          console.warn(
            '[Telegram Bot] Polling conflict (another instance or webhook is active). Retrying in 10s...'
          );
          await new Promise((r) => setTimeout(r, 10000));
        } else {
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    } catch {
      await new Promise((r) => setTimeout(r, 3000));
    }

    if (pollingActive) {
      setTimeout(poll, 500);
    }
  };

  poll();
}

export function getTelegramBotStatus() {
  return botState;
}
