/**
 * Telegram Bot & Mini App Server Engine (Shared ESM module for Vercel & Express)
 * Lightweight, zero-dependency Telegram Bot API client using native Node.js fetch
 */

import crypto from 'node:crypto';
import {
  countDueCardsToday,
  formatPreferredTime,
  formatUtcOffsetLabel,
  getHabitUser,
  getUserDecks,
  parsePreferredTime,
  resolveBotLanguageFromCode,
  saveUserDraft,
  upsertHabitUser,
} from './_habitStore.js';
import { createSharedDeck, ensureInlineSharedDeck } from './_shareStore.js';

export { getUserDecks };

export const ALLOWED_WEBHOOK_UPDATES = ['message', 'callback_query', 'inline_query'];
const BOT_TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{20,}$/;
const PRESET_REMINDER_TIMES = ['07:00', '09:00', '12:00', '18:00', '20:00', '22:00'];
const MAX_SHARE_PICKER_DECKS = 12;
const MAX_INLINE_RESULTS = 50;
const INLINE_CACHE_TIME_SECONDS = 10;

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

export function normalizeMiniAppShortName(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/[^A-Za-z0-9_-]/g, '');
  return cleaned || 'quiz';
}

export function buildBotDirectMiniAppLink(
  botUsername,
  startParam = null,
  miniAppShortName = process.env.TELEGRAM_MINI_APP_SHORT_NAME
) {
  const cleanUsername = normalizeBotUsername(botUsername || process.env.TELEGRAM_BOT_USERNAME);
  const shortName = normalizeMiniAppShortName(miniAppShortName);
  const baseUrl = `https://t.me/${cleanUsername}/${shortName}`;
  if (typeof startParam === 'string' && startParam.trim()) {
    return `${baseUrl}?startapp=${encodeURIComponent(startParam.trim())}`;
  }
  return baseUrl;
}

export function buildBotStartAppDeepLink(botUsername, startParam = 'study') {
  return buildBotDirectMiniAppLink(botUsername, startParam);
}

function isGroupChatType(chatType) {
  return chatType === 'group' || chatType === 'supergroup';
}

function isTelegramPermissionError(res) {
  if (!res || res.ok) return false;
  if (res.error_code === 403) return true;
  const desc = String(res.description || '');
  return /not enough rights|have no rights|chat_write_forbidden|need administrator rights|can't write|kicked|restricted/i.test(
    desc
  );
}

function truncateButtonLabel(text, maxLen = 34) {
  const str = String(text || '').trim();
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 1)}…`;
}

let botState = {
  configured: false,
  active: false,
  botId: null,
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

export async function registerTelegramWebhook(token, webhookUrl, secretToken) {
  const payload = {
    url: webhookUrl,
    allowed_updates: ALLOWED_WEBHOOK_UPDATES,
    ...(typeof secretToken === 'string' && secretToken.trim()
      ? { secret_token: secretToken.trim() }
      : {}),
  };
  return callTelegramApi(token, 'setWebhook', payload);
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
      botId: botInfo.id ?? null,
      username: normalizeBotUsername(botInfo.username || envUsername),
      botName: botInfo.first_name,
      appUrl,
      error: null,
    };

    try {
      const menuRes = await callTelegramApi(token, 'setChatMenuButton', {
        menu_button: {
          type: 'commands',
        },
      });
      if (menuRes.ok) {
        console.log('[Telegram Bot] Configured command menu button.');
      }
    } catch (e) {
      console.warn('[Telegram Bot] Could not set chat menu button:', e);
    }

    try {
      await callTelegramApi(token, 'setMyCommands', {
        commands: [
          { command: 'start', description: "MasteryQuiz Mini App'ni işga tuşiriş" },
          { command: 'share', description: 'Test töplamini guruhga yoki döstlarga ulaşiş' },
          { command: 'review', description: 'Bugungi takrorlaş kartalarini tekşiriş' },
          { command: 'settings', description: 'Kunlik eslatma va vaqtini sozlaş' },
          { command: 'quiz', description: 'Tezkor sinov va test maşqi' },
          { command: 'packs', description: 'Mavjud fanlar töplamlari röyxati' },
          { command: 'help', description: 'Qöllanma va Leitner tizimi' },
        ],
      });
      await callTelegramApi(token, 'setMyCommands', {
        scope: { type: 'all_group_chats' },
        commands: [
          { command: 'share', description: 'Test töplamini guruhga ulaşiş' },
          { command: 'help', description: 'MasteryQuiz haqida ma’lumot' },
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

function buildActionButton(label, startParam = null, { botUsername } = {}) {
  return {
    text: label,
    url: buildBotDirectMiniAppLink(botUsername, startParam),
  };
}

async function resolveBotNumericId(token) {
  if (Number.isSafeInteger(Number(botState.botId)) && Number(botState.botId) > 0) {
    return Number(botState.botId);
  }
  const tokenPrefix = Number(String(token || '').split(':')[0]);
  if (Number.isSafeInteger(tokenPrefix) && tokenPrefix > 0) {
    botState.botId = tokenPrefix;
    return tokenPrefix;
  }
  const meRes = await callTelegramApi(token, 'getMe', undefined, 5000, { quiet: true });
  if (meRes?.ok && meRes?.result?.id) {
    botState.botId = meRes.result.id;
    return meRes.result.id;
  }
  return null;
}

async function checkGroupBotPermissions(token, chatId) {
  try {
    const botId = await resolveBotNumericId(token);
    if (!botId) {
      return { checked: false, isAdmin: false, canSendMessages: true };
    }
    const res = await callTelegramApi(
      token,
      'getChatMember',
      { chat_id: chatId, user_id: botId },
      5000,
      { quiet: true }
    );
    if (!res?.ok || !res.result) {
      return { checked: false, isAdmin: false, canSendMessages: true };
    }
    const status = res.result.status;
    const isAdmin = status === 'administrator' || status === 'creator';
    const canSendMessages = isAdmin
      ? true
      : status === 'restricted'
        ? res.result.can_send_messages !== false
        : status === 'left' || status === 'kicked'
          ? false
          : true;

    return { checked: true, status, isAdmin, canSendMessages };
  } catch {
    return { checked: false, isAdmin: false, canSendMessages: true };
  }
}

async function sendGroupPermissionHelpDM(token, userId, lang = 'uz') {
  const safeUserId = Number(userId);
  if (!Number.isSafeInteger(safeUserId) || safeUserId <= 0) return null;

  const text =
    lang === 'en'
      ? '⚠️ I could not send messages in that group.\n\nPlease add me to the group and make me an admin if I cannot send messages.'
      : '⚠️ Men öşa guruhga xabar yubora olmadim.\n\nPlease add me to the group and make me an admin if I cannot send messages.\n\n(Agar men xabar yubora olmasam, iltimos meni guruhga qöşing va admin qiling.)';

  return callTelegramApi(
    token,
    'sendMessage',
    { chat_id: safeUserId, text },
    6000,
    { quiet: true }
  );
}

async function sendBotMessageSafe(token, payload, { isGroupChat = false, fromUserId = null, lang = 'uz' } = {}) {
  const res = await callTelegramApi(token, 'sendMessage', payload);
  if (isGroupChat && isTelegramPermissionError(res) && fromUserId) {
    await sendGroupPermissionHelpDM(token, fromUserId, lang);
  }
  return res;
}

function resolveDefaultApiBaseUrl(cleanAppUrl, overrideBaseUrl) {
  if (overrideBaseUrl && typeof overrideBaseUrl === 'string' && overrideBaseUrl.trim()) {
    return normalizeAppUrl(overrideBaseUrl);
  }
  if (!process.env.VERCEL) {
    return 'http://127.0.0.1:3000';
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.trim()}`;
  }
  return cleanAppUrl;
}

