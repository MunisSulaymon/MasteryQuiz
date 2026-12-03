import {
  handleTelegramUpdate,
  resolveTelegramBotToken,
  normalizeAppUrl,
} from '../_telegramBot.js';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, endpoint: 'telegram-webhook' });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (
    webhookSecret &&
    req.headers['x-telegram-bot-api-secret-token'] !== webhookSecret
  ) {
    return res.status(403).json({ ok: false, error: 'Forbidden' });
  }

  const token = resolveTelegramBotToken();
  const appUrl = normalizeAppUrl(
    process.env.APP_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : undefined)
  );

  let update = req.body;
  if (typeof update === 'string') {
    try {
      update = JSON.parse(update);
    } catch {
      update = null;
    }
  }

  try {
    if (token && update) {
      await handleTelegramUpdate(token, appUrl, update);
    } else if (!token) {
      console.warn('[Telegram Webhook] TELEGRAM_BOT_TOKEN / BOT_TOKEN is not configured.');
    }
  } catch (err) {
    console.error('[Telegram Webhook] Failed to process update:', err?.message || err);
  }

  return res.status(200).json({ ok: true });
}
