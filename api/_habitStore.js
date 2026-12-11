import {
  isValidShareId,
  MAX_SHARE_PAYLOAD_BYTES,
  resolveRedisClient,
  sanitizeDeckForShare,
} from './_shareStore.js';

const HABIT_USER_PREFIX = 'habit:user:';
const HABIT_SUBSCRIBERS_KEY = 'habit:subscribers';
const USER_DECKS_PREFIX = 'user_decks:';
const LEGACY_USER_DECKS_PREFIX = 'telegram:decks:';
const REMINDED_IDEMPOTENCY_PREFIX = 'reminded:';
export const REMINDED_IDEMPOTENCY_TTL_SECONDS = 129600; // 36 hours
const DRAFT_PREFIX = 'draft:';
export const DRAFT_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MAX_DRAFT_CHARS = 25000;
const USER_DECKS_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MAX_SYNCED_DECKS_PER_USER = 50;
const MAX_USER_DECKS_PAYLOAD_BYTES = 768 * 1024;
const MAX_DUE_TIMESTAMPS = 2000;
const DEFAULT_TIMEZONE_OFFSET_MINUTES = 300; // UTC+5 (Asia/Tashkent)
const DEFAULT_PREFERRED_HOUR = 9;
const DEFAULT_PREFERRED_MINUTE = 0;

// Local development in-memory fallback when Upstash Redis env vars are not configured
const devHabitUsers = new Map();
const devHabitSubscribers = new Set();
const devUserDecks = new Map();
const devRemindedKeys = new Map();
const devDrafts = new Map();

function isValidTelegramUserId(userId) {
  const num = Number(userId);
  return Number.isSafeInteger(num) && num > 0;
}

export function resolveBotLanguageFromCode(languageCode, fallback = 'uz') {
  if (typeof languageCode === 'string') {
    const normalized = languageCode.trim().toLowerCase();
    if (normalized.startsWith('en')) return 'en';
    if (normalized.startsWith('uz')) return 'uz';
  }
  return fallback === 'en' ? 'en' : 'uz';
}

export function parsePreferredTime(rawTime) {
  if (typeof rawTime !== 'string') return null;
  const match = rawTime.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  return {
    hour: Number(match[1]),
    minute: Number(match[2]),
    formatted: `${String(Number(match[1])).padStart(2, '0')}:${String(Number(match[2])).padStart(2, '0')}`,
  };
}

export function formatPreferredTime(hour, minute = 0) {
  const safeHour =
    Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : DEFAULT_PREFERRED_HOUR;
  const safeMinute =
    Number.isInteger(minute) && minute >= 0 && minute <= 59 ? minute : DEFAULT_PREFERRED_MINUTE;
  return `${String(safeHour).padStart(2, '0')}:${String(safeMinute).padStart(2, '0')}`;
}

export function formatUtcOffsetLabel(offsetMinutes = DEFAULT_TIMEZONE_OFFSET_MINUTES) {
  const safeOffset = Number.isFinite(Number(offsetMinutes))
    ? Math.max(-720, Math.min(840, Math.round(Number(offsetMinutes))))
    : DEFAULT_TIMEZONE_OFFSET_MINUTES;
  const sign = safeOffset >= 0 ? '+' : '-';
  const absMins = Math.abs(safeOffset);
  const hours = Math.floor(absMins / 60);
  const mins = absMins % 60;
  return mins === 0
    ? `UTC${sign}${hours}`
    : `UTC${sign}${hours}:${String(mins).padStart(2, '0')}`;
}

export function getUserLocalClock(nowMs = Date.now(), timezoneOffsetMinutes = DEFAULT_TIMEZONE_OFFSET_MINUTES) {
  const safeOffset = Number.isFinite(Number(timezoneOffsetMinutes))
    ? Math.max(-720, Math.min(840, Math.round(Number(timezoneOffsetMinutes))))
    : DEFAULT_TIMEZONE_OFFSET_MINUTES;
  const shifted = new Date(nowMs + safeOffset * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const endOfLocalDayMs =
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 23, 59, 59, 999) -
    safeOffset * 60 * 1000;

  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
    minute,
    endOfLocalDayMs,
    offsetMinutes: safeOffset,
  };
}

