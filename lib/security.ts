import crypto from 'crypto';
import { getSessionSecret, safeEqualStrings } from './serverAuth.js';

export interface RateLimitPolicy {
  scope: string;
  maxRequests: number;
  windowMs: number;
  message?: string;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

// Consistent rate limits across Express (server.ts) and Vercel Serverless (api/*.ts)
export const RATE_LIMITS = {
  enquirySubmit: {
    scope: 'enquiry-submit',
    maxRequests: 10,
    windowMs: 10 * 60_000,
    message: 'Too many enquiries submitted from this network. Please wait a few minutes and try again.',
  },
  adminCaptcha: {
    scope: 'admin-captcha',
    maxRequests: 20,
    windowMs: 60_000,
    message: 'Too many verification code requests. Please wait a moment and try again.',
  },
  adminLogin: {
    scope: 'admin-login',
    maxRequests: 8,
    windowMs: 10 * 60_000,
    message: 'Too many login attempts. Please wait a few minutes before trying again.',
  },
  adminSetup: {
    scope: 'admin-setup',
    maxRequests: 5,
    windowMs: 15 * 60_000,
    message: 'Too many setup attempts. Please wait before trying again.',
  },
  adminAuthMeta: {
    scope: 'admin-auth-meta',
    maxRequests: 40,
    windowMs: 60_000,
    message: 'Too many session check requests. Please slow down and try again.',
  },
  adminRead: {
    scope: 'admin-read',
    maxRequests: 60,
    windowMs: 60_000,
    message: 'Too many dashboard requests. Please wait a moment and try again.',
  },
  adminWrite: {
    scope: 'admin-write',
    maxRequests: 60,
    windowMs: 60_000,
    message: 'Too many changes submitted too quickly. Please wait a moment and try again.',
  },
  adminMediaUpload: {
    scope: 'admin-media-upload',
    maxRequests: 25,
    windowMs: 60_000,
    message: 'Too many image uploads in a short time. Please wait a minute and try again.',
  },
  adminMediaImport: {
    scope: 'admin-media-import',
    maxRequests: 15,
    windowMs: 60_000,
    message: 'Too many image import requests. Please wait a minute and try again.',
  },
  portalCaptcha: {
    scope: 'portal-captcha',
    maxRequests: 30,
    windowMs: 60_000,
    message: 'Too many verification code requests. Please wait a moment and try again.',
  },
  portalLogin: {
    scope: 'portal-login',
    maxRequests: 10,
    windowMs: 10 * 60_000,
    message: 'Too many login attempts. Please wait a few minutes before trying again.',
  },
  portalAuthMeta: {
    scope: 'portal-auth-meta',
    maxRequests: 50,
    windowMs: 60_000,
    message: 'Too many session check requests. Please slow down and try again.',
  },
  portalRead: {
    scope: 'portal-read',
    maxRequests: 90,
    windowMs: 60_000,
    message: 'Too many portal requests. Please wait a moment and try again.',
  },
  portalWrite: {
    scope: 'portal-write',
    maxRequests: 45,
    windowMs: 60_000,
    message: 'Too many changes submitted too quickly. Please wait a moment and try again.',
  },
} as const satisfies Record<string, RateLimitPolicy>;

const MAX_RATE_BUCKETS = 5000;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function pruneRateBuckets(now: number): void {
  for (const [key, bucket] of rateBuckets.entries()) {
    if (bucket.resetAt <= now) {
      rateBuckets.delete(key);
    }
  }
  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    const excess = rateBuckets.size - MAX_RATE_BUCKETS;
    const keys = rateBuckets.keys();
    for (let i = 0; i < excess; i += 1) {
      const next = keys.next();
      if (next.done) break;
      rateBuckets.delete(next.value);
    }
  }
}

