import { markUserOnboardingEngaged } from '../_telegramBot.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }

  const chatId = Number(body?.chatId);
  if (Number.isFinite(chatId) && chatId > 0) {
    markUserOnboardingEngaged(chatId);
  }

  return res.status(200).json({ ok: true });
}