export function sanitizeDueTimestamps(rawTimestamps) {
  if (!Array.isArray(rawTimestamps)) return [];
  const cleaned = [];
  for (let i = 0; i < rawTimestamps.length && cleaned.length < MAX_DUE_TIMESTAMPS; i++) {
    const val = Number(rawTimestamps[i]);
    if (Number.isFinite(val) && val > 0) {
      cleaned.push(Math.round(val));
    }
  }
  cleaned.sort((a, b) => a - b);
  return cleaned;
}

export function countDueCardsToday(
  dueTimestamps,
  nowMs = Date.now(),
  timezoneOffsetMinutes = DEFAULT_TIMEZONE_OFFSET_MINUTES
) {
  if (!Array.isArray(dueTimestamps) || dueTimestamps.length === 0) return 0;
  const { endOfLocalDayMs } = getUserLocalClock(nowMs, timezoneOffsetMinutes);
  let count = 0;
  for (let i = 0; i < dueTimestamps.length; i++) {
    const ts = Number(dueTimestamps[i]);
    if (Number.isFinite(ts) && ts > 0 && ts <= endOfLocalDayMs) {
      count += 1;
    }
  }
  return count;
}

function normalizeHabitProfile(telegramUserId, raw) {
  const safeId = Number(telegramUserId);
  const base = raw && typeof raw === 'object' ? raw : {};

  const parsedHour = Number(base.preferredHour);
  const parsedMinute = Number(base.preferredMinute);
  const preferredHour =
    Number.isInteger(parsedHour) && parsedHour >= 0 && parsedHour <= 23
      ? parsedHour
      : DEFAULT_PREFERRED_HOUR;
  const preferredMinute =
    Number.isInteger(parsedMinute) && parsedMinute >= 0 && parsedMinute <= 59
      ? parsedMinute
      : DEFAULT_PREFERRED_MINUTE;

  const parsedOffset = Number(base.timezoneOffsetMinutes);
  const timezoneOffsetMinutes = Number.isFinite(parsedOffset)
    ? Math.max(-720, Math.min(840, Math.round(parsedOffset)))
    : DEFAULT_TIMEZONE_OFFSET_MINUTES;

  const dueTimestamps = sanitizeDueTimestamps(base.dueTimestamps);
  const totalTrackedCards = Number.isFinite(Number(base.totalTrackedCards))
    ? Math.max(dueTimestamps.length, Math.round(Number(base.totalTrackedCards)))
    : dueTimestamps.length;

  return {
    telegramUserId: safeId,
    chatId: Number.isSafeInteger(Number(base.chatId)) && Number(base.chatId) !== 0
      ? Number(base.chatId)
      : safeId,
    firstName:
      typeof base.firstName === 'string' && base.firstName.trim()
        ? base.firstName.trim().slice(0, 80)
        : 'Student',
    languageCode: base.languageCode === 'en' ? 'en' : 'uz',
    reminderEnabled:
      typeof base.reminderEnabled === 'boolean' ? base.reminderEnabled : true,
    preferredHour,
    preferredMinute,
    preferredTime: formatPreferredTime(preferredHour, preferredMinute),
    timezoneOffsetMinutes,
    dueTimestamps,
    totalTrackedCards,
    lastSyncedAt: Number.isFinite(Number(base.lastSyncedAt)) ? Number(base.lastSyncedAt) : 0,
    lastRemindedDate:
      typeof base.lastRemindedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(base.lastRemindedDate)
        ? base.lastRemindedDate
        : null,
    awaitingCustomTime: Boolean(base.awaitingCustomTime),
    settingsUpdatedAt: Number.isFinite(Number(base.settingsUpdatedAt))
      ? Number(base.settingsUpdatedAt)
      : 0,
    updatedAt: Number.isFinite(Number(base.updatedAt)) ? Number(base.updatedAt) : Date.now(),
  };
}

export async function getHabitUser(telegramUserId, redisOverride = undefined) {
  if (!isValidTelegramUserId(telegramUserId)) return null;
  const safeId = Number(telegramUserId);
  const key = `${HABIT_USER_PREFIX}${safeId}`;
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  let rawValue = null;
  if (redis) {
    rawValue = await redis.get(key);
  } else {
    rawValue = devHabitUsers.get(key) || null;
  }

  if (!rawValue) return null;
  const parsed = typeof rawValue === 'string' ? JSON.parse(rawValue) : rawValue;
  return normalizeHabitProfile(safeId, parsed);
}

