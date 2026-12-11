import { applySafeCors, verifyTelegramInitData } from '../_telegramAuth.js';
import { resolveBotLanguageFromCode } from '../_habitStore.js';
import {
  buildBotDirectMiniAppLink,
  callTelegramApi,
  escapeHtml,
  normalizeBotUsername,
  resolveTelegramBotToken,
} from '../_telegramBot.js';
import { isValidShareId } from '../_shareStore.js';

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

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const payload = body && typeof body === 'object' ? body : {};

  const lang = resolveBotLanguageFromCode(
    typeof payload.language === 'string' ? payload.language : verified.user?.language_code,
    'uz'
  );
  const botUsername = normalizeBotUsername(process.env.TELEGRAM_BOT_USERNAME);

  const shareType = payload.type === 'shield' ? 'shield' : 'exam';
  const rawShareId = typeof payload.shareId === 'string' ? payload.shareId.trim() : '';
  const validShareId = isValidShareId(rawShareId) ? rawShareId : null;

  const startParam = validShareId ? `share_${validShareId}` : 'study';
  const targetUrl = buildBotDirectMiniAppLink(botUsername, startParam);

  let title = '';
  let description = '';
  let messageText = '';
  let buttonLabel = '';

  if (shareType === 'shield') {
    const numGpa = Number(payload.gpa);
    const safeGpa = Number.isFinite(numGpa)
      ? Math.min(5, Math.max(2, numGpa)).toFixed(2)
      : '3.56';
    const tier =
      payload.tier === 'critical' || payload.tier === 'caution' ? payload.tier : 'safe';

    const statusLabel =
      lang === 'en'
        ? tier === 'safe'
          ? 'Stipend & Loan Safe'
          : tier === 'caution'
            ? 'Close to Cutoff'
            : 'Below 3.00 Warning'
        : tier === 'safe'
          ? 'Stipendiya va kredit xavfsiz'
          : tier === 'caution'
            ? 'Çegara yaqinida'
            : '3.00 dan past xavf';

    title =
      lang === 'en'
        ? `Financial Shield GPA: ${safeGpa} / 5.00`
        : `Moliyaviy Qalqon GPA: ${safeGpa} / 5.00`;
    description = statusLabel;
    buttonLabel =
      lang === 'en' ? '🛡️ Check My Shield' : '🛡️ Qalqonimni tekşiriş';
    messageText =
      lang === 'en'
        ? `🛡️ <b>MasteryQuiz Financial Shield</b>\n\n` +
          `My current GPA status: <b>${safeGpa} / 5.00</b> (${escapeHtml(statusLabel)}).\n\n` +
          `Track your state stipend and loan safety inside MasteryQuiz:`
        : `🛡️ <b>MasteryQuiz — Moliyaviy Qalqon</b>\n\n` +
          `Mening GPA holatim: <b>${safeGpa} / 5.00</b> (${escapeHtml(statusLabel)}).\n\n` +
          `Stipendiya va ta'lim krediti xavfsizligingizni MasteryQuiz'da kuzating:`;
  } else {
    const numScore = Number(payload.score);
    const safeScore = Number.isFinite(numScore)
      ? Math.min(100, Math.max(0, Math.round(numScore)))
      : 0;
    const rawDeckName =
      typeof payload.deckName === 'string' && payload.deckName.trim()
        ? payload.deckName.trim().slice(0, 100)
        : 'MasteryQuiz';
    const safeDeckName = escapeHtml(rawDeckName);

    title =
      lang === 'en'
        ? `I scored ${safeScore}% on '${rawDeckName}'!`
        : `'${rawDeckName}' testida ${safeScore}% natija oldim!`;
    description =
      lang === 'en'
        ? 'Tap to share this exam challenge'
        : 'Imtihon natijasini döstlarga ulaşiş';
    buttonLabel = validShareId
      ? lang === 'en'
        ? '🎯 Beat My Score'
        : '🎯 Natijamdan öziş'
      : lang === 'en'
        ? '🚀 Open MasteryQuiz'
        : '🚀 MasteryQuiz ilovasini ochish';

    messageText =
      lang === 'en'
        ? `🏆 <b>MasteryQuiz Challenge</b>\n\n` +
          `I scored <b>${safeScore}%</b> on the <b>'${safeDeckName}'</b> quiz! Can you beat me?`
        : `🏆 <b>MasteryQuiz Bellashuvi</b>\n\n` +
          `Men <b>'${safeDeckName}'</b> testida <b>${safeScore}%</b> natija oldim! Mendan öza olasizmi?`;
  }

  const inlineArticleResult = {
    type: 'article',
    id: `prep_${verifiedUserId}_${Date.now()}`.slice(0, 64),
    title,
    description,
    input_message_content: {
      message_text: messageText,
      parse_mode: 'HTML',
    },
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: buttonLabel,
            url: targetUrl,
          },
        ],
      ],
    },
  };

  try {
    const tgRes = await callTelegramApi(token, 'savePreparedInlineMessage', {
      user_id: verifiedUserId,
      result: inlineArticleResult,
      allow_user_chats: true,
      allow_group_chats: true,
      allow_channel_chats: true,
    });

    if (!tgRes?.ok || !tgRes?.result?.id) {
      return res.status(502).json({
        ok: false,
        error: tgRes?.description || 'Failed to prepare Telegram inline message',
      });
    }

    return res.status(200).json({
      ok: true,
      prepared_message_id: tgRes.result.id,
      expiration_date: tgRes.result.expiration_date ?? null,
    });
  } catch (err) {
    console.error('[Prepare Share API] Failed:', err?.message || err);
    return res.status(500).json({ ok: false, error: 'Failed to prepare share message' });
  }
}
