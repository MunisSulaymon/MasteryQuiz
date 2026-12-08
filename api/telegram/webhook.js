import {
  handleTelegramUpdate,
  resolveTelegramBotToken,
  normalizeAppUrl,
} from '../_telegramBot.js';
import { verifyWebhookSecretToken } from '../_telegramAuth.js';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, endpoint: 'telegram-webhook' });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const secretCheck = verifyWebhookSecretToken(
    req.headers['x-telegram-bot-api-secret-token'],
    process.env.TELEGRAM_WEBHOOK_SECRET
  );
  if (!secretCheck.ok) {
    if (secretCheck.status === 503) {
      console.error('[Telegram Webhook] TELEGRAM_WEBHOOK_SECRET is not configured.');
    }
    return res.status(secretCheck.status).json({ ok: false, error: secretCheck.error });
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

  const forwardedHost = req.headers['x-forwarded-host'] || req.headers.host;
  const forwardedProto = req.headers['x-forwarded-proto'] || 'https';
  const apiBaseUrl =
    typeof forwardedHost === 'string' && forwardedHost.trim()
      ? `${String(forwardedProto).split(',')[0].trim() || 'https'}://${forwardedHost.split(',')[0].trim()}`
      : appUrl;

  try {
    if (token && update) {
      await handleTelegramUpdate(token, appUrl, update, { apiBaseUrl });
    } else if (!token) {
      console.warn('[Telegram Webhook] TELEGRAM_BOT_TOKEN / BOT_TOKEN is not configured.');
    }
  } catch (err) {
    console.error('[Telegram Webhook] Failed to process update:', err?.message || err);
  }

  return res.status(200).json({ ok: true });
}
