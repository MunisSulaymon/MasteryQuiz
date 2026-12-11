import {
  ALLOWED_WEBHOOK_UPDATES,
  handleTelegramUpdate,
  registerTelegramWebhook,
  resolveTelegramBotToken,
  normalizeAppUrl,
} from '../_telegramBot.js';
import { verifyCronAuthorization, verifyWebhookSecretToken } from '../_telegramAuth.js';

function resolveTrustedBaseUrl() {
  return normalizeAppUrl(
    process.env.APP_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : undefined)
  );
}

export function filterAllowedTelegramUpdate(rawUpdate) {
  if (!rawUpdate || typeof rawUpdate !== 'object' || Array.isArray(rawUpdate)) {
    return null;
  }

  const filtered = {};
  if (typeof rawUpdate.update_id === 'number') {
    filtered.update_id = rawUpdate.update_id;
  }

  let hasAllowedPayload = false;
  for (const updateType of ALLOWED_WEBHOOK_UPDATES) {
    if (Object.prototype.hasOwnProperty.call(rawUpdate, updateType) && rawUpdate[updateType] != null) {
      filtered[updateType] = rawUpdate[updateType];
      hasAllowedPayload = true;
    }
  }

  return hasAllowedPayload ? filtered : null;
}

export default async function handler(req, res) {
  const appUrl = resolveTrustedBaseUrl();

  if (req.method === 'GET') {
    const shouldRegister = req.query?.register === '1' || req.query?.setup === '1';
    if (!shouldRegister) {
      return res.status(200).json({
        ok: true,
        endpoint: 'telegram-webhook',
        allowed_updates: ALLOWED_WEBHOOK_UPDATES,
      });
    }

    const cronAuth = verifyCronAuthorization(req.headers.authorization, process.env.CRON_SECRET);
    const webhookSecretAuth = verifyWebhookSecretToken(
      req.headers['x-telegram-bot-api-secret-token'],
      process.env.TELEGRAM_WEBHOOK_SECRET
    );
    if (!cronAuth.ok && !webhookSecretAuth.ok) {
      const status = webhookSecretAuth.status === 503 && cronAuth.status === 503 ? 503 : 403;
      return res.status(status).json({ ok: false, error: 'Forbidden' });
    }

    const token = resolveTelegramBotToken();
    const webhookSecret = typeof process.env.TELEGRAM_WEBHOOK_SECRET === 'string'
      ? process.env.TELEGRAM_WEBHOOK_SECRET.trim()
      : '';
    if (!token || !webhookSecret) {
      return res.status(503).json({ ok: false, error: 'Bot token or webhook secret not configured' });
    }

    const webhookUrl = `${appUrl}/api/telegram/webhook`;
    const result = await registerTelegramWebhook(token, webhookUrl, webhookSecret);
    return res.status(result?.ok ? 200 : 502).json({
      ok: Boolean(result?.ok),
      webhookUrl,
      allowed_updates: ALLOWED_WEBHOOK_UPDATES,
      telegram: result,
    });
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

  let rawUpdate = req.body;
  if (typeof rawUpdate === 'string') {
    try {
      rawUpdate = JSON.parse(rawUpdate);
    } catch {
      rawUpdate = null;
    }
  }

  const filteredUpdate = filterAllowedTelegramUpdate(rawUpdate);
  if (!filteredUpdate) {
    return res.status(200).json({ ok: true, filtered: true });
  }

  const token = resolveTelegramBotToken();

  try {
    if (token) {
      await handleTelegramUpdate(token, appUrl, filteredUpdate, { apiBaseUrl: appUrl });
    } else {
      console.warn('[Telegram Webhook] TELEGRAM_BOT_TOKEN / BOT_TOKEN is not configured.');
    }
  } catch (err) {
    console.error('[Telegram Webhook] Failed to process update:', err?.message || err);
  }

  return res.status(200).json({ ok: true });
}