export function getClientIp(
  headers?: Record<string, string | string[] | undefined>,
  fallbackIp?: string,
): string {
  const safeHeaders = headers || {};
  const xff = safeHeaders['x-forwarded-for'];
  const xffVal = Array.isArray(xff) ? xff[0] : xff;
  if (typeof xffVal === 'string' && xffVal.trim()) {
    const first = xffVal.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = safeHeaders['x-real-ip'] || safeHeaders['cf-connecting-ip'];
  const realIpVal = Array.isArray(realIp) ? realIp[0] : realIp;
  if (typeof realIpVal === 'string' && realIpVal.trim()) {
    return realIpVal.trim().slice(0, 64);
  }
  return (fallbackIp || 'unknown').trim().slice(0, 64) || 'unknown';
}

export function checkRateLimit(
  policy: RateLimitPolicy,
  identifier: string,
  now: number = Date.now(),
): RateLimitResult {
  if (rateBuckets.size > 500) {
    pruneRateBuckets(now);
  }
  const key = `${policy.scope}:${identifier || 'unknown'}`;
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + policy.windowMs;
    rateBuckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      limit: policy.maxRequests,
      remaining: Math.max(0, policy.maxRequests - 1),
      resetAt,
      retryAfterSeconds: 0,
    };
  }
  if (existing.count >= policy.maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return {
      allowed: false,
      limit: policy.maxRequests,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfterSeconds,
    };
  }
  existing.count += 1;
  return {
    allowed: true,
    limit: policy.maxRequests,
    remaining: Math.max(0, policy.maxRequests - existing.count),
    resetAt: existing.resetAt,
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitsForTest(): void {
  rateBuckets.clear();
}

export function setRateLimitHeaders(
  res: { setHeader: (name: string, value: string) => void },
  result: RateLimitResult,
): void {
  res.setHeader('X-RateLimit-Limit', String(result.limit));
  res.setHeader('X-RateLimit-Remaining', String(result.remaining));
  res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
  }
}

// Stateless HMAC-signed visual CAPTCHA (works cleanly across both Express and Vercel Serverless)
export const CAPTCHA_TTL_MS = 5 * 60_000; // 5 minutes
const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CAPTCHA_LENGTH = 6;
const MAX_USED_CAPTCHAS = 5000;
const usedCaptchaJtis = new Map<string, number>();

interface CaptchaPayload {
  jti: string;
  answerHash: string;
  exp: number;
}

export interface CaptchaChallenge {
  captchaToken: string;
  imageDataUrl: string;
  expiresAt: number;
}

function normalizeCaptchaAnswer(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

function hashCaptchaAnswer(jti: string, answer: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`captcha:${jti}:${normalizeCaptchaAnswer(answer)}`)
    .digest('hex');
}

function generateCaptchaCode(): string {
  let code = '';
  for (let i = 0; i < CAPTCHA_LENGTH; i += 1) {
    code += CAPTCHA_ALPHABET[crypto.randomInt(0, CAPTCHA_ALPHABET.length)];
  }
  return code;
}

