import { useCallback, useEffect, useMemo, useState } from 'react';

export type NewsCategory = 'feature' | 'improvement' | 'fix';

export interface NewsLocalizedText {
  en: string;
  uz: string;
}

export interface NewsItem {
  id: string;
  date: string;
  category: NewsCategory;
  title: NewsLocalizedText;
  summary: NewsLocalizedText;
}

export const LAST_SEEN_NEWS_ID_KEY = 'mq_last_seen_news_id';
export const CACHED_NEWS_STORAGE_KEY = 'mq_cached_news_v1';
export const NEWS_UPDATED_EVENT = 'masteryquiz:news-updated';

const BUILD_ID: string =
  typeof __BUILD_ID__ !== 'undefined' && __BUILD_ID__ ? __BUILD_ID__ : 'dev';

const VALID_CATEGORIES = new Set<NewsCategory>(['feature', 'improvement', 'fix']);

export const FALLBACK_NEWS_ITEMS: NewsItem[] = [
  {
    id: '2026-12-10-semantic-link-navigation',
    date: '2026-12-10',
    category: 'improvement',
    title: {
      en: 'Semantic Navigation & Faster Routing',
      uz: 'Semantik navigatsiya va tezkor ötişlar',
    },
    summary: {
      en: 'Upgraded primary navigation to semantic <Link> routing for instant transitions, keyboard accessibility, and cleaner URL syncing across desktop and Telegram Mini App.',
      uz: "Asosiy navigatsiya semantik <Link> yöllanmalariga ötkazildi — bu tezkor ötişlar, klaviatura qulayligi va Telegram Mini App içida aniq URL sinxronizatsiyasini ta'minlaydi.",
    },
  },
  {
    id: '2026-12-09-ai-generator-504-fix',
    date: '2026-12-09',
    category: 'fix',
    title: {
      en: 'AI Question Generator 504 Timeout Fix',
      uz: 'AI Savol Generatorida 504 kutiş xatosi tuzatildi',
    },
    summary: {
      en: 'Eliminated 504 timeouts when generating 15 Hard HEMIS questions by routing serverless functions to iad1 and switching to fast-first parallel generation.',
      uz: 'Serverless funksiyalar iad1 mintaqasiga ötkazilib, tezkor parallel generatsiya joriy etilgani sababli 15 ta Qiyin HEMIS savolini yaratişdagi 504 xatosi bartaraf etildi.',
    },
  },
  {
    id: '2026-12-08-sessiya-survival-mode',
    date: '2026-12-08',
    category: 'feature',
    title: {
      en: 'Sessiya Survival Offline Mode & Question Flagging',
      uz: 'Sessiya Omon Qoliş Rejimi va savol bayroqçasi',
    },
    summary: {
      en: 'Pre-caches the next 50 questions locally for unstable exam-week Wi-Fi and adds quick anti-lottery question flagging directly inside study sessions.',
      uz: 'Imtihon haftasidagi zaif internetda ham testlar töxtab qolmasligi uçun keyingi 50 ta savolni oflayn saqlaydi hamda xato savollarni tez belgilab qöyiş imkonini beradi.',
    },
  },
  {
    id: '2026-12-07-financial-shield',
    date: '2026-12-07',
    category: 'feature',
    title: {
      en: 'Financial Shield (Scholarship & Loan Guard)',
      uz: 'Moliyaviy Qalqon (Stipendiya va kredit himoyasi)',
    },
    summary: {
      en: 'Monitors your GPA (2.0–5.0), monthly stipend status, and subject count with real-time risk alerts and projected GPA calculations after simulated exams.',
      uz: "Joriy GPA (2.0–5.0), oylik stipendiya holati va fanlar soniga qarab davlat stipendiyasi hamda ta'lim krediti qoplami xavfini real vaqtda kuzatadi.",
    },
  },
];

let memoryNewsCache: NewsItem[] | null = null;
let inFlightNewsFetch: Promise<NewsItem[]> | null = null;

function sanitizeNewsItems(raw: unknown): NewsItem[] {
  if (!Array.isArray(raw)) return [];
  const valid: NewsItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const date = typeof obj.date === 'string' ? obj.date.trim() : '';
    const category = VALID_CATEGORIES.has(obj.category as NewsCategory)
      ? (obj.category as NewsCategory)
      : 'improvement';
    const titleObj = obj.title as Record<string, unknown> | undefined;
    const summaryObj = obj.summary as Record<string, unknown> | undefined;
    const titleEn = typeof titleObj?.en === 'string' ? titleObj.en.trim() : '';
    const titleUz = typeof titleObj?.uz === 'string' ? titleObj.uz.trim() : '';
    const summaryEn = typeof summaryObj?.en === 'string' ? summaryObj.en.trim() : '';
    const summaryUz = typeof summaryObj?.uz === 'string' ? summaryObj.uz.trim() : '';

    if (!id || (!titleEn && !titleUz) || (!summaryEn && !summaryUz)) continue;

    valid.push({
      id,
      date,
      category,
      title: {
        en: titleEn || titleUz,
        uz: titleUz || titleEn,
      },
      summary: {
        en: summaryEn || summaryUz,
        uz: summaryUz || summaryEn,
      },
    });
  }
  return valid;
}