async function createShareIdForDeck(deckPayload, apiBaseUrl) {
  const endpoint = `${normalizeAppUrl(apiBaseUrl)}/api/share/create`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deckPayload),
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      const data = await response.json();
      if (data && typeof data.shareId === 'string' && data.shareId.trim()) {
        return data.shareId.trim();
      }
    }
  } catch (err) {
    console.warn(
      '[Telegram Bot] HTTP POST /api/share/create fallback to direct Redis store:',
      err?.message || err
    );
  }

  const { shareId } = await createSharedDeck(deckPayload);
  return shareId;
}

function buildSharedDeckMessagePayload(
  deck,
  shareId,
  { botUsername, sharedByName, lang }
) {
  const buttonText = lang === 'en' ? '📚 Open Test' : '📚 Testni oçiş';
  const openButton = {
    text: buttonText,
    url: buildBotDirectMiniAppLink(botUsername, `share_${shareId}`),
  };

  const safeDeckName = escapeHtml(deck.name || 'Quiz Deck');
  const safeSender = escapeHtml(sharedByName || (lang === 'en' ? 'Student' : 'Talaba'));
  const questionCount = Number(deck.questionCount) || (Array.isArray(deck.questions) ? deck.questions.length : 0);

  const text =
    lang === 'en'
      ? `🎓 <b>MasteryQuiz — Shared Test</b>\n\n` +
        `📘 <b>${safeDeckName}</b>\n` +
        `📝 Questions: <b>${questionCount}</b>\n` +
        `👤 Shared by: <b>${safeSender}</b>\n\n` +
        `Tap below to open and practice this test:`
      : `🎓 <b>MasteryQuiz — Test töplami</b>\n\n` +
        `📘 <b>${safeDeckName}</b>\n` +
        `📝 Savollar soni: <b>${questionCount} ta</b>\n` +
        `👤 Ulaşdi: <b>${safeSender}</b>\n\n` +
        `Testni boşlaş uçun quyidagi tugmani bosing:`;

  return {
    text,
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [[openButton]],
    },
  };
}

function scheduleOnboardingNudge(token, botUsername, chatId, lang = 'uz') {
  markUserOnboardingEngaged(chatId);

  const studyDirectUrl = buildBotDirectMiniAppLink(botUsername, 'study');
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
                url: studyDirectUrl,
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

const MAX_POLL_QUESTION_CHARS = 300;
const MAX_POLL_OPTION_CHARS = 100;
const MAX_POLL_EXPLANATION_CHARS = 200;

export function pickDueBox1PollQuestion(decks, nowMs = Date.now(), endOfLocalDayMs = nowMs) {
  if (!Array.isArray(decks) || decks.length === 0) return null;

  const dueBox1Candidates = [];
  const fallbackBox1Candidates = [];

  for (const deck of decks) {
    const questions = Array.isArray(deck?.questions) ? deck.questions : [];
    for (const q of questions) {
      if (!q || typeof q !== 'object') continue;
      const box = Number(q.box ?? q.leitnerBox ?? 1);
      if (box !== 1) continue;

      const rawNextDue = Number(q.nextDueAt ?? q.nextReviewAt);
      const isDue = !Number.isFinite(rawNextDue) || rawNextDue <= 0 || rawNextDue <= endOfLocalDayMs;
      const candidate = { deckName: deck.name || 'Quiz', question: q };

      if (isDue) {
        dueBox1Candidates.push(candidate);
      } else {
        fallbackBox1Candidates.push(candidate);
      }
    }
  }

  const orderedPool = dueBox1Candidates.length > 0 ? dueBox1Candidates : fallbackBox1Candidates;

  for (const { deckName, question } of orderedPool) {
    const stem = typeof question.text === 'string' ? question.text.trim() : '';
    if (!stem || stem.length > MAX_POLL_QUESTION_CHARS) continue;

    const options = Array.isArray(question.options)
      ? question.options.map((opt) => (typeof opt === 'string' ? opt.trim() : String(opt ?? '').trim())).filter(Boolean)
      : [];

    if (options.length < 2 || options.length > 10) continue;
    if (options.some((opt) => opt.length === 0 || opt.length > MAX_POLL_OPTION_CHARS)) continue;

    const correctIndex = Number(question.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) continue;

    const rawExplanation =
      typeof question.explanation === 'string' && question.explanation.trim()
        ? question.explanation.trim()
        : typeof question.sourceSnippet === 'string' && question.sourceSnippet.trim()
          ? question.sourceSnippet.trim()
          : '';

    return {
      deckName,
      text: stem,
      options,
      correctIndex,
      explanation: rawExplanation.slice(0, MAX_POLL_EXPLANATION_CHARS),
    };
  }

  return null;
}

export function buildDailyReminderPollPayload(profile, pollQuestion, botUsername) {
  const lang = profile?.languageCode === 'en' ? 'en' : 'uz';
  const reviewDeepLink = buildBotDirectMiniAppLink(botUsername, 'review');
  const correctOptionText = pollQuestion.options[pollQuestion.correctIndex] || '';
  const fallbackExplanation =
    lang === 'en'
      ? `Correct answer: ${correctOptionText}`
      : `Töğri javob: ${correctOptionText}`;
  const explanation = (pollQuestion.explanation || fallbackExplanation).slice(0, MAX_POLL_EXPLANATION_CHARS);

  return {
    question: pollQuestion.text,
    options: pollQuestion.options.map((opt) => ({ text: opt })),
    type: 'quiz',
    is_anonymous: true,
    correct_option_ids: [pollQuestion.correctIndex],
    ...(explanation ? { explanation } : {}),
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: '📚 Finish Review',
            url: reviewDeepLink,
          },
        ],
      ],
    },
  };
}

