/**
 * Telegram Bot & Mini App Server Engine
 * Lightweight, zero-dependency Telegram Bot API client using native Node.js fetch
 */

export interface BotState {
  configured: boolean;
  active: boolean;
  username: string;
  botName: string | null;
  appUrl: string;
  error?: string | null;
}

const BOT_TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{20,}$/;

export function normalizeBotUsername(raw?: string): string {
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

export function normalizeAppUrl(raw?: string): string {
  const cleaned = (raw || 'https://mastery-quiz-three.vercel.app')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\/+$/, '');
  return cleaned || 'https://mastery-quiz-three.vercel.app';
}

export function normalizeBotToken(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^bot(?=\d+:)/i, '')
    .trim();
}

export function resolveTelegramBotToken(): string {
  const primary = normalizeBotToken(process.env.TELEGRAM_BOT_TOKEN);
  const fallback = normalizeBotToken(process.env.BOT_TOKEN);
  if (primary && BOT_TOKEN_PATTERN.test(primary)) return primary;
  if (fallback && BOT_TOKEN_PATTERN.test(fallback)) return fallback;
  return primary || fallback;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

let botState: BotState = {
  configured: false,
  active: false,
  username: normalizeBotUsername(process.env.TELEGRAM_BOT_USERNAME),
  botName: null,
  appUrl: normalizeAppUrl(process.env.APP_URL),
  error: null
};

let pollingActive = false;
let lastUpdateId = 0;

/**
 * Make an HTTP request to Telegram Bot API
 */
async function callTelegramApi(token: string, method: string, payload?: Record<string, any>) {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload ? JSON.stringify(payload) : undefined
  });
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { ok: false, error_code: response.status, description: text || `HTTP ${response.status}` };
  }
}

/**
 * Initialize and verify Telegram Bot
 */
export async function initTelegramBot(): Promise<BotState> {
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
      error: 'TELEGRAM_BOT_TOKEN is not configured'
    };
    return botState;
  }

  if (!BOT_TOKEN_PATTERN.test(token)) {
    console.warn('[Telegram Bot] Configured bot token does not match BotFather format (<id>:<secret>). Bot engine in standby.');
    botState = {
      configured: true,
      active: false,
      username: envUsername,
      botName: null,
      appUrl,
      error: 'Invalid BotFather token format'
    };
    return botState;
  }

  try {
    console.log('[Telegram Bot] Connecting to Telegram Bot API...');
    const meRes = await callTelegramApi(token, 'getMe');

    if (!meRes.ok) {
      const reason = meRes.description || 'Unauthorized';
      console.warn(`[Telegram Bot] Telegram rejected the configured bot token (${reason}). Verify TELEGRAM_BOT_TOKEN / BOT_TOKEN in @BotFather.`);
      botState = {
        configured: true,
        active: false,
        username: envUsername,
        botName: null,
        appUrl,
        error: reason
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
      error: null
    };

    // 1. Configure Telegram Chat Menu Button (Persistent WebApp Menu Button)
    try {
      const menuRes = await callTelegramApi(token, 'setChatMenuButton', {
        menu_button: {
          type: 'web_app',
          text: '📱 MasteryQuiz',
          web_app: {
            url: appUrl
          }
        }
      });
      if (menuRes.ok) {
        console.log(`[Telegram Bot] Configured native WebApp menu button pointing to ${appUrl}`);
      }
    } catch (e) {
      console.warn('[Telegram Bot] Could not set chat menu button:', e);
    }

    // 2. Set Bot Commands
    try {
      await callTelegramApi(token, 'setMyCommands', {
        commands: [
          { command: 'start', description: "MasteryQuiz Mini App'ni ishga tushirish" },
          { command: 'quiz', description: "Tezkor sinov va test mashqi" },
          { command: 'packs', description: "Mavjud fanlar to'plamlari ro'yxati" },
          { command: 'help', description: "Qo'llanma va Leitner tizimi" }
        ]
      });
      console.log('[Telegram Bot] Bot command list registered.');
    } catch (e) {
      console.warn('[Telegram Bot] Could not set bot commands:', e);
    }

    // 3. Start Polling for updates if not already polling
    if (!pollingActive) {
      pollingActive = true;
      startLongPolling(token, appUrl);
    }

    return botState;
  } catch (err: any) {
    console.warn('[Telegram Bot] Unexpected initialization error:', err?.message || err);
    botState = {
      configured: true,
      active: false,
      username: envUsername,
      botName: null,
      appUrl,
      error: err?.message || 'Connection failed'
    };
    return botState;
  }
}

/**
 * Handle incoming updates from Telegram
 */
