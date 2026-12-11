import { dataService } from './dataService';
import { getTelegramInitData } from './telegramService';

export interface TelegramHabitProfile {
  reminderEnabled: boolean;
  preferredTime: string;
  timezoneOffsetMinutes: number;
  dueCount: number;
  settingsUpdatedAt: number;
}

let pendingSyncTimer: ReturnType<typeof setTimeout> | null = null;
let pendingDeckSyncTimer: ReturnType<typeof setTimeout> | null = null;

function mergeServerProfileIfNewer(profile: TelegramHabitProfile | null | undefined) {
  if (!profile) return;
  const current = dataService.getSettings();
  const localTs = current.reminderSettingsUpdatedAt || 0;
  if (
    typeof profile.settingsUpdatedAt === 'number' &&
    profile.settingsUpdatedAt > localTs
  ) {
    dataService.updateSettings({
      dailyReminderEnabled: profile.reminderEnabled,
      dailyReminderTime: profile.preferredTime,
      timezoneOffsetMinutes: profile.timezoneOffsetMinutes,
      reminderSettingsUpdatedAt: profile.settingsUpdatedAt,
    });
  }
}

export async function fetchTelegramHabitProfile(): Promise<TelegramHabitProfile | null> {
  const tgInitData = getTelegramInitData();
  if (!tgInitData) return null;

  try {
    const res = await fetch('/api/telegram/habit-sync', {
      method: 'GET',
      headers: {
        'x-telegram-init-data': tgInitData,
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.ok && data?.profile) {
      mergeServerProfileIfNewer(data.profile);
      return data.profile as TelegramHabitProfile;
    }
  } catch {
    // Non-blocking background sync
  }
  return null;
}

export async function syncDecksToTelegram(options?: {
  includeCloud?: boolean;
  skipIfEmpty?: boolean;
}): Promise<{ ok: boolean; count: number } | null> {
  const tgInitData = getTelegramInitData();
  if (!tgInitData) return null;

  try {
    const decks = await dataService.getSyncableDecks(Boolean(options?.includeCloud));
    if (options?.skipIfEmpty && decks.length === 0) {
      return null;
    }
    const res = await fetch('/api/telegram/sync-decks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-telegram-init-data': tgInitData,
      },
      body: JSON.stringify({ decks }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.ok) {
      return {
        ok: true,
        count: Number(data.count ?? decks.length),
      };
    }
  } catch {
    // Non-blocking background sync
  }
  return null;
}

export function scheduleDecksSync(options?: {
  includeCloud?: boolean;
  skipIfEmpty?: boolean;
  delayMs?: number;
}) {
  if (typeof window === 'undefined') return;
  if (!getTelegramInitData()) return;

  if (pendingDeckSyncTimer) {
    clearTimeout(pendingDeckSyncTimer);
  }
  pendingDeckSyncTimer = setTimeout(() => {
    pendingDeckSyncTimer = null;
    syncDecksToTelegram(options).catch(() => {});
  }, options?.delayMs ?? 450);
}

export async function syncHabitStateToTelegram(options?: {
  includeReminderSettings?: boolean;
  includeCloud?: boolean;
}): Promise<TelegramHabitProfile | null> {
  const tgInitData = getTelegramInitData();
  if (!tgInitData) return null;

  try {
    const settings = dataService.getSettings();
    const [summary, decks] = await Promise.all([
      dataService.getDueCardsSummary(Boolean(options?.includeCloud)),
      dataService.getSyncableDecks(Boolean(options?.includeCloud)),
    ]);
    const timezoneOffsetMinutes =
      typeof Date !== 'undefined'
        ? -new Date().getTimezoneOffset()
        : settings.timezoneOffsetMinutes;

    const payload: Record<string, unknown> = {
      dueTimestamps: summary.dueTimestamps,
      totalTrackedCards: summary.totalTrackedCards,
      timezoneOffsetMinutes,
      language: settings.language,
      decks,
    };

    if (options?.includeReminderSettings) {
      payload.reminderEnabled = settings.dailyReminderEnabled;
      payload.preferredTime = settings.dailyReminderTime;
      payload.settingsUpdatedAt = settings.reminderSettingsUpdatedAt || Date.now();
    } else if (settings.reminderSettingsUpdatedAt) {
      payload.reminderEnabled = settings.dailyReminderEnabled;
      payload.preferredTime = settings.dailyReminderTime;
      payload.settingsUpdatedAt = settings.reminderSettingsUpdatedAt;
    }

    const res = await fetch('/api/telegram/habit-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-telegram-init-data': tgInitData,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.ok && data?.profile) {
      if (!options?.includeReminderSettings) {
        mergeServerProfileIfNewer(data.profile);
      }
      return data.profile as TelegramHabitProfile;
    }
  } catch {
    // Non-blocking background sync
  }
  return null;
}

export function scheduleHabitSync(options?: {
  includeReminderSettings?: boolean;
  includeCloud?: boolean;
  delayMs?: number;
}) {
  if (typeof window === 'undefined') return;
  if (!getTelegramInitData()) return;

  if (pendingSyncTimer) {
    clearTimeout(pendingSyncTimer);
  }
  pendingSyncTimer = setTimeout(() => {
    pendingSyncTimer = null;
    syncHabitStateToTelegram(options).catch(() => {});
  }, options?.delayMs ?? 1200);
}