/**
 * Build bilingual (2026 Uzbek / English) daily reminder fallback payload for Cron Worker
 */
export function buildDailyReminderMessage(profile, dueCount, botUsername) {
  const lang = profile?.languageCode === 'en' ? 'en' : 'uz';
  const safeName = escapeHtml(profile?.firstName || (lang === 'en' ? 'Student' : 'Talaba'));
  const reviewDeepLink = buildBotDirectMiniAppLink(botUsername, 'review');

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
              text: '📚 Finish Review',
              url: reviewDeepLink,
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
            text: '📚 Finish Review',
            url: reviewDeepLink,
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

function buildSettingsMessagePayload(
  profile,
  cleanAppUrl,
  { isGroupChat = false, botUsername = 'MasteryQuizBot' } = {}
) {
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
      buildActionButton(lang === 'en' ? '📱 Open App' : '📱 Ilovani oçiş', 'study', {
        isGroupChat,
        cleanAppUrl,
        botUsername,
      }),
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

async function ensureHabitProfileFromTelegramUser(from, chatId, chatType = 'private') {
  const userId = from?.id;
  if (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) {
    return null;
  }

  const isPrivateChat = chatType === 'private';
  const existing = await getHabitUser(userId);
  const detectedLang = resolveBotLanguageFromCode(
    from?.language_code,
    existing?.languageCode || 'uz'
  );
  const firstName =
    typeof from?.first_name === 'string' && from.first_name.trim()
      ? from.first_name.trim()
      : existing?.firstName || (detectedLang === 'en' ? 'Student' : 'Talaba');

  const safePrivateChatId =
    isPrivateChat && Number.isSafeInteger(Number(chatId)) && Number(chatId) > 0
      ? Number(chatId)
      : existing?.chatId || Number(userId);

  if (existing) {
    if (
      (isPrivateChat && existing.chatId !== safePrivateChatId) ||
      existing.languageCode !== detectedLang ||
      existing.firstName !== firstName
    ) {
      return upsertHabitUser(userId, {
        chatId: safePrivateChatId,
        firstName,
        languageCode: detectedLang,
      });
    }
    return existing;
  }

  return upsertHabitUser(userId, {
    chatId: safePrivateChatId,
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
export async function handleTelegramCallbackQuery(token, appUrl, callbackQuery, options = {}) {
  if (!callbackQuery || !callbackQuery.id) return;

  const cleanAppUrl = normalizeAppUrl(appUrl);
  const botUsername = normalizeBotUsername(botState.username || process.env.TELEGRAM_BOT_USERNAME);
  const apiBaseUrl = resolveDefaultApiBaseUrl(cleanAppUrl, options?.apiBaseUrl);
  const data = typeof callbackQuery.data === 'string' ? callbackQuery.data.trim() : '';
  const chatId = callbackQuery.message?.chat?.id ?? callbackQuery.from?.id;
  const chatType = callbackQuery.message?.chat?.type || 'private';
  const isGroupChat = isGroupChatType(chatType);
  const messageId = callbackQuery.message?.message_id;
  const userId = callbackQuery.from?.id ?? chatId;

  if (!isGroupChat && typeof chatId === 'number') {
    markUserOnboardingEngaged(chatId);
  }

  let profile = null;
  try {
    profile = await ensureHabitProfileFromTelegramUser(callbackQuery.from, chatId, chatType);
  } catch (err) {
    console.warn('[Telegram Bot] Failed to sync habit profile in callback:', err?.message || err);
  }

  const lang = resolveBotLanguageFromCode(
    callbackQuery.from?.language_code,
    profile?.languageCode || 'uz'
  );
  const rawFirstName =
    typeof callbackQuery.from?.first_name === 'string' && callbackQuery.from.first_name.trim()
      ? callbackQuery.from.first_name.trim()
      : lang === 'en'
        ? 'Student'
        : 'Talaba';
  const userName = escapeHtml(rawFirstName);

  if (data.startsWith('share_pick:')) {
    const [, rawOwnerId, rawIndex] = data.split(':');
    const ownerUserId = Number(rawOwnerId);
    const deckIndex = Number(rawIndex);

    if (
      !Number.isSafeInteger(ownerUserId) ||
      ownerUserId <= 0 ||
      !Number.isInteger(deckIndex) ||
      deckIndex < 0
    ) {
      await callTelegramApi(token, 'answerCallbackQuery', {
        callback_query_id: callbackQuery.id,
        text: lang === 'en' ? 'Invalid selection.' : 'Notoğri tanlov.',
      });
      return;
    }

    if (Number(callbackQuery.from?.id) !== ownerUserId) {
      await callTelegramApi(token, 'answerCallbackQuery', {
        callback_query_id: callbackQuery.id,
        show_alert: true,
        text:
          lang === 'en'
            ? 'Run /share to choose and share your own decks.'
            : 'Öz töplamlaringizni ulaşiş uçun /share buyruğini yuboring.',
      });
      return;
    }

    const decks = await getUserDecks(ownerUserId);
    const selectedDeck = decks[deckIndex];
    if (!selectedDeck) {
      await callTelegramApi(token, 'answerCallbackQuery', {
        callback_query_id: callbackQuery.id,
        show_alert: true,
        text:
          lang === 'en'
            ? 'Deck not found. Please open MasteryQuiz to sync your decks and try /share again.'
            : 'Töplam topilmadi. Iltimos, MasteryQuiz ilovasini oçib qayta /share yuboring.',
      });
      return;
    }

    await callTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
      text: lang === 'en' ? 'Creating share link...' : 'Ulaşiş havolasi yaratilmoqda...',
    });

    try {
      const shareId = await createShareIdForDeck(selectedDeck, apiBaseUrl);
      const sharedPayload = buildSharedDeckMessagePayload(selectedDeck, shareId, {
        isGroupChat,
        cleanAppUrl,
        botUsername,
        sharedByName: rawFirstName,
        lang,
      });

      if (typeof chatId === 'number' && typeof messageId === 'number') {
        const editRes = await callTelegramApi(token, 'editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          ...sharedPayload,
        });
        if (editRes?.ok) return;
        if (isGroupChat && isTelegramPermissionError(editRes)) {
          await sendGroupPermissionHelpDM(token, callbackQuery.from?.id, lang);
          return;
        }
      }

      if (typeof chatId === 'number') {
        await sendBotMessageSafe(
          token,
          { chat_id: chatId, ...sharedPayload },
          { isGroupChat, fromUserId: callbackQuery.from?.id, lang }
        );
      }
    } catch (err) {
      console.error('[Telegram Bot] Failed to share selected deck:', err?.message || err);
      await sendBotMessageSafe(
        token,
        {
          chat_id: chatId,
          text:
            lang === 'en'
              ? '⚠️ Could not create a share link right now. Please try again shortly.'
              : '⚠️ Hozirça ulaşiş havolasini yaratib bölmadi. Birozdan söng qayta urinib köring.',
        },
        { isGroupChat, fromUserId: callbackQuery.from?.id, lang }
      );
    }
    return;
  }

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
      const payload = buildSettingsMessagePayload(profile, cleanAppUrl, {
        isGroupChat,
        botUsername,
      });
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
        const payload = buildSettingsMessagePayload(profile, cleanAppUrl, {
          isGroupChat,
          botUsername,
        });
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
        userName: rawFirstName,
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
      await sendBotMessageSafe(
        token,
        {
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
                buildActionButton(
                  lang === 'en' ? '🚀 Open App & Start' : '🚀 Ilovani oçiş va boşlaş',
                  `goal_${goal}`,
                  { isGroupChat, cleanAppUrl, botUsername }
                ),
              ],
            ],
          },
        },
        { isGroupChat, fromUserId: callbackQuery.from?.id, lang }
      );
    }
    return;
  }

  if (data === 'start_test' || data === 'start_ai') {
    const targetParam = data === 'start_ai' ? 'ai_generator' : 'study';
    await callTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
    });
    if (typeof chatId === 'number') {
      await sendBotMessageSafe(
        token,
        {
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
                buildActionButton(
                  data === 'start_ai'
                    ? lang === 'en'
                      ? '🤖 AI Question Generator'
                      : '🤖 AI Savol Generatori'
                    : lang === 'en'
                      ? '📚 Start Study'
                      : '📚 Testni boşlaş',
                  targetParam,
                  { isGroupChat, cleanAppUrl, botUsername }
                ),
              ],
            ],
          },
        },
        { isGroupChat, fromUserId: callbackQuery.from?.id, lang }
      );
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
export async function handleTelegramMessage(token, appUrl, message, options = {}) {
  const messageText =
    typeof message?.text === 'string'
      ? message.text
      : typeof message?.caption === 'string'
        ? message.caption
        : '';
  if (!message || !messageText) return;

  const cleanAppUrl = normalizeAppUrl(appUrl);
  const botUsername = normalizeBotUsername(botState.username || process.env.TELEGRAM_BOT_USERNAME);
  const apiBaseUrl = resolveDefaultApiBaseUrl(cleanAppUrl, options?.apiBaseUrl);
  const chatId = message.chat.id;
  const chatType = message.chat?.type || 'private';
  const isGroupChat = isGroupChatType(chatType);
  const text = messageText.trim();
  if (!text) return;
  const isCommand = text.startsWith('/');
  const normalizedCommand = isCommand ? text.split(/[\s@]/)[0].toLowerCase() : '';

  // Never spam normal group chat conversation messages
  if (isGroupChat && !isCommand) {
    return;
  }

  if (!isGroupChat && typeof chatId === 'number') {
    markUserOnboardingEngaged(chatId);
  }

  let profile = null;
  try {
    profile = await ensureHabitProfileFromTelegramUser(message.from, chatId, chatType);
  } catch (err) {
    console.warn('[Telegram Bot] Failed to sync habit profile in message:', err?.message || err);
  }

  const lang = resolveBotLanguageFromCode(
    message.from?.language_code,
    profile?.languageCode || 'uz'
  );
  const rawFirstName =
    typeof message.from?.first_name === 'string' && message.from.first_name.trim()
      ? message.from.first_name.trim()
      : lang === 'en'
        ? 'Student'
        : 'Talaba';
  const userName = escapeHtml(rawFirstName);

  // If the user tapped "Custom Time (HH:MM)" in /settings and sent a time string (private chat)
  if (!isGroupChat && !isCommand && profile?.awaitingCustomTime) {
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

    const settingsPayload = buildSettingsMessagePayload(profile, cleanAppUrl, {
      isGroupChat: false,
      botUsername,
    });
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

  // Forward-to-Bot Draft Capture: save >100 char non-command text sent in private DM
  if (!isGroupChat && !isCommand && text.length > 100) {
    const senderUserId = Number(message.from?.id ?? chatId);
    if (Number.isSafeInteger(senderUserId) && senderUserId > 0) {
      try {
        await saveUserDraft(senderUserId, text);
        const draftDirectUrl = buildBotDirectMiniAppLink(botUsername, `draft_${senderUserId}`);
        await callTelegramApi(token, 'sendMessage', {
          chat_id: chatId,
          text:
            lang === 'en'
              ? `📝 <b>Study text saved as draft!</b> (${text.length} chars)\n\nTap below to generate AI questions from this text:`
              : `📝 <b>Öquv matni qoralama sifatida saqlandi!</b> (${text.length} belgi)\n\nUşbu matndan AI savollar yaratiş uçun quyidagi tugmani bosing:`,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: lang === 'en' ? '🤖 Generate AI Questions' : '🤖 AI savollar yaratiş',
                  url: draftDirectUrl,
                },
              ],
            ],
          },
        });
        return;
      } catch (err) {
        console.warn('[Telegram Bot] Failed to save DM draft:', err?.message || err);
      }
    }
  }

  if (normalizedCommand === '/share') {
    const senderUserId = Number(message.from?.id);
    let groupPerms = null;

    if (isGroupChat) {
      groupPerms = await checkGroupBotPermissions(token, chatId);
      if (!groupPerms.canSendMessages) {
        await sendGroupPermissionHelpDM(token, senderUserId, lang);
        return;
      }
    }

    const decks = Number.isSafeInteger(senderUserId) && senderUserId > 0
      ? await getUserDecks(senderUserId)
      : [];

    const shareableEntries = (Array.isArray(decks) ? decks : [])
      .map((deck, idx) => ({ deck, idx }))
      .filter(({ deck }) => Array.isArray(deck?.questions) && deck.questions.length > 0);

    if (shareableEntries.length === 0) {
      const emptyText =
        lang === 'en'
          ? `📭 <b>No shareable decks with questions found yet</b>\n\n` +
            `Please add questions to a quiz deck in MasteryQuiz first, then use /share again.`
          : `📭 <b>Savollari bor töplamlar hali topilmadi</b>\n\n` +
            `Avval MasteryQuiz ilovasida töplamga savollar qöşing, söngra /share buyruğini qayta yuboring.`;

      await sendBotMessageSafe(
        token,
        {
          chat_id: chatId,
          text: emptyText,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [
                buildActionButton(
                  lang === 'en' ? '📱 Open MasteryQuiz' : '📱 MasteryQuiz ilovasini oçiş',
                  null,
                  { botUsername }
                ),
              ],
            ],
          },
        },
        { isGroupChat, fromUserId: senderUserId, lang }
      );
      return;
    }

    if (shareableEntries.length === 1) {
      try {
        const singleDeck = shareableEntries[0].deck;
        const shareId = await createShareIdForDeck(singleDeck, apiBaseUrl);
        const sharedPayload = buildSharedDeckMessagePayload(singleDeck, shareId, {
          isGroupChat,
          cleanAppUrl,
          botUsername,
          sharedByName: rawFirstName,
          lang,
        });
        await sendBotMessageSafe(
          token,
          { chat_id: chatId, ...sharedPayload },
          { isGroupChat, fromUserId: senderUserId, lang }
        );
      } catch (err) {
        console.error('[Telegram Bot] Failed to share single deck:', err?.message || err);
        await sendBotMessageSafe(
          token,
          {
            chat_id: chatId,
            text:
              lang === 'en'
                ? '⚠️ Could not create a share link right now. Please try again shortly.'
                : '⚠️ Hozirça ulaşiş havolasini yaratib bölmadi. Birozdan söng qayta urinib köring.',
          },
          { isGroupChat, fromUserId: senderUserId, lang }
        );
      }
      return;
    }

    const visibleEntries = shareableEntries.slice(0, MAX_SHARE_PICKER_DECKS);
    const pickerRows = visibleEntries.map(({ deck, idx }) => [
      {
        text: `📚 ${truncateButtonLabel(deck.name, 32)} (${deck.questionCount})`,
        callback_data: `share_pick:${senderUserId}:${idx}`,
      },
    ]);

    const adminTip =
      isGroupChat && groupPerms && !groupPerms.isAdmin
        ? lang === 'en'
          ? '\n\n<i>💡 Please add me to the group and make me an admin if I cannot send messages.</i>'
          : '\n\n<i>💡 Agar men xabar yubora olmasam, iltimos meni guruhga qöşing va admin qiling.</i>'
        : '';

    const pickerText =
      lang === 'en'
        ? `📤 <b>Share a MasteryQuiz Deck</b>\n\n` +
          `<b>${userName}</b>, choose which deck to share:` +
          adminTip
        : `📤 <b>MasteryQuiz töplamini ulaşiş</b>\n\n` +
          `<b>${userName}</b>, qaysi test töplamini ulaşmoqçisiz?` +
          adminTip;

    await sendBotMessageSafe(
      token,
      {
        chat_id: chatId,
        text: pickerText,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: pickerRows,
        },
      },
      { isGroupChat, fromUserId: senderUserId, lang }
    );
    return;
  }

  if (normalizedCommand === '/start') {
    const parts = text.split(' ');
    const startParam = parts.length > 1 ? parts.slice(1).join(' ').trim() : null;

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
        buildActionButton(
          lang === 'en' ? '🔗 Open Shared Deck' : '🔗 Ulaşilgan töplamni oçiş',
          startParam,
          { isGroupChat, cleanAppUrl, botUsername }
        ),
      ]);
    }

    inlineKeyboard.push(
      [
        buildActionButton(
          lang === 'en' ? '🚀 Open MasteryQuiz' : '🚀 MasteryQuiz ilovasini oçiş',
          null,
          { botUsername }
        ),
      ],
      [
        buildActionButton(
          lang === 'en' ? '🤖 AI Question Generator' : '🤖 AI Savol Generatori',
          'ai_generator',
          { botUsername }
        ),
      ],
      [
        {
          text: lang === 'en' ? '⚙️ Daily Goal (5 min)' : '⚙️ Kunlik maqsad (5 daqiqa)',
          callback_data: 'set_goal',
        },
      ]
    );

    await sendBotMessageSafe(
      token,
      {
        chat_id: chatId,
        text: welcomeMsg,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: inlineKeyboard,
        },
      },
      { isGroupChat, fromUserId: message.from?.id, lang }
    );

    if (!isGroupChat && !startParam && typeof chatId === 'number' && !process.env.VERCEL) {
      scheduleOnboardingNudge(token, botUsername, chatId, lang);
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
    await sendBotMessageSafe(
      token,
      { chat_id: chatId, ...reviewPayload },
      { isGroupChat, fromUserId: message.from?.id, lang }
    );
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
      cleanAppUrl,
      { isGroupChat, botUsername }
    );
    await sendBotMessageSafe(
      token,
      { chat_id: chatId, ...settingsPayload },
      { isGroupChat, fromUserId: message.from?.id, lang }
    );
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

    await sendBotMessageSafe(
      token,
      {
        chat_id: chatId,
        text: quizMsg,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              buildActionButton(
                lang === 'en' ? '⚡ Start Quiz' : '⚡ Testni boşlaş',
                'study',
                { isGroupChat, cleanAppUrl, botUsername }
              ),
            ],
          ],
        },
      },
      { isGroupChat, fromUserId: message.from?.id, lang }
    );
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

    await sendBotMessageSafe(
      token,
      {
        chat_id: chatId,
        text: packsMsg,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              buildActionButton(
                lang === 'en' ? '📂 Open My Decks' : '📂 Töplamlarni köriş',
                'study',
                { isGroupChat, cleanAppUrl, botUsername }
              ),
            ],
          ],
        },
      },
      { isGroupChat, fromUserId: message.from?.id, lang }
    );
    return;
  }

  if (normalizedCommand === '/help') {
    const helpMsg =
      lang === 'en'
        ? `ℹ️ <b>MasteryQuiz Guide</b>\n\n` +
          `<b>1. How does the Leitner system work?</b>\n` +
          `Correct answers move a card up to the next box with longer intervals. Wrong answers reset it back to Box 1.\n\n` +
          `<b>2. Daily Habit Reminders & Group Sharing</b>\n` +
          `Use /review to check cards due today, /settings for reminders, and /share in any chat or group to share a quiz deck.\n\n` +
          `<b>3. Commands:</b>\n` +
          `/start - Open main menu & Mini App\n` +
          `/share - Share a quiz deck in this chat or group\n` +
          `/review - Check cards due today\n` +
          `/settings - Configure daily reminders\n` +
          `/quiz - Quick practice session\n` +
          `/packs - Open your quiz decks\n` +
          `/help - Show this guide`
        : `ℹ️ <b>MasteryQuiz Qöllanma</b>\n\n` +
          `<b>1. Leitner usuli qanday işlaydi?</b>\n` +
          `Savolga töğri javob bersangiz keyingi qutiga ötadi. Xato qilsangiz — yana 1-qutiga qaytadi.\n\n` +
          `<b>2. Eslatmalar va guruhda ulaşiş</b>\n` +
          `Bugun takrorlaş kerak bölgan kartalarni köriş uçun /review, eslatmalarni sozlaş uçun /settings, guruhga test ulaşiş uçun /share buyruğini yuboring.\n\n` +
          `<b>3. Bot buyruqlari:</b>\n` +
          `/start - Boş menyu va ilovani oçiş\n` +
          `/share - Test töplamini guruhga yoki döstlarga ulaşiş\n` +
          `/review - Bugungi takrorlaş kartalari\n` +
          `/settings - Kunlik eslatma sozlamalari\n` +
          `/quiz - Tezkor test topşiriş\n` +
          `/packs - Mavjud töplamlar\n` +
          `/help - Qöllanma`;

    await sendBotMessageSafe(
      token,
      {
        chat_id: chatId,
        text: helpMsg,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              buildActionButton(
                lang === 'en' ? '📱 Open Full Guide' : '📱 Ilovada töliq qöllanmani oçiş',
                'study',
                { isGroupChat, cleanAppUrl, botUsername }
              ),
            ],
          ],
        },
      },
      { isGroupChat, fromUserId: message.from?.id, lang }
    );
    return;
  }

  await callTelegramApi(token, 'sendMessage', {
    chat_id: chatId,
    text:
      lang === 'en'
        ? 'Hi! Tap below to launch MasteryQuiz, or send /share, /review, and /settings:'
        : 'Salom! MasteryQuiz ilovasini işga tuşiriş uçun tugmani bosing yoki /share, /review va /settings buyruqlaridan foydalaning:',
    reply_markup: {
      inline_keyboard: [
        [
          buildActionButton(
            lang === 'en' ? '🚀 Open MasteryQuiz' : '🚀 MasteryQuiz ilovasi',
            'study',
            { isGroupChat, cleanAppUrl, botUsername }
          ),
        ],
      ],
    },
  });
}

