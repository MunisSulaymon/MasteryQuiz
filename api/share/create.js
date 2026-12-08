import { createSharedDeck } from '../_shareStore.js';
import { applySafeCors, verifyTelegramInitData } from '../_telegramAuth.js';
import { resolveTelegramBotToken } from '../_telegramBot.js';

export default async function handler(req, res) {
  applySafeCors(req, res, 'OPTIONS,POST');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'OPTIONS, POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const providedInitData = req.headers['x-telegram-init-data'];
  if (typeof providedInitData === 'string' && providedInitData.trim()) {
    const botToken = resolveTelegramBotToken();
    if (botToken) {
      const verified = verifyTelegramInitData(providedInitData.trim(), botToken);
      if (!verified.valid) {
        return res.status(401).json({ error: 'INVALID_TELEGRAM_SESSION' });
      }
    }
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: 'INVALID_JSON' });
      }
    }
    const { shareId } = await createSharedDeck(body);
    return res.status(200).json({ shareId });
  } catch (error) {
    const status = typeof error?.statusCode === 'number' ? error.statusCode : 500;
    const code = error?.message || 'SHARE_CREATE_FAILED';
    if (status >= 500) {
      console.error('[Share Create API] Failed:', error);
    }
    return res.status(status).json({ error: code });
  }
}
