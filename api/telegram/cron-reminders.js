import { verifyCronAuthorization } from '../_telegramAuth.js';
import {
  buildDailyReminderMessage,
  buildDailyReminderPollPayload,
  callTelegramApi,
  normalizeBotUsername,
  pickDueBox1PollQuestion,
  resolveTelegramBotToken,
} from '../_telegramBot.js';
import {
  countDueCardsToday,
  getUserDecks,
  getUserLocalClock,
  hasBeenRemindedOnDate,
  listSubscribedHabitUsers,
  markRemindedOnDate,
  upsertHabitUser,
} from '../_habitStore.js';

export const maxDuration = 300;
export const config = {
  maxDuration: 300,
};

export async function runDailyReminderCron({
  mode = 'daily',
  nowMs = Date.now(),
  pacingDelayMs = 50,
} = {}) {
  const token = resolveTelegramBotToken();
  if (!token) {
    return { ok: false, status: 503, error: 'Bot token not configured' };
  }

  const botUsername = normalizeBotUsername(process.env.TELEGRAM_BOT_USERNAME);
  const subscribers = await listSubscribedHabitUsers();

  let sent = 0;
  let sentPolls = 0;
  let sentTextFallbacks = 0;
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

  for (let i = 0; i < eligible.length; i++) {
    const { profile, localClock, dueCount } = eligible[i];
    const targetChatId = profile.chatId || profile.telegramUserId;

    const alreadyReminded = await hasBeenRemindedOnDate(localClock.dateKey, targetChatId);
    if (alreadyReminded) {
      skippedAlreadyReminded += 1;
      continue;
    }

    let userDecks = [];
    try {
      userDecks = await getUserDecks(profile.telegramUserId);
    } catch (err) {
      console.warn('[Cron Reminders] Failed to load user decks for poll:', err?.message || err);
    }

    const box1Question = pickDueBox1PollQuestion(
      userDecks,
      nowMs,
      localClock.endOfLocalDayMs
    );

    let sendRes = null;
    let deliveredAsPoll = false;

    if (box1Question) {
      const pollPayload = buildDailyReminderPollPayload(profile, box1Question, botUsername);
      sendRes = await callTelegramApi(token, 'sendPoll', {
        chat_id: targetChatId,
        ...pollPayload,
      });
      if (sendRes?.ok) {
        deliveredAsPoll = true;
      }
    }

    if (!sendRes || (!sendRes.ok && sendRes.error_code !== 403)) {
      const messagePayload = buildDailyReminderMessage(profile, dueCount, botUsername);
      sendRes = await callTelegramApi(token, 'sendMessage', {
        chat_id: targetChatId,
        ...messagePayload,
      });
      deliveredAsPoll = false;
    }

    if (sendRes?.ok) {
      sent += 1;
      if (deliveredAsPoll) {
        sentPolls += 1;
      } else {
        sentTextFallbacks += 1;
      }
      await markRemindedOnDate(localClock.dateKey, targetChatId);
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

    if (pacingDelayMs > 0 && i < eligible.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, pacingDelayMs));
    }
  }

  return {
    ok: true,
    status: 200,
    mode,
    totalSubscribers: subscribers.length,
    sent,
    sentPolls,
    sentTextFallbacks,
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
