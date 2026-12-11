import { applySafeCors, verifyTelegramInitData } from '../_telegramAuth.js';
import { resolveTelegramBotToken } from '../_telegramBot.js';
import { getUserDraft } from '../_habitStore.js';

export default async function handler(req, res) {
  applySafeCors(req, res, 'OPTIONS,GET');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'OPTIONS, GET');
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

  const rawRequestedUserId = req.query?.userId;
  if (rawRequestedUserId !== undefined && rawRequestedUserId !== '') {
    const requestedId = Number(rawRequestedUserId);
    if (!Number.isSafeInteger(requestedId) || requestedId !== verifiedUserId) {
      return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
  }

  try {
    const draftText = await getUserDraft(verifiedUserId);
    if (!draftText) {
      return res.status(404).json({ ok: false, error: 'Draft not found or expired' });
    }

    return res.status(200).json({
      ok: true,
      text: draftText,
    });
  } catch (err) {
    console.error('[Get Draft API] Failed:', err?.message || err);
    return res.status(500).json({ ok: false, error: 'Failed to retrieve draft' });
  }
}