async function handleMyChatMemberUpdate(token, appUrl, myChatMember) {
  if (!myChatMember?.chat || !myChatMember?.new_chat_member) return;
  const chatType = myChatMember.chat.type;
  if (!isGroupChatType(chatType)) return;

  const newStatus = myChatMember.new_chat_member.status;
  const oldStatus = myChatMember.old_chat_member?.status;
  const fromUserId = myChatMember.from?.id;
  const lang = resolveBotLanguageFromCode(myChatMember.from?.language_code, 'uz');
  const cleanAppUrl = normalizeAppUrl(appUrl);
  const botUsername = normalizeBotUsername(botState.username || process.env.TELEGRAM_BOT_USERNAME);

  const justJoined =
    (oldStatus === 'left' || oldStatus === 'kicked' || !oldStatus) &&
    (newStatus === 'member' || newStatus === 'restricted' || newStatus === 'administrator');

  if (!justJoined) return;

  if (newStatus === 'restricted' && myChatMember.new_chat_member.can_send_messages === false) {
    await sendGroupPermissionHelpDM(token, fromUserId, lang);
    return;
  }

  if (newStatus === 'member') {
    const groupRes = await callTelegramApi(
      token,
      'sendMessage',
      {
        chat_id: myChatMember.chat.id,
        text:
          lang === 'en'
            ? `👋 Hi everyone! Use /share to post any MasteryQuiz deck in this group.\n\n` +
              `Please add me to the group and make me an admin if I cannot send messages.`
            : `👋 Hammaga salom! Bu guruhda MasteryQuiz testlarini ulaşiş uçun /share buyruğini yuboring.\n\n` +
              `Please add me to the group and make me an admin if I cannot send messages.`,
        reply_markup: {
          inline_keyboard: [
            [
              buildActionButton(
                lang === 'en' ? '📚 Open MasteryQuiz' : '📚 MasteryQuiz ilovasini oçiş',
                'study',
                { isGroupChat: true, cleanAppUrl, botUsername }
              ),
            ],
          ],
        },
      },
      6000,
      { quiet: true }
    );

    if (isTelegramPermissionError(groupRes)) {
      await sendGroupPermissionHelpDM(token, fromUserId, lang);
    }
  }
}

function normalizeInlineSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/o['ʻ‘’`ʼ]/g, 'o')
    .replace(/g['ʻ‘’`ʼ]/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ğ/g, 'g')
    .replace(/ş/g, 'sh')
    .replace(/ç/g, 'ch')
    .replace(/['ʻ‘’`ʼ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeInlineArticleId(candidateId, fallbackSeed, usedIds) {
  let base = String(candidateId || '')
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '');
  if (!base) {
    base = `dk_${crypto
      .createHash('sha256')
      .update(String(fallbackSeed || Math.random()))
      .digest('base64url')
      .slice(0, 12)}`;
  }

  let candidate = base.slice(0, 64);
  while (Buffer.byteLength(candidate, 'utf8') > 64) {
    candidate = candidate.slice(0, -1);
  }
  if (!candidate) {
    candidate = 'dk_item';
  }

  let suffix = 1;
  while (usedIds.has(candidate)) {
    const tag = `_${suffix++}`;
    const maxPrefixLen = Math.max(1, 64 - Buffer.byteLength(tag, 'utf8'));
    candidate = `${base.slice(0, maxPrefixLen)}${tag}`;
  }
  usedIds.add(candidate);
  return candidate;
}

/**
 * Handle incoming inline_query updates (@MasteryQuizBot <query>)
 */
export async function handleTelegramInlineQuery(token, appUrl, inlineQuery) {
  if (!inlineQuery || !inlineQuery.id) return;
  const startedAtMs = Date.now();

  const senderUserId = Number(inlineQuery.from?.id);
  const botUsername = normalizeBotUsername(botState.username || process.env.TELEGRAM_BOT_USERNAME);
  const lang = resolveBotLanguageFromCode(inlineQuery.from?.language_code, 'uz');
  const rawFirstName =
    typeof inlineQuery.from?.first_name === 'string' && inlineQuery.from.first_name.trim()
      ? inlineQuery.from.first_name.trim()
      : lang === 'en'
        ? 'Student'
        : 'Talaba';

  const rawQuery = typeof inlineQuery.query === 'string' ? inlineQuery.query.trim() : '';
  const normalizedQuery = normalizeInlineSearchText(rawQuery);
  const queryTokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];

  let decks = [];
  if (Number.isSafeInteger(senderUserId) && senderUserId > 0) {
    try {
      decks = await getUserDecks(senderUserId);
    } catch (err) {
      console.warn('[Telegram Bot] Failed to fetch user decks for inline_query:', err?.message || err);
    }
  }

  let matchedDecks = (Array.isArray(decks) ? [...decks] : []).sort((a, b) => {
    const aTs = Number(a?.lastStudied ?? a?.sharedAt ?? a?.createdAt ?? 0) || 0;
    const bTs = Number(b?.lastStudied ?? b?.sharedAt ?? b?.createdAt ?? 0) || 0;
    return bTs - aTs;
  });

  if (normalizedQuery && matchedDecks.length > 0) {
    const scored = [];
    for (let idx = 0; idx < matchedDecks.length; idx++) {
      const deck = matchedDecks[idx];
      const name = typeof deck?.name === 'string' && deck.name.trim()
        ? deck.name
        : typeof deck?.title === 'string'
          ? deck.title
          : '';
      const normalizedName = normalizeInlineSearchText(name);
      const tokenMatch =
        queryTokens.length > 0 && queryTokens.every((tokenPart) => normalizedName.includes(tokenPart));
      const topicMatch =
        Array.isArray(deck?.questions) &&
        deck.questions.some(
          (q) =>
            typeof q?.topic === 'string' &&
            normalizeInlineSearchText(q.topic).includes(normalizedQuery)
        );

      if (normalizedName.startsWith(normalizedQuery)) {
        scored.push({ deck, rank: 0, idx });
      } else if (normalizedName.includes(normalizedQuery)) {
        scored.push({ deck, rank: 1, idx });
      } else if (tokenMatch) {
        scored.push({ deck, rank: 2, idx });
      } else if (topicMatch) {
        scored.push({ deck, rank: 3, idx });
      }
    }
    scored.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx));
    matchedDecks = scored.map((entry) => entry.deck);
  }

  const parsedOffset = Number.parseInt(String(inlineQuery.offset || '0'), 10);
  const offsetNum = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;
  const pageDecks = matchedDecks.slice(offsetNum, offsetNum + MAX_INLINE_RESULTS);
  const nextOffset =
    offsetNum + MAX_INLINE_RESULTS < matchedDecks.length
      ? String(offsetNum + MAX_INLINE_RESULTS)
      : '';

  const usedIds = new Set();
  const remainingTimeMs = Math.max(1500, 6500 - (Date.now() - startedAtMs));

  const results = (
    await Promise.all(
      pageDecks.map(async (deck, pageIndex) => {
        try {
          const deckName = String(deck?.name || deck?.title || '').trim().slice(0, 160);
          const existingShareId =
            typeof deck?.shareId === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(deck.shareId.trim())
              ? deck.shareId.trim()
              : null;

          if (Array.isArray(deck?.questions) && deck.questions.length > 0 && remainingTimeMs > 1800) {
            try {
              const ensured = await Promise.race([
                ensureInlineSharedDeck(senderUserId, deck),
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error('INLINE_SHARE_TIMEOUT')), remainingTimeMs)
                ),
              ]);
              const shareId = ensured.shareId;
              const cleanDeck = ensured.deck;
              const shareDirectUrl = buildBotDirectMiniAppLink(botUsername, `share_${shareId}`);
              const sharedPayload = buildSharedDeckMessagePayload(cleanDeck, shareId, {
                botUsername,
                sharedByName: rawFirstName,
                lang,
              });
              const questionCount =
                Number(cleanDeck.questionCount) ||
                (Array.isArray(cleanDeck.questions) ? cleanDeck.questions.length : 0);

              const articleId = normalizeInlineArticleId(
                shareId,
                `${senderUserId}:${deckName}:${offsetNum + pageIndex}`,
                usedIds
              );

              return {
                type: 'article',
                id: articleId,
                title: truncateButtonLabel(cleanDeck.name || deckName || 'Quiz Deck', 80),
                description:
                  lang === 'en'
                    ? `${questionCount} questions • Tap to share this test`
                    : `${questionCount} ta savol • Testni ulaşiş uçun bosing`,
                input_message_content: {
                  message_text: sharedPayload.text,
                  parse_mode: 'HTML',
                },
                reply_markup: {
                  inline_keyboard: [
                    [
                      {
                        text: lang === 'en' ? '📚 Open Test' : '📚 Testni oçiş',
                        url: shareDirectUrl,
                      },
                    ],
                  ],
                },
              };
            } catch (shareErr) {
              console.warn(
                '[Telegram Bot] Falling back to lightweight inline article:',
                shareErr?.message || shareErr
              );
            }
          }

          if (!deckName) return null;
          const cleanDeckId = String(deck?.id || '')
            .trim()
            .replace(/[^A-Za-z0-9_-]/g, '')
            .slice(0, 58);
          const fallbackHash = crypto
            .createHash('sha256')
            .update(`${senderUserId}:${cleanDeckId || deckName}:${offsetNum + pageIndex}`)
            .digest('base64url')
            .slice(0, 12);
          const articleId = normalizeInlineArticleId(
            existingShareId || (cleanDeckId ? `dk_${cleanDeckId}` : `dk_${fallbackHash}`),
            `${senderUserId}:${deckName}:${offsetNum + pageIndex}`,
            usedIds
          );
          const startTarget = existingShareId
            ? `share_${existingShareId}`
            : cleanDeckId
              ? `deck_${cleanDeckId}`
              : 'study';
          const directUrl = buildBotDirectMiniAppLink(botUsername, startTarget);
          const questionCount = Math.max(
            0,
            Number(deck?.questionCount) || (Array.isArray(deck?.questions) ? deck.questions.length : 0)
          );
          const safeDeckName = escapeHtml(deckName);
          const safeSender = escapeHtml(rawFirstName);

          const messageText =
            lang === 'en'
              ? `🎓 <b>MasteryQuiz — Quiz Deck</b>\n\n` +
                `📘 <b>${safeDeckName}</b>\n` +
                `📝 Questions: <b>${questionCount}</b>\n` +
                `👤 Shared by: <b>${safeSender}</b>\n\n` +
                `Tap below to open this deck in MasteryQuiz:`
              : `🎓 <b>MasteryQuiz — Test töplami</b>\n\n` +
                `📘 <b>${safeDeckName}</b>\n` +
                `📝 Savollar soni: <b>${questionCount} ta</b>\n` +
                `👤 Ulaşdi: <b>${safeSender}</b>\n\n` +
                `Töplamni MasteryQuiz ilovasida oçiş uçun quyidagi tugmani bosing:`;

          return {
            type: 'article',
            id: articleId,
            title: truncateButtonLabel(deckName, 80),
            description:
              lang === 'en'
                ? `${questionCount} questions • Tap to open in MasteryQuiz`
                : `${questionCount} ta savol • MasteryQuiz'da oçiş uçun bosing`,
            input_message_content: {
              message_text: messageText,
              parse_mode: 'HTML',
            },
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: lang === 'en' ? '📚 Open Test' : '📚 Testni oçiş',
                    url: directUrl,
                  },
                ],
              ],
            },
          };
        } catch (err) {
          console.warn('[Telegram Bot] Skipping inline deck result:', err?.message || err);
          return null;
        }
      })
    )
  ).filter(Boolean);

  const emptyButtonText =
    decks.length === 0
      ? lang === 'en'
        ? '📱 Open MasteryQuiz to sync decks'
        : '📱 Töplamlarni sinxronlaş uçun oçing'
      : lang === 'en'
        ? '📱 Open MasteryQuiz'
        : '📱 MasteryQuiz ilovasini oçing';

  const answerPayload = {
    inline_query_id: inlineQuery.id,
    results,
    cache_time: INLINE_CACHE_TIME_SECONDS,
    is_personal: true,
    ...(nextOffset ? { next_offset: nextOffset } : {}),
    ...(results.length === 0
      ? {
          button: {
            text: emptyButtonText,
            start_parameter: 'sync',
          },
        }
      : {}),
  };

  const answerRes = await callTelegramApi(token, 'answerInlineQuery', answerPayload, 7500);
  if (!answerRes?.ok) {
    console.error(
      '[Telegram Bot] answerInlineQuery error response:',
      JSON.stringify({
        inlineQueryId: inlineQuery.id,
        senderUserId,
        query: rawQuery,
        decksCount: Array.isArray(decks) ? decks.length : 0,
        resultsCount: results.length,
        elapsedMs: Date.now() - startedAtMs,
        response: answerRes,
      })
    );
  }
}

