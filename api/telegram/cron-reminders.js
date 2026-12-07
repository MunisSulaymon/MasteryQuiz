import { verifyCronAuthorization } from '../_telegramAuth.js';
import {
  buildDailyReminderMessage,
  callTelegramApi,
  normalizeBotUsername,
  resolveTelegramBotToken,
} from '../_telegramBot.js';
import {
  countDueCardsToday,
  getUserLocalClock,
  listSubscribedHabitUsers,
  upsertHabitUser,
} from '../_habitStore.js';

export async function runDailyReminderCron({ mode = 'daily', nowMs = Date.now() } = {}) {
  const token = resolveTelegramBotToken();
  if (!token) {
    return { ok: false, status: 503, error: 'Bot token not configured' };
  }

  const botUsername = normalizeBotUsername(process.env.TELEGRAM_BOT_USERNAME);
  const subscribers = await listSubscribedHabitUsers();

  let sent = 0;
  let skippedNoDue = 0;
  let skippedAlreadyReminded = 0;
  let skippedScheduleWindow = 0;
  let deactivatedBlocked = 0;
  let failed = 0;

  const eligible = [];

  for (const profile of subscribers) {
    const localClock = getUserLocalClock(nowMs, profile.timezoneOffsetMinutes);

    if (profile.lastRemindedDate === localClock.dateKey) {
      skippedAlreadyReminded += 1;
      continue;
    }

    if (mode === 'hourly' && localClock.hour !== profile.preferredHour) {
      skippedScheduleWindow += 1;
      continue;
    }

    const dueCount = countDueCardsToday(
      profile.dueTimestamps,
      nowMs,
      profile.timezoneOffsetMinutes
    );
    if (dueCount <= 0) {
      skippedNoDue += 1;
      continue;
    }

    eligible.push({ profile, localClock, dueCount });
  }

  const BATCH_SIZE = 10;
  for (let i = 0; i < eligible.length; i += BATCH_SIZE) {
    const batch = eligible.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async ({ profile, localClock, dueCount }) => {
        const messagePayload = buildDailyReminderMessage(profile, dueCount, botUsername);
        const sendRes = await callTelegramApi(token, 'sendMessage', {
          chat_id: profile.chatId || profile.telegramUserId,
          ...messagePayload,
        });

        if (sendRes?.ok) {
          sent += 1;
          await upsertHabitUser(profile.telegramUserId, {
            lastRemindedDate: localClock.dateKey,
          });
        } else if (sendRes?.error_code === 403) {
          deactivatedBlocked += 1;
          await upsertHabitUser(profile.telegramUserId, {
            reminderEnabled: false,
          });
        } else {
          failed += 1;
        }
      })
    );
  }

  return {
    ok: true,
    status: 200,
    mode,
    totalSubscribers: subscribers.length,
    sent,
    skippedNoDue,
    skippedAlreadyReminded,
    skippedScheduleWindow,
    deactivatedBlocked,
    failed,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const authCheck = verifyCronAuthorization(
    req.headers.authorization,
    process.env.CRON_SECRET
  );
  if (!authCheck.ok) {
    if (authCheck.status === 503) {
      console.error('[Cron Reminders] CRON_SECRET is not configured.');
    }
    return res.status(authCheck.status).json({ ok: false, error: authCheck.error });
  }

  const rawMode =
    typeof req.query?.mode === 'string' ? req.query.mode.trim().toLowerCase() : 'daily';
  const mode = rawMode === 'hourly' ? 'hourly' : 'daily';

  try {
    const result = await runDailyReminderCron({ mode });
    return res.status(result.status).json(result);
  } catch (err) {
    console.error('[Cron Reminders] Execution failed:', err?.message || err);
    return res.status(500).json({ ok: false, error: 'Cron execution failed' });
  }
}
