import crypto from 'node:crypto';
import { Redis } from '@upstash/redis';

export const SHARE_TTL_SECONDS = 604800; // 7 days
export const MAX_SHARE_PAYLOAD_BYTES = 512 * 1024;
const SHARE_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const SHARE_ID_LENGTH = 8;

const devFallbackStore = new Map();

let cachedRedisClient = null;
let cachedRedisSignature = '';

export function resolveRedisClient() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();

  if (url && token) {
    const signature = `${url}:${token.length}`;
    if (!cachedRedisClient || cachedRedisSignature !== signature) {
      cachedRedisClient = new Redis({ url, token });
      cachedRedisSignature = signature;
    }
    return cachedRedisClient;
  }

  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  if (isProd) {
    throw new Error('REDIS_NOT_CONFIGURED');
  }

  return null;
}

export function generateShareId(length = SHARE_ID_LENGTH) {
  const bytes = crypto.randomBytes(length);
  let id = '';
  for (let i = 0; i < length; i++) {
    id += SHARE_ID_ALPHABET[bytes[i] % SHARE_ID_ALPHABET.length];
  }
  return id;
}

export function isValidShareId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(id.trim());
}

export function sanitizeDeckForShare(input, options = {}) {
  const includeLeitnerMeta = Boolean(options?.includeLeitnerMeta);
  const rawDeck = input && typeof input === 'object' && input.deck && typeof input.deck === 'object'
    ? input.deck
    : input;

  if (!rawDeck || typeof rawDeck !== 'object' || Array.isArray(rawDeck)) {
    const err = new Error('INVALID_DECK');
    err.statusCode = 400;
    throw err;
  }

  const name = typeof rawDeck.name === 'string' ? rawDeck.name.trim().slice(0, 160) : '';
  if (!name) {
    const err = new Error('INVALID_DECK_NAME');
    err.statusCode = 400;
    throw err;
  }

  const rawQuestions = Array.isArray(rawDeck.questions) ? rawDeck.questions : [];
  const sanitizedQuestions = [];

  for (let i = 0; i < rawQuestions.length && sanitizedQuestions.length < 500; i++) {
    const q = rawQuestions[i];
    if (!q || typeof q !== 'object') continue;

    const text = typeof q.text === 'string'
      ? q.text.trim().slice(0, 2000)
      : typeof q.stem === 'string'
        ? q.stem.trim().slice(0, 2000)
        : '';

    const options = Array.isArray(q.options)
      ? q.options
          .map((opt) => (typeof opt === 'string' ? opt.trim().slice(0, 1000) : String(opt ?? '').trim().slice(0, 1000)))
          .filter(Boolean)
          .slice(0, 8)
      : [];

    if (!text || options.length < 2) continue;

    let correctIndex = 0;
    if (typeof q.correctIndex === 'number' && Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < options.length) {
      correctIndex = q.correctIndex;
    } else if (typeof q.correctAnswer === 'string') {
      const idx = options.indexOf(q.correctAnswer.trim());
      if (idx >= 0) correctIndex = idx;
    }

    const difficulty =
      q.difficulty === 'oson' || q.difficulty === 'orta' || q.difficulty === 'qiyin'
        ? q.difficulty
        : 'orta';

    const topic = typeof q.topic === 'string' && q.topic.trim()
      ? q.topic.trim().slice(0, 100)
      : null;

    const rawBox = Number(q.box ?? q.leitnerBox);
    const box = rawBox === 1 || rawBox === 2 || rawBox === 3 ? rawBox : undefined;
    const rawNextDue = Number(q.nextDueAt ?? q.nextReviewAt);
    const nextDueAt = Number.isFinite(rawNextDue) && rawNextDue > 0 ? Math.round(rawNextDue) : undefined;
    const rawExplanation =
      typeof q.explanation === 'string' && q.explanation.trim()
        ? q.explanation.trim().slice(0, 200)
        : typeof q.sourceSnippet === 'string' && q.sourceSnippet.trim()
          ? q.sourceSnippet.trim().slice(0, 200)
          : undefined;

    sanitizedQuestions.push({
      id: typeof q.id === 'string' && q.id.trim() ? q.id.trim().slice(0, 64) : `q_${i + 1}`,
      text,
      options,
      correctIndex,
      difficulty,
      topic,
      ...(includeLeitnerMeta && box ? { box } : {}),
      ...(includeLeitnerMeta && nextDueAt ? { nextDueAt } : {}),
      ...(rawExplanation ? { explanation: rawExplanation } : {}),
    });
  }

  if (sanitizedQuestions.length === 0) {
    const err = new Error('EMPTY_DECK');
    err.statusCode = 400;
    throw err;
  }

  const color = typeof rawDeck.color === 'string' && rawDeck.color.trim()
    ? rawDeck.color.trim().slice(0, 32)
    : 'indigo';

  const setSizeNum = Number(rawDeck.setSize);
  const setSize = Number.isFinite(setSizeNum) ? Math.min(100, Math.max(5, Math.round(setSizeNum))) : 20;

  const sourceId = typeof rawDeck.id === 'string' && rawDeck.id.trim()
    ? rawDeck.id.trim().slice(0, 64)
    : undefined;

  return {
    ...(sourceId ? { id: sourceId } : {}),
    name,
    color,
    setSize,
    questionCount: sanitizedQuestions.length,
    questions: sanitizedQuestions,
    sharedAt: Date.now(),
  };
}