/**
 * Unified Telegram Update dispatcher (used by both webhook and long polling)
 */
export async function handleTelegramUpdate(token, appUrl, update, options = {}) {
  if (!update || typeof update !== 'object') return;
  if (update.inline_query) {
    await handleTelegramInlineQuery(token, appUrl, update.inline_query);
    return;
  }
  if (update.my_chat_member) {
    await handleMyChatMemberUpdate(token, appUrl, update.my_chat_member);
    return;
  }
  if (update.callback_query) {
    await handleTelegramCallbackQuery(token, appUrl, update.callback_query, options);
    return;
  }
  if (update.message) {
    await handleTelegramMessage(token, appUrl, update.message, options);
  }
}

async function startLongPolling(token, appUrl) {
  console.log('[Telegram Bot] Starting update long-polling worker...');
  const localApiBaseUrl = !process.env.VERCEL ? 'http://127.0.0.1:3000' : appUrl;

  const poll = async () => {
    if (!pollingActive) return;
    try {
      const res = await callTelegramApi(
        token,
        'getUpdates',
        {
          offset: lastUpdateId + 1,
          timeout: 20,
          allowed_updates: [...ALLOWED_WEBHOOK_UPDATES, 'my_chat_member'],
        },
        25000
      );

      if (res.ok && Array.isArray(res.result)) {
        for (const update of res.result) {
          lastUpdateId = update.update_id;
          await handleTelegramUpdate(token, appUrl, update, { apiBaseUrl: localApiBaseUrl });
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
