import { markUserOnboardingEngaged, resolveTelegramBotToken } from '../_telegramBot.js';
import { verifyTelegramInitData } from '../_telegramAuth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const token = resolveTelegramBotToken();
  if (!token) {
    return res.status(503).json({ ok: false, error: 'Bot token not configured' });
  }

  const initData = String(req.headers['x-telegram-init-data'] || '');
  const verified = verifyTelegramInitData(initData, token);
  const verifiedUserId = Number(verified.user?.id);

  if (!verified.valid || !Number.isFinite(verifiedUserId) || verifiedUserId <= 0) {
    return res.status(401).json({ ok: false, error: 'Invalid Telegram initData' });
  }

  markUserOnboardingEngaged(verifiedUserId);
  return res.status(200).json({ ok: true });
}