export async function createSharedDeck(payload, redisOverride = undefined) {
  const sanitizedDeck = sanitizeDeckForShare(payload);
  const serialized = JSON.stringify(sanitizedDeck);

  if (Buffer.byteLength(serialized, 'utf8') > MAX_SHARE_PAYLOAD_BYTES) {
    const err = new Error('PAYLOAD_TOO_LARGE');
    err.statusCode = 413;
    throw err;
  }

  const shareId = generateShareId(SHARE_ID_LENGTH);
  const key = `share:${shareId}`;
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  if (redis) {
    await redis.set(key, serialized, { ex: SHARE_TTL_SECONDS });
  } else {
    console.warn('[Share API] Upstash Redis env vars not set in dev; using ephemeral in-memory fallback.');
    devFallbackStore.set(key, {
      value: serialized,
      expiresAt: Date.now() + SHARE_TTL_SECONDS * 1000,
    });
  }

  return { shareId };
}

const INLINE_SHARE_CACHE_TTL_MS = 60 * 60 * 1000;
const inlineShareSeenCache = new Map();

export async function ensureInlineSharedDeck(ownerUserId, payload, redisOverride = undefined) {
  const sanitizedDeck = sanitizeDeckForShare(payload);
  const serialized = JSON.stringify(sanitizedDeck);

  if (Buffer.byteLength(serialized, 'utf8') > MAX_SHARE_PAYLOAD_BYTES) {
    const err = new Error('PAYLOAD_TOO_LARGE');
    err.statusCode = 413;
    throw err;
  }

  const fingerprint = crypto
    .createHash('sha256')
    .update(`${String(ownerUserId || '0')}:${sanitizedDeck.id || ''}:${sanitizedDeck.name}:${sanitizedDeck.questionCount}:${sanitizedDeck.questions[0]?.text || ''}`)
    .digest('base64url')
    .slice(0, 12);
  const shareId = `il_${fingerprint}`;
  const key = `share:${shareId}`;

  const now = Date.now();
  const cachedAt = inlineShareSeenCache.get(key);
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  if (redis) {
    if (!cachedAt || now - cachedAt > INLINE_SHARE_CACHE_TTL_MS) {
      await redis.set(key, serialized, { ex: SHARE_TTL_SECONDS });
      if (inlineShareSeenCache.size >= 500) {
        const firstKey = inlineShareSeenCache.keys().next().value;
        if (firstKey) inlineShareSeenCache.delete(firstKey);
      }
      inlineShareSeenCache.set(key, now);
    }
  } else {
    devFallbackStore.set(key, {
      value: serialized,
      expiresAt: now + SHARE_TTL_SECONDS * 1000,
    });
  }

  return { shareId, deck: sanitizedDeck };
}

export async function getSharedDeck(rawId, redisOverride = undefined) {
  const id = typeof rawId === 'string' ? rawId.trim() : '';
  if (!isValidShareId(id)) {
    const err = new Error('INVALID_SHARE_ID');
    err.statusCode = 400;
    throw err;
  }

  const key = `share:${id}`;
  const redis = redisOverride !== undefined ? redisOverride : resolveRedisClient();

  let rawValue = null;
  if (redis) {
    rawValue = await redis.get(key);
  } else {
    const entry = devFallbackStore.get(key);
    if (entry) {
      if (Date.now() > entry.expiresAt) {
        devFallbackStore.delete(key);
      } else {
        rawValue = entry.value;
      }
    }
  }

  if (rawValue === null || rawValue === undefined) {
    return null;
  }

  if (typeof rawValue === 'string') {
    const parsed = JSON.parse(rawValue);
    return parsed && typeof parsed === 'object' ? { ...parsed, shareId: id } : parsed;
  }

  if (typeof rawValue === 'object') {
    return { ...rawValue, shareId: id };
  }

  return null;
}
