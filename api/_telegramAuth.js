import crypto from 'node:crypto';

/**
 * Verify Telegram Mini App WebApp.initData cryptographically using HMAC-SHA256 (WebAppData).
 */
export function verifyTelegramInitData(initDataRaw, botToken, maxAgeSeconds = 86400) {
  if (!initDataRaw || !botToken || typeof initDataRaw !== 'string') {
    return { valid: false, reason: 'MISSING_INPUT' };
  }

  let params;
  try {
    params = new URLSearchParams(initDataRaw);
  } catch {
    return { valid: false, reason: 'INVALID_QUERY' };
  }

  const hash = params.get('hash');
  const authDate = Number(params.get('auth_date'));
  if (!hash || !/^[0-9a-fA-F]{64}$/.test(hash) || !Number.isFinite(authDate)) {
    return { valid: false, reason: 'MISSING_HASH_OR_DATE' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const ageSec = nowSec - authDate;
  if (ageSec < -60 || ageSec > maxAgeSeconds) {
    return { valid: false, reason: 'EXPIRED_INIT_DATA' };
  }

  params.delete('hash');
  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const expectedBuf = Buffer.from(computedHash, 'hex');
  const providedBuf = Buffer.from(hash.toLowerCase(), 'hex');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  let user = null;
  const userRaw = params.get('user');
  if (userRaw) {
    try {
      user = JSON.parse(userRaw);
    } catch {
      return { valid: false, reason: 'INVALID_USER_JSON' };
    }
  }

  return { valid: true, user, authDate };
}

/**
 * Constant-time secret token verification for Telegram Webhook requests.
 */
export function verifyWebhookSecretToken(providedHeader, expectedSecret) {
  const expected = typeof expectedSecret === 'string' ? expectedSecret.trim() : '';
  if (!expected) {
    return { ok: false, status: 503, error: 'Webhook secret not configured' };
  }

  const provided = typeof providedHeader === 'string' ? providedHeader : '';
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { ok: false, status: 403, error: 'Forbidden' };
  }

  return { ok: true };
}

/**
 * Constant-time Authorization: Bearer <CRON_SECRET> verification for scheduled cron triggers.
 */
export function verifyCronAuthorization(authHeader, expectedSecret) {
  const expected = typeof expectedSecret === 'string' ? expectedSecret.trim() : '';
  if (!expected) {
    return { ok: false, status: 503, error: 'CRON_SECRET not configured' };
  }

  const raw = typeof authHeader === 'string' ? authHeader.trim() : '';
  const match = raw.match(/^Bearer\s+(.+)$/i);
  const provided = match ? match[1].trim() : '';

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }

  return { ok: true };
}

/**
 * Determine whether a browser Origin header is permitted to call API endpoints.
 */
export function isAllowedOrigin(originHeader, hostHeader) {
  if (!originHeader || typeof originHeader !== 'string') return false;
  const normalized = originHeader.trim().replace(/\/+$/, '');
  if (!normalized) return false;

  const configuredOrigins = new Set(
    [
      process.env.APP_URL,
      process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
      process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : '',
      ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
      'https://mastery-quiz-three.vercel.app',
      'https://web.telegram.org',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]
      .map((item) => (typeof item === 'string' ? item.trim().replace(/\/+$/, '') : ''))
      .filter(Boolean)
  );

  if (hostHeader && typeof hostHeader === 'string') {
    const cleanHost = hostHeader.trim();
    configuredOrigins.add(`https://${cleanHost}`);
    configuredOrigins.add(`http://${cleanHost}`);
  }

  if (configuredOrigins.has(normalized)) return true;

  try {
    const parsed = new URL(normalized);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.telegram.org') ||
        parsed.hostname.endsWith('.vercel.app') ||
        parsed.hostname.endsWith('.run.app'))
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

/**
 * Apply strict origin-checked CORS headers without wildcard + credentials conflicts.
 */
export function applySafeCors(req, res, methods = 'OPTIONS,POST') {
  const origin = req.headers?.origin;
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host;

  if (origin && isAllowedOrigin(origin, typeof host === 'string' ? host : undefined)) {
    res.setHeader('Access-Control-Allow-Origin', origin.trim().replace(/\/+$/, ''));
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, X-Requested-With, X-Telegram-Init-Data'
  );
}