export async function upsertHabitUser(telegramUserId, updates = {}, redisOverride = undefined) {
  if (!isValidTelegramUserId(telegramUserId)) {
    throw new Error('INVALID_TELEGRAM_USER_ID');
  }

  const safeId = Number(telegramUserId);
  const key = `${HABIT_USER_PREFIX}${safeId}`;
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  const existing = await getHabitUser(safeId, redis);
  const merged = normalizeHabitProfile(safeId, {
    ...(existing || {}),
    ...updates,
    telegramUserId: safeId,
    updatedAt: Date.now(),
  });

  const serialized = JSON.stringify(merged);
  if (redis) {
    await redis.set(key, serialized);
    if (merged.reminderEnabled) {
      await redis.sadd(HABIT_SUBSCRIBERS_KEY, String(safeId));
    } else {
      await redis.srem(HABIT_SUBSCRIBERS_KEY, String(safeId));
    }
  } else {
    devHabitUsers.set(key, merged);
    if (merged.reminderEnabled) {
      devHabitSubscribers.add(String(safeId));
    } else {
      devHabitSubscribers.delete(String(safeId));
    }
  }

  return merged;
}

export async function listSubscribedHabitUsers(redisOverride = undefined) {
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();
  let ids = [];

  if (redis) {
    const members = await redis.smembers(HABIT_SUBSCRIBERS_KEY);
    ids = Array.isArray(members) ? members : [];
  } else {
    ids = Array.from(devHabitSubscribers);
  }

  const uniqueIds = Array.from(
    new Set(
      ids
        .map((id) => Number(id))
        .filter((id) => Number.isSafeInteger(id) && id > 0)
    )
  );

  if (uniqueIds.length === 0) return [];

  if (redis) {
    const keys = uniqueIds.map((id) => `${HABIT_USER_PREFIX}${id}`);
    const values = await redis.mget(...keys);
    const profiles = [];
    for (let i = 0; i < uniqueIds.length; i++) {
      const raw = values?.[i];
      if (!raw) continue;
      try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const normalized = normalizeHabitProfile(uniqueIds[i], parsed);
        if (normalized.reminderEnabled) {
          profiles.push(normalized);
        }
      } catch {}
    }
    return profiles;
  }

  const profiles = [];
  for (const id of uniqueIds) {
    const profile = await getHabitUser(id, null);
    if (profile && profile.reminderEnabled) {
      profiles.push(profile);
    }
  }
  return profiles;
}

export function buildRemindedIdempotencyKey(dateKey, chatId) {
  return `${REMINDED_IDEMPOTENCY_PREFIX}${String(dateKey || '').trim()}:${String(chatId || '').trim()}`;
}

export async function hasBeenRemindedOnDate(dateKey, chatId, redisOverride = undefined) {
  if (!dateKey || !chatId) return false;
  const key = buildRemindedIdempotencyKey(dateKey, chatId);
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  if (redis) {
    const val = await redis.get(key);
    return val !== null && val !== undefined;
  }

  const expiresAt = devRemindedKeys.get(key);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    devRemindedKeys.delete(key);
    return false;
  }
  return true;
}

export async function markRemindedOnDate(dateKey, chatId, redisOverride = undefined) {
  if (!dateKey || !chatId) return;
  const key = buildRemindedIdempotencyKey(dateKey, chatId);
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  if (redis) {
    await redis.set(key, '1', { ex: REMINDED_IDEMPOTENCY_TTL_SECONDS });
  } else {
    devRemindedKeys.set(key, Date.now() + REMINDED_IDEMPOTENCY_TTL_SECONDS * 1000);
  }
}

export async function saveUserDraft(telegramUserId, rawText, redisOverride = undefined) {
  if (!isValidTelegramUserId(telegramUserId)) {
    throw new Error('INVALID_TELEGRAM_USER_ID');
  }
  const safeId = Number(telegramUserId);
  const cleanText = typeof rawText === 'string' ? rawText.trim().slice(0, MAX_DRAFT_CHARS) : '';
  if (!cleanText) {
    throw new Error('EMPTY_DRAFT');
  }

  const key = `${DRAFT_PREFIX}${safeId}`;
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  if (redis) {
    await redis.set(key, cleanText, { ex: DRAFT_TTL_SECONDS });
  } else {
    devDrafts.set(key, {
      text: cleanText,
      expiresAt: Date.now() + DRAFT_TTL_SECONDS * 1000,
    });
  }

  return { key, length: cleanText.length };
}