function renderCaptchaSvgDataUrl(code: string): string {
  const width = 200;
  const height = 56;
  const colors = ['#3B1286', '#5420B8', '#4338CA', '#6D28D9', '#2E1065'];

  // Subtle geometric distraction lines
  const lines: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const x1 = crypto.randomInt(0, 40);
    const y1 = crypto.randomInt(6, height - 6);
    const cx = crypto.randomInt(60, 140);
    const cy = crypto.randomInt(4, height - 4);
    const x2 = crypto.randomInt(width - 40, width);
    const y2 = crypto.randomInt(6, height - 6);
    const stroke = colors[crypto.randomInt(0, colors.length)];
    lines.push(
      `<path d="M${x1},${y1} Q${cx},${cy} ${x2},${y2}" fill="none" stroke="${stroke}" stroke-opacity="0.22" stroke-width="1.6"/>`,
    );
  }

  // Light noise dots
  const dots: string[] = [];
  for (let i = 0; i < 24; i += 1) {
    const cx = crypto.randomInt(6, width - 6);
    const cy = crypto.randomInt(6, height - 6);
    const r = crypto.randomInt(1, 3);
    const fill = colors[crypto.randomInt(0, colors.length)];
    dots.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" fill-opacity="0.18"/>`);
  }

  // Slightly rotated, offset monospace characters
  const chars: string[] = [];
  const startX = 24;
  const stepX = 29;
  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i];
    const x = startX + i * stepX + crypto.randomInt(-3, 4);
    const y = 36 + crypto.randomInt(-5, 6);
    const rot = crypto.randomInt(-18, 19);
    const size = crypto.randomInt(24, 29);
    const fill = colors[crypto.randomInt(0, colors.length)];
    chars.push(
      `<text x="${x}" y="${y}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${size}" font-weight="800" fill="${fill}" text-anchor="middle" transform="rotate(${rot} ${x} ${y})">${ch}</text>`,
    );
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" rx="8" fill="#F7F3FF"/>`,
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="7.5" fill="none" stroke="#E0D7F5"/>`,
    ...dots,
    ...lines,
    ...chars,
    `</svg>`,
  ].join('');

  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function pruneUsedCaptchas(now: number): void {
  for (const [jti, exp] of usedCaptchaJtis.entries()) {
    if (exp <= now) usedCaptchaJtis.delete(jti);
  }
  if (usedCaptchaJtis.size > MAX_USED_CAPTCHAS) {
    const excess = usedCaptchaJtis.size - MAX_USED_CAPTCHAS;
    const keys = usedCaptchaJtis.keys();
    for (let i = 0; i < excess; i += 1) {
      const next = keys.next();
      if (next.done) break;
      usedCaptchaJtis.delete(next.value);
    }
  }
}

export function createCaptchaChallenge(now: number = Date.now()): CaptchaChallenge {
  const code = generateCaptchaCode();
  const jti = crypto.randomBytes(12).toString('hex');
  const exp = now + CAPTCHA_TTL_MS;
  const payload: CaptchaPayload = {
    jti,
    answerHash: hashCaptchaAnswer(jti, code),
    exp,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`captcha-sig:${body}`)
    .digest('base64url');

  return {
    captchaToken: `${body}.${sig}`,
    imageDataUrl: renderCaptchaSvgDataUrl(code),
    expiresAt: exp,
  };
}

export function verifyCaptchaChallenge(
  captchaToken: unknown,
  captchaAnswer: unknown,
  now: number = Date.now(),
): { ok: true } | { ok: false; error: string } {
  if (typeof captchaToken !== 'string' || !captchaToken.trim()) {
    return { ok: false, error: 'Security verification code is missing. Refresh and try again.' };
  }
  if (typeof captchaAnswer !== 'string' || !normalizeCaptchaAnswer(captchaAnswer)) {
    return { ok: false, error: 'Enter the security verification code shown above.' };
  }

  const parts = captchaToken.trim().split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'Invalid security verification code. Refresh and try again.' };
  }
  const [body, sig] = parts;
  if (!body || !sig) {
    return { ok: false, error: 'Invalid security verification code. Refresh and try again.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`captcha-sig:${body}`)
    .digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) {
    return { ok: false, error: 'Invalid security verification code. Refresh and try again.' };
  }

  let parsed: CaptchaPayload;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as CaptchaPayload;
  } catch {
    return { ok: false, error: 'Invalid security verification code. Refresh and try again.' };
  }

  if (!parsed.jti || !parsed.answerHash || typeof parsed.exp !== 'number') {
    return { ok: false, error: 'Invalid security verification code. Refresh and try again.' };
  }

  pruneUsedCaptchas(now);
  if (parsed.exp <= now) {
    return { ok: false, error: 'Security verification code expired. Please enter the new code.' };
  }
  if (usedCaptchaJtis.has(parsed.jti)) {
    return { ok: false, error: 'Security verification code already used. Please enter the new code.' };
  }

  const candidateHash = hashCaptchaAnswer(parsed.jti, captchaAnswer);
  if (!safeEqualStrings(candidateHash, parsed.answerHash)) {
    // Invalidate on wrong guess so bots cannot brute-force a single challenge image
    usedCaptchaJtis.set(parsed.jti, parsed.exp);
    return { ok: false, error: 'Incorrect security code. Please enter the new code.' };
  }

  // Single-use invalidation prevents replay attacks
  usedCaptchaJtis.set(parsed.jti, parsed.exp);
  return { ok: true };
}

export function resetUsedCaptchasForTest(): void {
  usedCaptchaJtis.clear();
}