export async function handleTelegramMessage(token: string, appUrl: string, message: any) {
  if (!message || !message.text) return;

  const cleanAppUrl = normalizeAppUrl(appUrl);
  const chatId = message.chat.id;
  const text = message.text.trim();
  const userName = escapeHtml(message.from?.first_name || 'Talaba');

  if (text.startsWith('/start')) {
    const parts = text.split(' ');
    const startParam = parts.length > 1 ? parts[1] : null;

    let deepLinkUrl = cleanAppUrl;
    if (startParam) {
      deepLinkUrl = `${cleanAppUrl}/exam?startapp=${encodeURIComponent(startParam)}#/packs`;
    }

    const welcomeMsg = `Assalomu alaykum, <b>${userName}</b>!\n\n` +
      `🎓 <b>MasteryQuiz</b> — Oliy ta'lim talabalari va o'quvchilar uchun 100% bepul test hamda imtihon simulyatori.\n\n` +
      `🧠 <b>Imkoniyatlar:</b>\n` +
      `• Leitner 3-quti tizimi (savollarni 100% eslab qolish)\n` +
      `• Rasmiy HEMIS imtihoni formati (25 savol / 25 daqiqa)\n` +
      `• Guruhlarda do'stlar bilan bellashish\n` +
      `• To'liq oflayn ishlash va bulutli sinxronizatsiya\n\n` +
      `👇 O'qishni boshlash uchun quyidagi tugmani bosing:`;

    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text: welcomeMsg,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '🚀 MasteryQuiz ilovasini ochish',
              web_app: { url: deepLinkUrl }
            }
          ],
          [
            {
              text: '📚 To\'plamlar',
              web_app: { url: `${cleanAppUrl}#/packs` }
            },
            {
              text: '📝 HEMIS Sinov',
              web_app: { url: `${cleanAppUrl}#/exam` }
            }
          ],
          [
            {
              text: '👥 Guruhga qo\'shish',
              url: `https://t.me/${botState.username || 'MasteryQuizBot'}?startgroup=true`
            }
          ]
        ]
      }
    });
    return;
  }

  if (text.startsWith('/quiz')) {
    const quizMsg = `⚡ <b>Tezkor Sinov Rejimi</b>\n\n` +
      `Bilimingizni sinashga tayyormisiz? Istalgan to'plamdan tezkor test topshirishingiz mumkin.\n\n` +
      `Taymer va savollar sonini sozlashingiz mumkin.`;

    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text: quizMsg,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '⚡ Testni boshlash',
              web_app: { url: `${cleanAppUrl}#/packs` }
            }
          ]
        ]
      }
    });
    return;
  }

  if (text.startsWith('/packs')) {
    const packsMsg = `📚 <b>Test To'plamlari</b>\n\n` +
      `Siz o'z fanlaringiz testlarini kiritishingiz yoki AI generatori orqali yangi to'plamlar tuzishingiz mumkin.\n\n` +
      `Barcha to'plamlaringiz avtomatik saqlanadi.`;

    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text: packsMsg,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '📂 To\'plamlarni ko\'rish',
              web_app: { url: `${cleanAppUrl}#/packs` }
            }
          ]
        ]
      }
    });
    return;
  }

  if (text.startsWith('/help')) {
    const helpMsg = `ℹ️ <b>MasteryQuiz Qo'llanma</b>\n\n` +
      `<b>1. Leitner usuli qanday ishlaydi?</b>\n` +
      `Savolga to'g'ri javob bersangiz keyingi qutiga o'tadi. Xato qilsangiz — yana 1-qutiga qaytadi.\n\n` +
      `<b>2. Guruhda qanday ishlatiladi?</b>\n` +
      `Botni talabalar guruhiga qo'shing va do'stlaringiz bilan test natijalarini ulashing.\n\n` +
      `<b>3. Bot buyruqlari:</b>\n` +
      `/start - Bosh menyu va ilovani ochish\n` +
      `/quiz - Tezkor test topshirish\n` +
      `/packs - Mavjud to'plamlar\n` +
      `/help - Qo'llanma`;

    await callTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text: helpMsg,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '📱 Ilovada to\'liq qo\'llanmani ochish',
              web_app: { url: cleanAppUrl }
            }
          ]
        ]
      }
    });
    return;
  }

  // Default fallback
  await callTelegramApi(token, 'sendMessage', {
    chat_id: chatId,
    text: `Salom! MasteryQuiz ilovasini ishga tushirish uchun quyidagi tugmani bosing:`,
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: '🚀 MasteryQuiz ilovasi',
            web_app: { url: cleanAppUrl }
          }
        ]
      ]
    }
  });
}

/**
 * Long-polling worker for local/dev updates
 */
async function startLongPolling(token: string, appUrl: string) {
  console.log('[Telegram Bot] Starting update long-polling worker...');

  const poll = async () => {
    if (!pollingActive) return;
    try {
      const res = await callTelegramApi(token, 'getUpdates', {
        offset: lastUpdateId + 1,
        timeout: 20
      });

      if (res.ok && Array.isArray(res.result)) {
        for (const update of res.result) {
          lastUpdateId = update.update_id;
          if (update.message) {
            await handleTelegramMessage(token, appUrl, update.message);
          }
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
          console.warn('[Telegram Bot] Polling conflict (another instance or webhook is active). Retrying in 10s...');
          await new Promise(r => setTimeout(r, 10000));
        } else {
          await new Promise(r => setTimeout(r, 3000));
        }
      }
    } catch {
      // Ignore network aborts or transient errors
      await new Promise(r => setTimeout(r, 3000));
    }

    if (pollingActive) {
      setTimeout(poll, 500);
    }
  };

  poll();
}

/**
 * Return current Telegram Bot state for API health endpoints
 */
export function getTelegramBotStatus(): BotState {
  return botState;
}