export function getCachedNews(): NewsItem[] {
  if (memoryNewsCache && memoryNewsCache.length > 0) {
    return memoryNewsCache;
  }
  try {
    const raw = localStorage.getItem(CACHED_NEWS_STORAGE_KEY);
    if (raw) {
      const parsed = sanitizeNewsItems(JSON.parse(raw));
      if (parsed.length > 0) {
        memoryNewsCache = parsed;
        return parsed;
      }
    }
  } catch {}
  return FALLBACK_NEWS_ITEMS;
}

function writeNewsCache(items: NewsItem[]): void {
  memoryNewsCache = items;
  try {
    localStorage.setItem(CACHED_NEWS_STORAGE_KEY, JSON.stringify(items));
  } catch {}
}

export function getLastSeenNewsId(): string | null {
  try {
    return localStorage.getItem(LAST_SEEN_NEWS_ID_KEY);
  } catch {
    return null;
  }
}

export function markNewsAsSeen(newsId?: string | null): void {
  const targetId = newsId || getCachedNews()[0]?.id;
  if (!targetId) return;
  try {
    localStorage.setItem(LAST_SEEN_NEWS_ID_KEY, targetId);
    window.dispatchEvent(new Event(NEWS_UPDATED_EVENT));
  } catch {}
}

export function getUnreadNewsCount(items: NewsItem[], lastSeenId: string | null = getLastSeenNewsId()): number {
  const latestId = items[0]?.id;
  if (!latestId || latestId === lastSeenId) return 0;
  if (!lastSeenId) return items.length;
  const seenIdx = items.findIndex((item) => item.id === lastSeenId);
  return seenIdx >= 0 ? seenIdx : items.length;
}

export function hasUnreadNews(items: NewsItem[], lastSeenId: string | null = getLastSeenNewsId()): boolean {
  const latestId = items[0]?.id;
  return Boolean(latestId && latestId !== lastSeenId);
}

export function isNewsItemUnread(
  index: number,
  items: NewsItem[],
  lastSeenId: string | null = getLastSeenNewsId()
): boolean {
  const unreadCount = getUnreadNewsCount(items, lastSeenId);
  return index < unreadCount;
}

export async function fetchLatestNews(options?: { force?: boolean }): Promise<{
  items: NewsItem[];
  fromCache: boolean;
}> {
  if (!options?.force && memoryNewsCache && memoryNewsCache.length > 0) {
    return { items: memoryNewsCache, fromCache: false };
  }

  if (inFlightNewsFetch) {
    const items = await inFlightNewsFetch;
    return { items, fromCache: false };
  }

  inFlightNewsFetch = (async () => {
    try {
      const response = await fetch(`/news.json?v=${encodeURIComponent(BUILD_ID)}`, {
        cache: 'no-cache',
      });
      if (!response.ok) {
        throw new Error(`HTTP_${response.status}`);
      }
      const data = await response.json();
      const valid = sanitizeNewsItems(data);
      if (valid.length > 0) {
        writeNewsCache(valid);
        window.dispatchEvent(new Event(NEWS_UPDATED_EVENT));
        return valid;
      }
    } catch {
      // Offline / Sessiya Survival Mode fallback
    } finally {
      inFlightNewsFetch = null;
    }
    return getCachedNews();
  })();

  const items = await inFlightNewsFetch;
  return {
    items,
    fromCache: !navigator.onLine,
  };
}

export function useLatestNews() {
  const [items, setItems] = useState<NewsItem[]>(() => getCachedNews());
  const [lastSeenId, setLastSeenId] = useState<string | null>(() => getLastSeenNewsId());
  const [isFromCache, setIsFromCache] = useState(false);

  useEffect(() => {
    let active = true;
    fetchLatestNews().then(({ items: latest, fromCache }) => {
      if (!active) return;
      setItems(latest);
      setIsFromCache(fromCache);
    });

    const syncState = () => {
      setItems(getCachedNews());
      setLastSeenId(getLastSeenNewsId());
    };

    window.addEventListener(NEWS_UPDATED_EVENT, syncState);
    window.addEventListener('storage', syncState);
    return () => {
      active = false;
      window.removeEventListener(NEWS_UPDATED_EVENT, syncState);
      window.removeEventListener('storage', syncState);
    };
  }, []);

  const unreadCount = useMemo(
    () => getUnreadNewsCount(items, lastSeenId),
    [items, lastSeenId]
  );

  const markAllSeen = useCallback(() => {
    if (items[0]?.id) {
      markNewsAsSeen(items[0].id);
    }
  }, [items]);

  return {
    items,
    lastSeenId,
    unreadCount,
    hasUnread: unreadCount > 0,
    isFromCache,
    markAllSeen,
  };
}
