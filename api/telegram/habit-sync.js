import { applySafeCors, verifyTelegramInitData } from '../_telegramAuth.js';
import { resolveTelegramBotToken } from '../_telegramBot.js';
import {
  countDueCardsToday,
  getHabitUser,
  parsePreferredTime,
  resolveBotLanguageFromCode,
  sanitizeDueTimestamps,
  upsertHabitUser,
  upsertUserDecks,
} from '../_habitStore.js';

export default async function handler(req, res) {
  applySafeCors(req, res, 'OPTIONS,GET,POST');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'OPTIONS, GET, POST');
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
    const existing = await getHabitUser(verifiedUserId);

    if (req.method === 'GET') {
      const profile =
        existing ||
        (await upsertHabitUser(verifiedUserId, {
          chatId: verifiedUserId,
          firstName: verified.user?.first_name || 'Student',
          languageCode: resolveBotLanguageFromCode(verified.user?.language_code, 'uz'),
          reminderEnabled: true,
        }));
      return res.status(200).json({
        ok: true,
        profile: {
          reminderEnabled: profile.reminderEnabled,
          preferredTime: profile.preferredTime,
          timezoneOffsetMinutes: profile.timezoneOffsetMinutes,
          dueCount: countDueCardsToday(
            profile.dueTimestamps,
            Date.now(),
            profile.timezoneOffsetMinutes
          ),
          settingsUpdatedAt: profile.settingsUpdatedAt,
        },
      });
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

    const updates = {
      chatId: verifiedUserId,
      firstName:
        typeof verified.user?.first_name === 'string' && verified.user.first_name.trim()
          ? verified.user.first_name.trim()
          : existing?.firstName || 'Student',
      languageCode: resolveBotLanguageFromCode(
        typeof payload.language === 'string' ? payload.language : verified.user?.language_code,
        existing?.languageCode || 'uz'
      ),
      lastSyncedAt: Date.now(),
    };

    if (Array.isArray(payload.dueTimestamps)) {
      updates.dueTimestamps = sanitizeDueTimestamps(payload.dueTimestamps);
      const tracked = Number(payload.totalTrackedCards);
      updates.totalTrackedCards = Number.isFinite(tracked)
        ? Math.max(updates.dueTimestamps.length, Math.round(tracked))
        : updates.dueTimestamps.length;
    }

    if (Number.isFinite(Number(payload.timezoneOffsetMinutes))) {
      updates.timezoneOffsetMinutes = Math.max(
        -720,
        Math.min(840, Math.round(Number(payload.timezoneOffsetMinutes)))
      );
    }

    const clientSettingsTs = Number(payload.settingsUpdatedAt);
    const serverSettingsTs = existing?.settingsUpdatedAt || 0;
    const shouldApplyClientReminderSettings =
      !existing ||
      (Number.isFinite(clientSettingsTs) && clientSettingsTs > serverSettingsTs);

    if (shouldApplyClientReminderSettings) {
      if (typeof payload.reminderEnabled === 'boolean') {
        updates.reminderEnabled = payload.reminderEnabled;
        updates.settingsUpdatedAt = Number.isFinite(clientSettingsTs)
          ? clientSettingsTs
          : Date.now();
      }
      if (typeof payload.preferredTime === 'string') {
        const parsedTime = parsePreferredTime(payload.preferredTime);
        if (parsedTime) {
          updates.preferredHour = parsedTime.hour;
          updates.preferredMinute = parsedTime.minute;
          updates.settingsUpdatedAt = Number.isFinite(clientSettingsTs)
            ? clientSettingsTs
            : Date.now();
        }
      }
    }

    const updated = await upsertHabitUser(verifiedUserId, updates);

    let syncedDeckCount;
    if (Array.isArray(payload.decks)) {
      const savedDecks = await upsertUserDecks(verifiedUserId, payload.decks);
      syncedDeckCount = savedDecks.length;
    }

    return res.status(200).json({
      ok: true,
      profile: {
        reminderEnabled: updated.reminderEnabled,
        preferredTime: updated.preferredTime,
        timezoneOffsetMinutes: updated.timezoneOffsetMinutes,
        dueCount: countDueCardsToday(
          updated.dueTimestamps,
          Date.now(),
          updated.timezoneOffsetMinutes
        ),
        settingsUpdatedAt: updated.settingsUpdatedAt,
        ...(typeof syncedDeckCount === 'number' ? { deckCount: syncedDeckCount } : {}),
      },
    });
  } catch (err) {
    console.error('[Habit Sync API] Failed:', err?.message || err);
    return res.status(500).json({ ok: false, error: 'Failed to sync habit state' });
  }
}