export async function getUserDraft(telegramUserId, redisOverride = undefined) {
  if (!isValidTelegramUserId(telegramUserId)) return null;
  const safeId = Number(telegramUserId);
  const key = `${DRAFT_PREFIX}${safeId}`;
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  if (redis) {
    const val = await redis.get(key);
    return typeof val === 'string' && val.trim() ? val : null;
  }

  const entry = devDrafts.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    devDrafts.delete(key);
    return null;
  }
  return entry.text;
}

function normalizeMetadataDeck(rawDeck) {
  if (!rawDeck || typeof rawDeck !== 'object' || Array.isArray(rawDeck)) {
    return null;
  }

  const rawName = typeof rawDeck.name === 'string' && rawDeck.name.trim()
    ? rawDeck.name
    : typeof rawDeck.title === 'string'
      ? rawDeck.title
      : '';
  const name = rawName.trim().slice(0, 160);
  if (!name) return null;

  const id =
    typeof rawDeck.id === 'string' && rawDeck.id.trim()
      ? rawDeck.id.trim().slice(0, 64)
      : typeof rawDeck.id === 'number' && Number.isFinite(rawDeck.id)
        ? String(rawDeck.id)
        : undefined;

  const parsedCount = Number(rawDeck.questionCount ?? rawDeck.count ?? 0);
  const questionCount =
    Number.isFinite(parsedCount) && parsedCount >= 0
      ? Math.min(5000, Math.round(parsedCount))
      : 0;

  const color =
    typeof rawDeck.color === 'string' && rawDeck.color.trim()
      ? rawDeck.color.trim().slice(0, 32)
      : 'indigo';

  const setSizeNum = Number(rawDeck.setSize);
  const setSize = Number.isFinite(setSizeNum)
    ? Math.min(100, Math.max(5, Math.round(setSizeNum)))
    : 20;

  const shareId =
    typeof rawDeck.shareId === 'string' && isValidShareId(rawDeck.shareId)
      ? rawDeck.shareId.trim()
      : undefined;

  const rawLastStudied = Number(rawDeck.lastStudied ?? rawDeck.sharedAt ?? rawDeck.createdAt);
  const lastStudied = Number.isFinite(rawLastStudied) && rawLastStudied > 0 ? Math.round(rawLastStudied) : undefined;

  return {
    ...(id ? { id } : {}),
    ...(shareId ? { shareId } : {}),
    ...(lastStudied ? { lastStudied } : {}),
    name,
    color,
    setSize,
    questionCount,
    questions: [],
    sharedAt: Date.now(),
  };
}

