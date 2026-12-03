/**
 * Telegram Bot & Mini App Server Engine (Shared ESM module for Vercel & Express)
 * Lightweight, zero-dependency Telegram Bot API client using native Node.js fetch
 */

const BOT_TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{20,}$/;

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
    .replace(/^bot(?=\d+:)/i, '')
    .trim();
}

export function resolveTelegramBotToken() {
  const primary = normalizeBotToken(process.env.TELEGRAM_BOT_TOKEN);
  const fallback = normalizeBotToken(process.env.BOT_TOKEN);
  if (primary && BOT_TOKEN_PATTERN.test(primary)) return primary;
  if (fallback && BOT_TOKEN_PATTERN.test(fallback)) return fallback;
  return primary || fallback;
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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
export async function callTelegramApi(token, method, payload, timeoutMs = 8000) {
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
      if (!parsed?.ok) {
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
    console.warn(`[Telegram Bot] API ${method} network/timeout error:`, err?.message || err);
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
  const token = resolveTelegramBotToken();
  const envUsername = normalizeBotUsername(process.env.TELEGRAM_BOT_USERNAME);
  const appUrl = normalizeAppUrl(process.env.APP_URL);

  botState.appUrl = appUrl;
  botState.username = envUsername;

  if (!token) {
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

  if (!BOT_TOKEN_PATTERN.test(token)) {
    console.warn(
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
    const meRes = await callTelegramApi(token, 'getMe');

    if (!meRes.ok) {
      const reason = meRes.description || 'Unauthorized';
      console.warn(
        `[Telegram Bot] Telegram rejected the configured bot token (${reason}). Verify TELEGRAM_BOT_TOKEN / BOT_TOKEN in @BotFather.`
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
          { command: 'quiz', description: 'Tezkor sinov va test maşqi' },
          { command: 'packs', description: "Mavjud fanlar töplamlari röyxati" },
          { command: 'help', description: "Qöllanma va Leitner tizimi" },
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

function scheduleOnboardingNudge(token, appUrl, chatId) {
  markUserOnboardingEngaged(chatId);

  const studyUrl = buildMiniAppStartUrl(appUrl, 'study');
  const timer = setTimeout(async () => {
    pendingOnboardingNudges.delete(chatId);
    try {
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text: "Hali öylanmoqdami? Unda oddiy testdan boşlang!",
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '📚 Oddiy testni boşlaş',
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
 * Handle incoming callback_query updates from Telegram inline keyboards
 */
export async function handleTelegramCallbackQuery(token, appUrl, callbackQuery) {
  if (!callbackQuery || !callbackQuery.id) return;

  const data = typeof callbackQuery.data === 'string' ? callbackQuery.data.trim() : '';
  const chatId = callbackQuery.message?.chat?.id ?? callbackQuery.from?.id;
  const userId = callbackQuery.from?.id ?? chatId;
  const userName = escapeHtml(callbackQuery.from?.first_name || 'Talaba');

  if (typeof chatId === 'number') {
    markUserOnboardingEngaged(chatId);
  }

  if (data === 'set_goal') {
    await callTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
    });

    if (typeof chatId === 'number') {
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text: 'Kuniga neçta savol işlaşni xohlaysiz? Kiçikdan boşlang!',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '10 ta', callback_data: 'goal_10' },
              { text: '20 ta', callback_data: 'goal_20' },
              { text: '30 ta', callback_data: 'goal_30' },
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
        userName: callbackQuery.from?.first_name || 'Talaba',
      });
      console.log(`[Telegram Bot] Saved daily goal for user ${userId}: ${goal} questions/day`);
    }

    await callTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
      text: `✅ Kunlik maqsad: ${goal} ta savol!`,
    });

    if (typeof chatId === 'number') {
      const goalAppUrl = buildMiniAppStartUrl(appUrl, `goal_${goal}`);
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text:
          `✅ Ajoyib tanlov, <b>${userName}</b>!\n\n` +
          `Kunlik maqsadingiz <b>${goal} ta savol</b> etib belgilandi. Bugungi ilk 5 daqiqalik maşqni hoziroq boşlang:`,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '🚀 Ilovani oçiş va boşlaş',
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
    const targetUrl = buildMiniAppStartUrl(appUrl, targetParam);
    await callTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
    });
    if (typeof chatId === 'number') {
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text:
          data === 'start_ai'
            ? '🤖 AI Savol Generatorini oçiş uçun tugmani bosing:'
            : '📚 Test maşqini boşlaş uçun tugmani bosing:',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: data === 'start_ai' ? '🤖 AI Savol Generatori' : '📚 Testni boşlaş',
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
  const chatId = message.chat.id;
  const text = message.text.trim();
  const userName = escapeHtml(message.from?.first_name || 'Talaba');

  if (typeof chatId === 'number') {
    markUserOnboardingEngaged(chatId);
  }

  if (text.startsWith('/start')) {
    const parts = text.split(' ');
    const startParam = parts.length > 1 ? parts.slice(1).join(' ').trim() : null;

    const studyWebAppUrl = buildMiniAppStartUrl(cleanAppUrl, 'study');
    const aiWebAppUrl = buildMiniAppStartUrl(cleanAppUrl, 'ai_generator');

    const welcomeMsg =
      `Assalomu alaykum, <b>${userName}</b>! 👋\n\n` +
      `🎓 <b>MasteryQuiz</b> — talabalar uçun aqlli test va imtihon platformasi:\n\n` +
      `• 📝 <b>HEMIS imtihon simulyatsiyasi</b> — real vaqt nazorati va baholaş mezonlari\n` +
      `• 🧠 <b>Leitner 3-quti tizimi</b> — xato savollarni 100% özlaştirgunça takrorlaş\n` +
      `• 🤖 <b>AI Savol Generatori</b> — matn yoki konspektdan soniyalar içida test tuziş\n\n` +
      `👇 Qayerdan boşlaymiz?`;

    const inlineKeyboard = [];
    if (startParam) {
      inlineKeyboard.push([
        {
          text: '🔗 Ulaşilgan töplamni oçiş',
          web_app: { url: buildMiniAppStartUrl(cleanAppUrl, startParam) },
        },
      ]);
    }

    inlineKeyboard.push(
      [
        {
          text: '📚 Testni boşlaş',
          web_app: { url: studyWebAppUrl },
        },
      ],
      [
        {
          text: '🤖 AI Savol Generatori',
          web_app: { url: aiWebAppUrl },
        },
      ],
      [
        {
          text: '⚙️ Kunlik maqsad (5 daqiqa)',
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
      scheduleOnboardingNudge(token, cleanAppUrl, chatId);
    }
    return;
  }

  if (text.startsWith('/quiz')) {
    const quizMsg =
      `⚡ <b>Tezkor Sinov Rejimi</b>\n\n` +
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
              text: '⚡ Testni boşlaş',
              web_app: { url: buildMiniAppStartUrl(cleanAppUrl, 'study') },
            },
          ],
        ],
      },
    });
    return;
  }

  if (text.startsWith('/packs')) {
    const packsMsg =
      `📚 <b>Test Töplamlari</b>\n\n` +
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
              text: '📂 Töplamlarni köriş',
              web_app: { url: buildMiniAppStartUrl(cleanAppUrl, 'study') },
            },
          ],
        ],
      },
    });
    return;
  }

  if (text.startsWith('/help')) {
    const helpMsg =
      `ℹ️ <b>MasteryQuiz Qöllanma</b>\n\n` +
      `<b>1. Leitner usuli qanday işlaydi?</b>\n` +
      `Savolga töğri javob bersangiz keyingi qutiga ötadi. Xato qilsangiz — yana 1-qutiga qaytadi.\n\n` +
      `<b>2. Guruhda qanday işlatiladi?</b>\n` +
      `Botni talabalar guruhiga qöşing va döstlaringiz bilan test natijalarini ulaşing.\n\n` +
      `<b>3. Bot buyruqlari:</b>\n` +
      `/start - Boş menyu va ilovani oçiş\n` +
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
              text: '📱 Ilovada töliq qöllanmani oçiş',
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
    text: 'Salom! MasteryQuiz ilovasini işga tuşiriş uçun quyidagi tugmani bosing:',
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: '🚀 MasteryQuiz ilovasi',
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
