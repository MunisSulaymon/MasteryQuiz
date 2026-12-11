import { applySafeCors, verifyTelegramInitData } from '../_telegramAuth.js';
import { resolveTelegramBotToken } from '../_telegramBot.js';
import { upsertUserDecks } from '../_habitStore.js';

export default async function handler(req, res) {
  applySafeCors(req, res, 'OPTIONS,POST');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'OPTIONS, POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const token = resolveTelegramBotToken();
  if (!token) {
    return res.status(503).json({ ok: false, error: 'Bot token not configured' });
  }

  const initData = String(req.headers['x-telegram-init-data'] || '');
  const verified = verifyTelegramInitData(initData, token);
  const verifiedUserId = Number(verified.user?.id);

  if (!verified.valid || !Number.isSafeInteger(verifiedUserId) || verifiedUserId <= 0) {
    return res.status(401).json({ ok: false, error: 'Invalid Telegram initData' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ ok: false, error: 'INVALID_JSON' });
      }
    }

    const rawDecks = Array.isArray(body)
      ? body
      : body && typeof body === 'object' && Array.isArray(body.decks)
        ? body.decks
        : null;
    if (!rawDecks) {
      return res.status(400).json({ ok: false, error: 'DECKS_ARRAY_REQUIRED' });
    }

    const savedDecks = await upsertUserDecks(verifiedUserId, rawDecks);

    return res.status(200).json({
      ok: true,
      count: savedDecks.length,
      decks: savedDecks.map((deck) => ({
        id: deck.id || null,
        name: deck.name,
        questionCount: deck.questionCount,
        shareId: deck.shareId || null,
      })),
    });
  } catch (err) {
    console.error('[Sync Decks API] Failed:', err?.message || err);
    return res.status(500).json({ ok: false, error: 'Failed to sync decks' });
  }
}