export function sanitizeSyncedDecksList(rawDecks) {
  if (!Array.isArray(rawDecks)) return [];
  const sortedRaw = [...rawDecks].sort((a, b) => {
    const aTs = Number(a?.lastStudied ?? a?.sharedAt ?? a?.createdAt ?? 0) || 0;
    const bTs = Number(b?.lastStudied ?? b?.sharedAt ?? b?.createdAt ?? 0) || 0;
    return bTs - aTs;
  });

  const sanitized = [];
  const seenKeys = new Set();
  let totalBytes = 2; // '[]'

  for (let i = 0; i < sortedRaw.length && sanitized.length < MAX_SYNCED_DECKS_PER_USER; i++) {
    const rawDeck = sortedRaw[i];
    if (!rawDeck || typeof rawDeck !== 'object' || Array.isArray(rawDeck)) continue;

    const normalizedRawDeck =
      typeof rawDeck.name === 'string' && rawDeck.name.trim()
        ? rawDeck
        : typeof rawDeck.title === 'string' && rawDeck.title.trim()
          ? { ...rawDeck, name: rawDeck.title.trim() }
          : rawDeck;

    let cleanDeck = null;
    const hasQuestions = Array.isArray(normalizedRawDeck.questions) && normalizedRawDeck.questions.length > 0;
    if (hasQuestions) {
      try {
        cleanDeck = sanitizeDeckForShare(normalizedRawDeck, { includeLeitnerMeta: true });
      } catch {
        cleanDeck = null;
      }
    }

    const metaDeck = normalizeMetadataDeck(normalizedRawDeck);
    if (!cleanDeck) {
      cleanDeck = metaDeck;
    } else if (metaDeck) {
      if (metaDeck.shareId) cleanDeck.shareId = metaDeck.shareId;
      if (metaDeck.lastStudied) cleanDeck.lastStudied = metaDeck.lastStudied;
    }
    if (!cleanDeck) continue;

    const dedupeKey = cleanDeck.id
      ? `id:${cleanDeck.id}`
      : `name:${cleanDeck.name.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) continue;

    let serialized = JSON.stringify(cleanDeck);
    let byteLen = Buffer.byteLength(serialized, 'utf8');

    if (byteLen > MAX_SHARE_PAYLOAD_BYTES || totalBytes + byteLen + 1 > MAX_USER_DECKS_PAYLOAD_BYTES) {
      if (metaDeck && cleanDeck.questions.length > 0) {
        cleanDeck = {
          ...metaDeck,
          questionCount: Math.max(metaDeck.questionCount, cleanDeck.questionCount),
        };
        serialized = JSON.stringify(cleanDeck);
        byteLen = Buffer.byteLength(serialized, 'utf8');
      }
    }

    if (byteLen > MAX_SHARE_PAYLOAD_BYTES) continue;
    if (totalBytes + byteLen + 1 > MAX_USER_DECKS_PAYLOAD_BYTES) continue;

    seenKeys.add(dedupeKey);
    sanitized.push(cleanDeck);
    totalBytes += byteLen + 1;
  }

  return sanitized;
}

export async function getUserDecks(telegramUserId, redisOverride = undefined) {
  if (!isValidTelegramUserId(telegramUserId)) return [];
  const safeId = Number(telegramUserId);
  const key = `${USER_DECKS_PREFIX}${safeId}`;
  const legacyKey = `${LEGACY_USER_DECKS_PREFIX}${safeId}`;
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  let rawValue = null;
  if (redis) {
    rawValue = await redis.get(key);
    if (!rawValue) {
      rawValue = await redis.get(legacyKey);
    }
  } else {
    rawValue = devUserDecks.get(key) || devUserDecks.get(legacyKey) || null;
  }

  if (!rawValue) return [];
  try {
    const parsed = typeof rawValue === 'string' ? JSON.parse(rawValue) : rawValue;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function upsertUserDecks(telegramUserId, rawDecks, redisOverride = undefined) {
  if (!isValidTelegramUserId(telegramUserId)) {
    throw new Error('INVALID_TELEGRAM_USER_ID');
  }

  const safeId = Number(telegramUserId);
  const key = `${USER_DECKS_PREFIX}${safeId}`;
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  let mergedInput = Array.isArray(rawDecks) ? rawDecks : [];
  const needsExistingQuestionMerge = mergedInput.some(
    (d) =>
      d &&
      typeof d === 'object' &&
      (!Array.isArray(d.questions) || (d.questions.length === 0 && Number(d.questionCount ?? d.count ?? 0) > 0))
  );

  if (needsExistingQuestionMerge) {
    try {
      const existingDecks = await getUserDecks(safeId, redis);
      if (existingDecks.length > 0) {
        const byId = new Map();
        const byName = new Map();
        for (const existing of existingDecks) {
          if (existing?.id) byId.set(String(existing.id), existing);
          if (existing?.name) byName.set(String(existing.name).trim().toLowerCase(), existing);
        }
        mergedInput = mergedInput.map((d) => {
          if (!d || typeof d !== 'object') return d;
          const incomingHasQs = Array.isArray(d.questions) && d.questions.length > 0;
          if (incomingHasQs) return d;
          const incomingCount = Number(d.questionCount ?? d.count ?? 0);
          if (Array.isArray(d.questions) && incomingCount === 0) return d;

          const existing =
            (d.id ? byId.get(String(d.id)) : null) ||
            (typeof d.name === 'string' ? byName.get(d.name.trim().toLowerCase()) : null);
          if (existing && Array.isArray(existing.questions) && existing.questions.length > 0) {
            return {
              ...d,
              questions: existing.questions,
              questionCount: Number.isFinite(incomingCount) && incomingCount > 0 ? incomingCount : existing.questionCount,
            };
          }
          return d;
        });
      }
    } catch {
      // Non-fatal fallback: continue with incoming list
    }
  }

  const sanitized = sanitizeSyncedDecksList(mergedInput);
  const serialized = JSON.stringify(sanitized);

  if (redis) {
    await redis.set(key, serialized, { ex: USER_DECKS_TTL_SECONDS });
  } else {
    devUserDecks.set(key, sanitized);
  }

  return sanitized;
}


