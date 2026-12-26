import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const ADMIN_COOKIE_NAME = 'sahar_admin_session';
export const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
export const DEFAULT_ADMIN_EMAIL = 'rizwtarique4@gmail.com';

export interface AdminSessionPayload {
  sub: string;
  role: 'admin';
  email: string;
  jti: string;
  provider: 'supabase' | 'passcode';
  exp: number;
}

// In-memory revocation store for instant server-side logout invalidation
const revokedJtis = new Map<string, number>();

// Fallback signing secret stays in memory (never written to disk or .env.example)
let cachedSecret: string | null = null;
export function getSessionSecret(): string {
  if (process.env.SESSION_SECRET?.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  if (!cachedSecret) {
    // Derive a stable signing secret when running on serverless with Supabase/passcode configured
    const entropy =
      process.env.SUPABASE_SECRET_KEY?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      process.env.ADMIN_PASSCODE?.trim();
    if (entropy) {
      cachedSecret = crypto.createHash('sha256').update(`sahar-session:${entropy}`).digest('hex');
    } else {
      cachedSecret = crypto.randomBytes(32).toString('hex');
    }
  }
  return cachedSecret;
}

export function getSupabaseConfig() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).trim();
  const rawSecret = (process.env.SUPABASE_SECRET_KEY || '').trim();
  const rawServiceRole = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const serviceKey =
    (rawSecret && !rawSecret.startsWith('sb_publishable_') ? rawSecret : '') ||
    (rawServiceRole && !rawServiceRole.startsWith('sb_publishable_') ? rawServiceRole : '');
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();
  const adminEmail = (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
  const adminPasscode = (process.env.ADMIN_PASSCODE || '').trim();

  return { url, serviceKey, anonKey, adminEmail, adminPasscode };
}

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function createServiceSupabase(): SupabaseClient | null {
  const { url, serviceKey } = getSupabaseConfig();
  if (!isValidHttpUrl(url) || !serviceKey) return null;
  try {
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch (err) {
    console.error('Supabase service client initialization failed:', (err as Error).message);
    return null;
  }
}

export function createPublicSupabase(): SupabaseClient | null {
  const { url, anonKey, serviceKey } = getSupabaseConfig();
  const key = anonKey || serviceKey;
  if (!isValidHttpUrl(url) || !key) return null;
  try {
    return createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch (err) {
    console.error('Supabase public client initialization failed:', (err as Error).message);
    return null;
  }
}

export function isSupabaseAuthConfigured(): boolean {
  const { url, anonKey, serviceKey } = getSupabaseConfig();
  return isValidHttpUrl(url) && Boolean(anonKey || serviceKey);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const keyBuf = Buffer.from(expectedHex, 'hex');
  if (keyBuf.length === 0) return false;
  const derived = crypto.scryptSync(password, salt, keyBuf.length);
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function safeEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function pruneRevokedTokens(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= now) revokedJtis.delete(jti);
  }
}

export function revokeSession(jti: string, exp: number): void {
  pruneRevokedTokens();
  revokedJtis.set(jti, exp);
}

export function signAdminToken(params: {
  sub: string;
  email: string;
  provider: 'supabase' | 'passcode';
}): { token: string; payload: AdminSessionPayload } {
  const payload: AdminSessionPayload = {
    sub: params.sub,
    role: 'admin',
    email: params.email,
    jti: crypto.randomBytes(16).toString('hex'),
    provider: params.provider,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return { token: `${body}.${sig}`, payload };
}

export function verifyAdminToken(token: string | null | undefined): AdminSessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (parsed.role !== 'admin' || !parsed.exp || parsed.exp < Date.now() || !parsed.jti) {
      return null;
    }
    pruneRevokedTokens();
    if (revokedJtis.has(parsed.jti)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

export function extractAuthToken(headers: {
  authorization?: string | string[];
  cookie?: string | string[];
}): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authRaw = Array.isArray(headers.authorization) ? headers.authorization[0] : headers.authorization;
  if (authRaw && authRaw.startsWith('Bearer ')) {
    const bearer = authRaw.slice(7).trim();
    if (bearer) return { token: bearer, source: 'bearer' };
  }
  const cookieRaw = Array.isArray(headers.cookie) ? headers.cookie[0] : headers.cookie;
  const cookies = parseCookies(cookieRaw);
  const cookieToken = cookies[ADMIN_COOKIE_NAME];
  if (cookieToken) return { token: cookieToken, source: 'cookie' };
  return { token: null, source: null };
}

export function isHttpsRequest(headers: Record<string, string | string[] | undefined>): boolean {
  const proto = headers['x-forwarded-proto'];
  const protoStr = Array.isArray(proto) ? proto[0] : proto;
  if (protoStr && protoStr.toLowerCase().includes('https')) return true;
  if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') return true;
  return false;
}

export function buildAdminCookie(token: string, secure: boolean): string {
  const maxAge = Math.floor(TOKEN_TTL_MS / 1000);
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  return parts.join('; ');
}

export function buildClearAdminCookie(secure: boolean): string {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  return parts.join('; ');
}

export function isCsrfSafeForCookieMutation(
  method: string,
  headers: Record<string, string | string[] | undefined>,
): boolean {
  const upper = method.toUpperCase();
  if (upper === 'GET' || upper === 'HEAD' || upper === 'OPTIONS') return true;
  const xrw = headers['x-requested-with'];
  const xrwVal = Array.isArray(xrw) ? xrw[0] : xrw;
  if (xrwVal && xrwVal.toLowerCase() === 'sahar-admin') return true;

  const origin = headers.origin;
  const originVal = Array.isArray(origin) ? origin[0] : origin;
  const host = headers['x-forwarded-host'] || headers.host;
  const hostVal = Array.isArray(host) ? host[0] : host;
  if (originVal && hostVal) {
    try {
      const originHost = new URL(originVal).host;
      if (originHost === hostVal) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function verifySupabaseAdminCredentials(
  email: string,
  password: string,
): Promise<
  | { ok: true; userId: string; email: string }
  | { ok: false; status: number; error: string }
> {
  const pubClient = createPublicSupabase();
  if (!pubClient) {
    return {
      ok: false,
      status: 503,
      error: 'Supabase Auth is not configured on the server.',
    };
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await pubClient.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (error || !data.user || !data.session) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid administrator email or password.',
      };
    }

    // Strictly verify administrator role server-side (never trust client claims)
    const serviceClient = createServiceSupabase();
    let isAdminRole = false;

    if (serviceClient) {
      const { data: profile } = await serviceClient
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle();
      if (profile?.role === 'admin') {
        isAdminRole = true;
      }
    }

    const appMetaRole =
      typeof data.user.app_metadata?.role === 'string' ? data.user.app_metadata.role : '';
    if (!isAdminRole && appMetaRole === 'admin') {
      isAdminRole = true;
    }

    if (!isAdminRole) {
      return {
        ok: false,
        status: 403,
        error: 'This account does not have administrator access.',
      };
    }

    return {
      ok: true,
      userId: data.user.id,
      email: data.user.email || normalizedEmail,
    };
  } catch (err) {
    console.error('Supabase admin login error:', (err as Error).message);
    return {
      ok: false,
      status: 503,
      error: 'Authentication service is temporarily unavailable. Please try again.',
    };
  }
}
