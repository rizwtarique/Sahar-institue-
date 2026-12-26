import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  CAPTCHA_TTL_MS,
  checkRateLimit,
  createCaptchaChallenge,
  getClientIp,
  resetRateLimitsForTest,
  resetUsedCaptchasForTest,
  setRateLimitHeaders,
  verifyCaptchaChallenge,
} from './security';

test('getClientIp extracts first forwarded IP and falls back safely', () => {
  assert.equal(getClientIp({ 'x-forwarded-for': '203.0.113.5, 10.0.0.1' }), '203.0.113.5');
  assert.equal(getClientIp({ 'x-real-ip': '198.51.100.8' }), '198.51.100.8');
  assert.equal(getClientIp({}, '127.0.0.1'), '127.0.0.1');
  assert.equal(getClientIp(undefined, undefined), 'unknown');
});

test('checkRateLimit enforces maxRequests, isolates keys, and resets after window', () => {
  resetRateLimitsForTest();
  const policy = { scope: 'test-scope', maxRequests: 3, windowMs: 60_000 };
  const t0 = 1_000_000;

  assert.equal(checkRateLimit(policy, 'ip-1', t0).allowed, true);
  assert.equal(checkRateLimit(policy, 'ip-1', t0 + 1000).remaining, 1);
  assert.equal(checkRateLimit(policy, 'ip-1', t0 + 2000).remaining, 0);

  const blocked = checkRateLimit(policy, 'ip-1', t0 + 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  // Different IP is isolated
  assert.equal(checkRateLimit(policy, 'ip-2', t0 + 3000).allowed, true);

  // Window reset allows requests again
  assert.equal(checkRateLimit(policy, 'ip-1', t0 + 60_001).allowed, true);

  const headers: Record<string, string> = {};
  setRateLimitHeaders({ setHeader: (k, v) => { headers[k] = v; } }, blocked);
  assert.equal(headers['X-RateLimit-Limit'], '3');
  assert.equal(headers['X-RateLimit-Remaining'], '0');
  assert.ok(Number(headers['Retry-After']) >= 1);
});

test('createCaptchaChallenge returns SVG data URL without exposing plaintext answer in token', () => {
  resetUsedCaptchasForTest();
  const challenge = createCaptchaChallenge(1_000_000);
  assert.ok(challenge.captchaToken.includes('.'));
  assert.ok(challenge.imageDataUrl.startsWith('data:image/svg+xml;base64,'));
  assert.equal(challenge.expiresAt, 1_000_000 + CAPTCHA_TTL_MS);

  const payloadRaw = Buffer.from(challenge.captchaToken.split('.')[0], 'base64url').toString('utf8');
  const payload = JSON.parse(payloadRaw) as Record<string, unknown>;
  assert.equal('answer' in payload, false);
  assert.equal('code' in payload, false);
  assert.equal(typeof payload.answerHash, 'string');
});

test('verifyCaptchaChallenge accepts case-insensitive match once and blocks replay, wrong, expired, and tampered tokens', () => {
  resetUsedCaptchasForTest();
  const now = 2_000_000;
  const challenge = createCaptchaChallenge(now);

  // Extract rendered code from SVG strictly inside test to verify round-trip
  const svg = Buffer.from(challenge.imageDataUrl.replace('data:image/svg+xml;base64,', ''), 'base64').toString('utf8');
  const code = [...svg.matchAll(/>([A-Z2-9])<\/text>/g)].map((m) => m[1]).join('');
  assert.equal(code.length, 6);

  // Valid lowercase + whitespace match succeeds once
  assert.deepEqual(verifyCaptchaChallenge(challenge.captchaToken, ` ${code.toLowerCase()} `, now + 1000), { ok: true });

  // Replay is rejected
  const replay = verifyCaptchaChallenge(challenge.captchaToken, code, now + 2000);
  assert.equal(replay.ok, false);

  // Wrong guess invalidates challenge
  const challenge2 = createCaptchaChallenge(now);
  const svg2 = Buffer.from(challenge2.imageDataUrl.replace('data:image/svg+xml;base64,', ''), 'base64').toString('utf8');
  const code2 = [...svg2.matchAll(/>([A-Z2-9])<\/text>/g)].map((m) => m[1]).join('');
  assert.equal(verifyCaptchaChallenge(challenge2.captchaToken, 'ZZZZZZ', now + 1000).ok, false);
  assert.equal(verifyCaptchaChallenge(challenge2.captchaToken, code2, now + 2000).ok, false);

  // Expired challenge is rejected
  const challenge3 = createCaptchaChallenge(now);
  assert.equal(verifyCaptchaChallenge(challenge3.captchaToken, 'ABCDEF', now + CAPTCHA_TTL_MS + 1).ok, false);

  // Tampered signature is rejected
  const [body] = challenge3.captchaToken.split('.');
  const forged = `${body}.${crypto.randomBytes(16).toString('base64url')}`;
  assert.equal(verifyCaptchaChallenge(forged, 'ABCDEF', now + 1000).ok, false);

  // Missing inputs rejected
  assert.equal(verifyCaptchaChallenge('', 'ABCDEF', now).ok, false);
  assert.equal(verifyCaptchaChallenge(challenge3.captchaToken, '', now).ok, false);
});
