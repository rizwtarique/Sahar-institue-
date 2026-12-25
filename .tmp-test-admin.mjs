// api/admin.ts
import crypto3 from "crypto";

// lib/serverAuth.ts
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
var ADMIN_COOKIE_NAME = "sahar_admin_session";
var TOKEN_TTL_MS = 1e3 * 60 * 60 * 12;
var DEFAULT_ADMIN_EMAIL = "rizwtarique4@gmail.com";
var revokedJtis = /* @__PURE__ */ new Map();
var cachedSecret = null;
function getSessionSecret() {
  if (process.env.SESSION_SECRET?.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  if (!cachedSecret) {
    const entropy = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.ADMIN_PASSCODE?.trim();
    if (entropy) {
      cachedSecret = crypto.createHash("sha256").update(`sahar-session:${entropy}`).digest("hex");
    } else {
      cachedSecret = crypto.randomBytes(32).toString("hex");
    }
  }
  return cachedSecret;
}
function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "").trim();
  const adminEmail = (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
  const adminPasscode = (process.env.ADMIN_PASSCODE || "").trim();
  return { url, serviceKey, anonKey, adminEmail, adminPasscode };
}
function createServiceSupabase() {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
function createPublicSupabase() {
  const { url, anonKey, serviceKey } = getSupabaseConfig();
  const key = anonKey || serviceKey;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
function isSupabaseAuthConfigured() {
  const { url, anonKey, serviceKey } = getSupabaseConfig();
  return Boolean(url && (anonKey || serviceKey));
}
function safeEqualStrings(a, b) {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}
function pruneRevokedTokens() {
  const now = Date.now();
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= now) revokedJtis.delete(jti);
  }
}
function revokeSession(jti, exp) {
  pruneRevokedTokens();
  revokedJtis.set(jti, exp);
}
function signAdminToken(params) {
  const payload = {
    sub: params.sub,
    role: "admin",
    email: params.email,
    jti: crypto.randomBytes(16).toString("hex"),
    provider: params.provider,
    exp: Date.now() + TOKEN_TTL_MS
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(body).digest("base64url");
  return { token: `${body}.${sig}`, payload };
}
function verifyAdminToken(token) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", getSessionSecret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (parsed.role !== "admin" || !parsed.exp || parsed.exp < Date.now() || !parsed.jti) {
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
function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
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
function extractAuthToken(headers) {
  const authRaw = Array.isArray(headers.authorization) ? headers.authorization[0] : headers.authorization;
  if (authRaw && authRaw.startsWith("Bearer ")) {
    const bearer = authRaw.slice(7).trim();
    if (bearer) return { token: bearer, source: "bearer" };
  }
  const cookieRaw = Array.isArray(headers.cookie) ? headers.cookie[0] : headers.cookie;
  const cookies = parseCookies(cookieRaw);
  const cookieToken = cookies[ADMIN_COOKIE_NAME];
  if (cookieToken) return { token: cookieToken, source: "cookie" };
  return { token: null, source: null };
}
function isHttpsRequest(headers) {
  const proto = headers["x-forwarded-proto"];
  const protoStr = Array.isArray(proto) ? proto[0] : proto;
  if (protoStr && protoStr.toLowerCase().includes("https")) return true;
  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") return true;
  return false;
}
function buildAdminCookie(token, secure) {
  const maxAge = Math.floor(TOKEN_TTL_MS / 1e3);
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax"
  ];
  if (secure) {
    parts.push("Secure", "Partitioned");
  }
  return parts.join("; ");
}
function buildClearAdminCookie(secure) {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax"
  ];
  if (secure) {
    parts.push("Secure", "Partitioned");
  }
  return parts.join("; ");
}
function isCsrfSafeForCookieMutation(method, headers) {
  const upper = method.toUpperCase();
  if (upper === "GET" || upper === "HEAD" || upper === "OPTIONS") return true;
  const xrw = headers["x-requested-with"];
  const xrwVal = Array.isArray(xrw) ? xrw[0] : xrw;
  if (xrwVal && xrwVal.toLowerCase() === "sahar-admin") return true;
  const origin = headers.origin;
  const originVal = Array.isArray(origin) ? origin[0] : origin;
  const host = headers["x-forwarded-host"] || headers.host;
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
async function verifySupabaseAdminCredentials(email, password) {
  const pubClient = createPublicSupabase();
  if (!pubClient) {
    return {
      ok: false,
      status: 503,
      error: "Supabase Auth is not configured on the server."
    };
  }
  const normalizedEmail = email.trim().toLowerCase();
  const { data, error } = await pubClient.auth.signInWithPassword({
    email: normalizedEmail,
    password
  });
  if (error || !data.user || !data.session) {
    return {
      ok: false,
      status: 401,
      error: "Invalid administrator email or password."
    };
  }
  const serviceClient = createServiceSupabase();
  let isAdminRole = false;
  if (serviceClient) {
    const { data: profile } = await serviceClient.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    if (profile?.role === "admin") {
      isAdminRole = true;
    }
  }
  const appMetaRole = typeof data.user.app_metadata?.role === "string" ? data.user.app_metadata.role : "";
  if (!isAdminRole && appMetaRole === "admin") {
    isAdminRole = true;
  }
  if (!isAdminRole) {
    return {
      ok: false,
      status: 403,
      error: "This account does not have administrator access."
    };
  }
  return {
    ok: true,
    userId: data.user.id,
    email: data.user.email || normalizedEmail
  };
}

// lib/mediaService.ts
import crypto2 from "crypto";
import dns from "dns/promises";
import fs from "fs";
import net from "net";
import path from "path";
import sharp from "sharp";
var MEDIA_BUCKET = "sahar-media";
var MAX_IMAGE_BYTES = 5 * 1024 * 1024;
var ALLOWED_IMAGE_MIMES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp"]);
var ALLOWED_FOLDERS = /* @__PURE__ */ new Set(["faculty", "results"]);
var LOCAL_MEDIA_ROOT = path.resolve(process.cwd(), "data", "media");
var FETCH_TIMEOUT_MS = 8e3;
var MAX_REDIRECTS = 3;
var MAX_INPUT_PIXELS = 4e7;
function detectImageMimeFromMagicBytes(buffer) {
  if (buffer.length < 12) return null;
  const headText = buffer.subarray(0, 128).toString("utf8").trimStart().toLowerCase();
  if (headText.startsWith("<svg") || headText.startsWith("<?xml") || headText.startsWith("<!doctype html") || headText.startsWith("<html")) {
    return null;
  }
  if (buffer[0] === 137 && buffer[1] === 80 && buffer[2] === 78 && buffer[3] === 71 && buffer[4] === 13 && buffer[5] === 10 && buffer[6] === 26 && buffer[7] === 10) {
    return "image/png";
  }
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) {
    return "image/jpeg";
  }
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}
function isBlockedIpAddress(ip) {
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true;
    if (a === 10) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true;
    if (normalized.startsWith("::ffff:")) {
      const mapped = normalized.slice(7);
      if (net.isIP(mapped) === 4) return isBlockedIpAddress(mapped);
    }
    return false;
  }
  return true;
}
async function validateSafeExternalImageUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: "Enter a valid HTTPS image URL." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Only HTTPS image URLs are allowed." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Image URLs must not contain embedded credentials." };
  }
  if (parsed.port && parsed.port !== "443") {
    return { ok: false, error: "Only standard HTTPS port 443 is permitted." };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return { ok: false, error: "This image host is not allowed." };
  }
  const bareHost = host.replace(/^\[|\]$/g, "");
  if (net.isIP(bareHost)) {
    if (isBlockedIpAddress(bareHost)) {
      return { ok: false, error: "Private or loopback addresses are blocked." };
    }
    return { ok: true, url: parsed };
  }
  try {
    const records = await dns.lookup(bareHost, { all: true });
    if (!records.length) {
      return { ok: false, error: "Could not resolve the image host." };
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        return { ok: false, error: "Image host resolves to a restricted network address." };
      }
    }
  } catch {
    return { ok: false, error: "Unable to verify image host. Check the URL and try again." };
  }
  return { ok: true, url: parsed };
}
async function fetchSafeExternalImage(rawUrl) {
  let currentUrl = rawUrl.trim();
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const check = await validateSafeExternalImageUrl(currentUrl);
    if (!check.ok) {
      throw new Error(check.error);
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    let response;
    try {
      response = await fetch(check.url.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "image/webp,image/png,image/jpeg;q=0.9,*/*;q=0.1",
          "User-Agent": "SaharInstituteMediaImporter/1.0"
        }
      });
    } catch {
      clearTimeout(timeout);
      throw new Error("Could not download the image URL within the timeout window.");
    }
    if (response.status >= 300 && response.status < 400) {
      clearTimeout(timeout);
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error("Too many redirects while fetching the image URL.");
      }
      currentUrl = new URL(location, check.url).toString();
      continue;
    }
    if (!response.ok) {
      clearTimeout(timeout);
      throw new Error(`Image server returned HTTP ${response.status}.`);
    }
    const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (contentType && !ALLOWED_IMAGE_MIMES.has(contentType)) {
      clearTimeout(timeout);
      throw new Error("URL does not point to a supported PNG, JPEG, or WebP image.");
    }
    const declaredLen = Number(response.headers.get("content-length") || 0);
    if (declaredLen > MAX_IMAGE_BYTES) {
      clearTimeout(timeout);
      throw new Error("External image exceeds the 5 MB maximum size limit.");
    }
    const chunks = [];
    let totalBytes = 0;
    if (!response.body) {
      clearTimeout(timeout);
      throw new Error("Image response was empty.");
    }
    const reader = response.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_IMAGE_BYTES) {
          await reader.cancel();
          throw new Error("External image exceeds the 5 MB maximum size limit.");
        }
        chunks.push(Buffer.from(value));
      }
    } finally {
      clearTimeout(timeout);
    }
    const buffer = Buffer.concat(chunks);
    const detected = detectImageMimeFromMagicBytes(buffer);
    if (!detected) {
      throw new Error("Downloaded file is not a valid PNG, JPEG, or WebP image.");
    }
    return { buffer, mimeType: detected };
  }
  throw new Error("Failed to fetch image URL.");
}
async function ensureBucketExists() {
  const supabase = createServiceSupabase();
  if (!supabase) return false;
  try {
    const { data: buckets } = await supabase.storage.listBuckets();
    if (buckets?.some((b) => b.name === MEDIA_BUCKET)) {
      return true;
    }
    const { error } = await supabase.storage.createBucket(MEDIA_BUCKET, {
      public: true,
      fileSizeLimit: MAX_IMAGE_BYTES,
      allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"]
    });
    return !error || error.message.toLowerCase().includes("already exists");
  } catch {
    return false;
  }
}
async function processAndStoreImage(params) {
  const { buffer, declaredMime, folder } = params;
  if (!ALLOWED_FOLDERS.has(folder)) {
    throw new Error("Invalid image category.");
  }
  if (!buffer.length) {
    throw new Error("Image file is empty.");
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error("Image exceeds the 5 MB maximum upload size.");
  }
  if (declaredMime && !ALLOWED_IMAGE_MIMES.has(declaredMime.toLowerCase())) {
    throw new Error("Only PNG, JPEG, and WebP images are supported. SVG and other formats are blocked.");
  }
  const detectedMime = detectImageMimeFromMagicBytes(buffer);
  if (!detectedMime) {
    throw new Error("Invalid image format. Upload a real PNG, JPEG, or WebP photograph.");
  }
  let metadata;
  try {
    metadata = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" }).metadata();
  } catch {
    throw new Error("Unable to decode image. The file may be corrupted or unsupported.");
  }
  if (!metadata.format || !["png", "jpeg", "webp"].includes(metadata.format)) {
    throw new Error("Only PNG, JPEG, and WebP images are supported.");
  }
  const [cardBuf, detailBuf, thumbBuf, blurBuf] = await Promise.all([
    sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate().resize({ width: 640, height: 640, fit: "cover", position: "attention" }).webp({ quality: 78, effort: 4 }).toBuffer(),
    sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate().resize({ width: 1e3, height: 1e3, fit: "inside", withoutEnlargement: true }).webp({ quality: 80, effort: 4 }).toBuffer(),
    sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate().resize({ width: 160, height: 160, fit: "cover", position: "attention" }).webp({ quality: 72, effort: 4 }).toBuffer(),
    sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate().resize({ width: 16, height: 16, fit: "cover" }).webp({ quality: 30 }).toBuffer()
  ]);
  const cardMeta = await sharp(cardBuf).metadata();
  const assetId = crypto2.randomUUID();
  const photoBlurUrl = `data:image/webp;base64,${blurBuf.toString("base64")}`;
  const supabase = createServiceSupabase();
  if (supabase) {
    const ready = await ensureBucketExists();
    if (ready) {
      const basePath = `${folder}/${assetId}`;
      const uploadOpts = {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: true
      };
      const [upCard, upDetail, upThumb] = await Promise.all([
        supabase.storage.from(MEDIA_BUCKET).upload(`${basePath}/card.webp`, cardBuf, uploadOpts),
        supabase.storage.from(MEDIA_BUCKET).upload(`${basePath}/detail.webp`, detailBuf, uploadOpts),
        supabase.storage.from(MEDIA_BUCKET).upload(`${basePath}/thumb.webp`, thumbBuf, uploadOpts)
      ]);
      if (!upCard.error && !upDetail.error && !upThumb.error) {
        return {
          assetId,
          folder,
          photoUrl: supabase.storage.from(MEDIA_BUCKET).getPublicUrl(`${basePath}/card.webp`).data.publicUrl,
          photoDetailUrl: supabase.storage.from(MEDIA_BUCKET).getPublicUrl(`${basePath}/detail.webp`).data.publicUrl,
          photoThumbUrl: supabase.storage.from(MEDIA_BUCKET).getPublicUrl(`${basePath}/thumb.webp`).data.publicUrl,
          photoBlurUrl,
          originalBytes: buffer.length,
          cardBytes: cardBuf.length,
          thumbBytes: thumbBuf.length,
          detailBytes: detailBuf.length,
          width: cardMeta.width || 640,
          height: cardMeta.height || 640,
          storageBackend: "supabase"
        };
      }
    }
  }
  const targetDir = path.resolve(LOCAL_MEDIA_ROOT, folder, assetId);
  if (!targetDir.startsWith(LOCAL_MEDIA_ROOT + path.sep)) {
    throw new Error("Invalid storage path.");
  }
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, "card.webp"), cardBuf);
  fs.writeFileSync(path.join(targetDir, "detail.webp"), detailBuf);
  fs.writeFileSync(path.join(targetDir, "thumb.webp"), thumbBuf);
  return {
    assetId,
    folder,
    photoUrl: `/api/media/${folder}/${assetId}/card.webp`,
    photoDetailUrl: `/api/media/${folder}/${assetId}/detail.webp`,
    photoThumbUrl: `/api/media/${folder}/${assetId}/thumb.webp`,
    photoBlurUrl,
    originalBytes: buffer.length,
    cardBytes: cardBuf.length,
    thumbBytes: thumbBuf.length,
    detailBytes: detailBuf.length,
    width: cardMeta.width || 640,
    height: cardMeta.height || 640,
    storageBackend: "local"
  };
}
function parseManagedMediaRef(url) {
  if (!url) return null;
  const localMatch = url.match(/^\/api\/media\/(faculty|results)\/([a-f0-9-]{8,40})\/(?:card|detail|thumb)\.webp$/i);
  if (localMatch) {
    return { backend: "local", folder: localMatch[1], assetId: localMatch[2] };
  }
  const { url: supabaseUrl } = getSupabaseConfig();
  if (supabaseUrl && url.startsWith(supabaseUrl)) {
    const marker = `/storage/v1/object/public/${MEDIA_BUCKET}/`;
    const idx = url.indexOf(marker);
    if (idx !== -1) {
      const rest = url.slice(idx + marker.length);
      const sbMatch = rest.match(/^(faculty|results)\/([a-f0-9-]{8,40})\/(?:card|detail|thumb)\.webp$/i);
      if (sbMatch) {
        return { backend: "supabase", folder: sbMatch[1], assetId: sbMatch[2] };
      }
    }
  }
  return null;
}
async function deleteStoredImageAssets(urls) {
  const seen = /* @__PURE__ */ new Set();
  for (const url of urls) {
    const ref = parseManagedMediaRef(url);
    if (!ref) continue;
    const key = `${ref.backend}:${ref.folder}:${ref.assetId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (ref.backend === "supabase") {
      const supabase = createServiceSupabase();
      if (supabase) {
        try {
          await supabase.storage.from(MEDIA_BUCKET).remove([
            `${ref.folder}/${ref.assetId}/card.webp`,
            `${ref.folder}/${ref.assetId}/detail.webp`,
            `${ref.folder}/${ref.assetId}/thumb.webp`
          ]);
        } catch {
        }
      }
    } else {
      const dir = path.resolve(LOCAL_MEDIA_ROOT, ref.folder, ref.assetId);
      if (dir.startsWith(LOCAL_MEDIA_ROOT + path.sep) && fs.existsSync(dir)) {
        try {
          fs.rmSync(dir, { recursive: true, force: true });
        } catch {
        }
      }
    }
  }
}
function decodeBase64Image(dataUrlOrBase64) {
  const trimmed = dataUrlOrBase64.trim();
  const dataUrlMatch = trimmed.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (dataUrlMatch) {
    const declaredMime = dataUrlMatch[1].toLowerCase();
    const raw = dataUrlMatch[2].replace(/\s+/g, "");
    return { buffer: Buffer.from(raw, "base64"), declaredMime };
  }
  if (/^[A-Za-z0-9+/=\s]+$/.test(trimmed)) {
    return { buffer: Buffer.from(trimmed.replace(/\s+/g, ""), "base64") };
  }
  throw new Error("Invalid image upload payload.");
}

// src/lib/validation.ts
import { z } from "zod";
var MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
function isValidMediaUrl(value) {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^\/api\/media\/(faculty|results)\/[a-f0-9-]{8,40}\/(card|detail|thumb)\.webp$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}
function isValidBlurDataUrl(value) {
  if (!value) return true;
  return /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(value) && value.length <= 4096;
}
function isSafeExternalImageUrlSyntax(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== "443") return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
    return false;
  }
  return true;
}
var optionalMediaUrl = z.string().trim().max(600).nullable().optional().refine((v) => isValidMediaUrl(v), "Photo URL must be a valid HTTPS URL or uploaded asset.");
var optionalBlurUrl = z.string().max(4096).nullable().optional().refine((v) => isValidBlurDataUrl(v), "Invalid blur placeholder.");
var externalImageUrlSchema = z.object({
  url: z.string().trim().min(10, "Enter a valid HTTPS image URL.").max(1e3, "Image URL is too long.").refine(isSafeExternalImageUrlSyntax, "Enter a public HTTPS direct image URL (PNG, JPEG, or WebP)."),
  folder: z.enum(["faculty", "results"])
});
var enquirySchema = z.object({
  studentName: z.string().trim().min(2, "Enter the student name (at least 2 characters).").max(100, "Student name is too long."),
  parentName: z.string().trim().max(100, "Parent/guardian name is too long.").optional().default(""),
  phone: z.string().trim().transform((val) => val.replace(/[\s\-()]/g, "")).refine(
    (val) => /^(?:\+91|91)?[6-9]\d{9}$/.test(val),
    "Enter a valid 10-digit Indian mobile number."
  ),
  program: z.enum(["JEE", "NEET"], {
    error: "Choose JEE or NEET."
  }),
  currentClass: z.string().trim().min(1, "Select the current class or academic level.").max(50),
  preferredCallbackTime: z.string().trim().max(60).optional().default("Anytime (10 AM \u2013 7 PM)"),
  consentToContact: z.literal(true, {
    error: "Please confirm consent so our admissions desk can contact you."
  }),
  sourcePage: z.string().trim().max(120).optional().default("/"),
  website: z.string().optional().default("")
});
var enquiryStatusSchema = z.enum(["new", "contacted", "counselling", "admitted", "closed"]);
var enquiryUpdateSchema = z.object({
  status: enquiryStatusSchema.optional(),
  adminNotes: z.string().max(1e3).optional()
});
var courseCreateSchema = z.object({
  name: z.string().trim().min(3).max(120),
  program: z.enum(["JEE", "NEET"]),
  targetClass: z.string().trim().min(2).max(60),
  duration: z.string().trim().min(2).max(60),
  weeklyHours: z.string().trim().max(60).optional().default("18 hrs / week"),
  description: z.string().trim().min(10).max(500),
  subjects: z.array(z.string().trim().min(1)).min(1),
  isPublished: z.boolean().default(true)
});
var facultyCreateSchema = z.object({
  displayName: z.string().trim().min(2, "Enter the faculty full name.").max(100),
  subject: z.string().trim().min(2, "Select a subject or specialization.").max(80),
  designation: z.string().trim().max(120).optional().default(""),
  qualification: z.string().trim().max(140).optional().default(""),
  experienceText: z.string().trim().max(100).optional().default(""),
  bio: z.string().trim().min(10, "Enter a short biography (at least 10 characters).").max(800),
  achievements: z.string().trim().max(500).optional().default(""),
  photoUrl: optionalMediaUrl,
  photoDetailUrl: optionalMediaUrl,
  photoThumbUrl: optionalMediaUrl,
  photoBlurUrl: optionalBlurUrl,
  displayOrder: z.number().int().min(0).max(9999).optional().default(0),
  isPublished: z.boolean().default(true),
  isArchived: z.boolean().optional().default(false)
});
var facultyUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(100).optional(),
  subject: z.string().trim().min(2).max(80).optional(),
  designation: z.string().trim().max(120).optional(),
  qualification: z.string().trim().max(140).optional(),
  experienceText: z.string().trim().max(100).optional(),
  bio: z.string().trim().min(10).max(800).optional(),
  achievements: z.string().trim().max(500).optional(),
  photoUrl: optionalMediaUrl,
  photoDetailUrl: optionalMediaUrl,
  photoThumbUrl: optionalMediaUrl,
  photoBlurUrl: optionalBlurUrl,
  displayOrder: z.number().int().min(0).max(9999).optional(),
  isPublished: z.boolean().optional(),
  isArchived: z.boolean().optional()
});
var resultCreateSchema = z.object({
  studentDisplayName: z.string().trim().min(2, "Enter the student name.").max(100),
  program: z.enum(["JEE", "NEET"]),
  examYear: z.number().int().min(2015).max(2035),
  rankOrScore: z.string().trim().min(1, "Enter the verified rank or score.").max(80),
  percentile: z.string().trim().max(80).optional().default(""),
  achievement: z.string().trim().max(240).optional().default(""),
  streamNote: z.string().trim().max(100).optional().default("Classroom Program"),
  photoUrl: optionalMediaUrl,
  photoDetailUrl: optionalMediaUrl,
  photoThumbUrl: optionalMediaUrl,
  photoBlurUrl: optionalBlurUrl,
  displayOrder: z.number().int().min(0).max(9999).optional().default(0),
  permissionConfirmed: z.boolean(),
  isPublished: z.boolean().default(false),
  isArchived: z.boolean().optional().default(false)
}).refine((data) => !data.isPublished || data.permissionConfirmed, {
  message: "Student/guardian permission must be confirmed before publishing.",
  path: ["permissionConfirmed"]
});
var resultUpdateSchema = z.object({
  studentDisplayName: z.string().trim().min(2).max(100).optional(),
  program: z.enum(["JEE", "NEET"]).optional(),
  examYear: z.number().int().min(2015).max(2035).optional(),
  rankOrScore: z.string().trim().min(1).max(80).optional(),
  percentile: z.string().trim().max(80).optional(),
  achievement: z.string().trim().max(240).optional(),
  streamNote: z.string().trim().max(100).optional(),
  photoUrl: optionalMediaUrl,
  photoDetailUrl: optionalMediaUrl,
  photoThumbUrl: optionalMediaUrl,
  photoBlurUrl: optionalBlurUrl,
  displayOrder: z.number().int().min(0).max(9999).optional(),
  permissionConfirmed: z.boolean().optional(),
  isPublished: z.boolean().optional(),
  isArchived: z.boolean().optional()
});
var noticeCreateSchema = z.object({
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(5).max(1200),
  audience: z.enum(["all", "students", "faculty"]).default("all"),
  isPublished: z.boolean().default(true)
});
var studentCreateSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  admissionNumber: z.string().trim().toUpperCase().regex(/^[A-Z0-9\-]{5,24}$/, "Use 5\u201324 letters, numbers, or hyphens (e.g. SAHAR-2026-012)."),
  password: z.string().min(6, "Password must be at least 6 characters.").max(120),
  phone: z.string().trim().max(20).optional().default(""),
  guardianName: z.string().trim().max(100).optional().default(""),
  program: z.enum(["JEE", "NEET"]),
  currentClass: z.string().trim().min(1).max(40),
  batchName: z.string().trim().min(2).max(80)
});
var attendanceCreateSchema = z.object({
  studentId: z.string().min(1),
  classDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  subject: z.string().trim().min(2).max(60),
  status: z.enum(["present", "absent", "late"])
});
var testScoreCreateSchema = z.object({
  studentId: z.string().min(1),
  title: z.string().trim().min(3).max(120),
  testDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  marksObtained: z.number().min(0),
  maximumMarks: z.number().positive(),
  remarks: z.string().trim().max(240).optional().default("")
});
var studentProfileUpdateSchema = z.object({
  phone: z.string().trim().transform((val) => val.replace(/[\s\-()]/g, "")).refine((val) => val === "" || /^(?:\+91|91)?[6-9]\d{9}$/.test(val), "Enter a valid 10-digit mobile number."),
  preferredCallbackTime: z.string().trim().min(2).max(80)
});
function sortFacultyList(items) {
  return [...items].sort((a, b) => {
    const orderDiff = (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return (a.createdAt || "").localeCompare(b.createdAt || "");
  });
}
function sortResultsList(items) {
  return [...items].sort((a, b) => {
    if (b.examYear !== a.examYear) return b.examYear - a.examYear;
    const orderDiff = (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return (b.createdAt || "").localeCompare(a.createdAt || "");
  });
}

// src/lib/seedData.ts
var INITIAL_COURSES = [
  {
    id: "crs-jee-two-year",
    slug: "jee",
    name: "IIT-JEE Two-Year Classroom Program",
    program: "JEE",
    targetClass: "Class 11",
    duration: "2 Academic Years",
    subjects: ["Physics", "Chemistry", "Mathematics"],
    weeklyHours: "18\u201320 hrs / week",
    mode: "Offline Classroom \xB7 Batla House",
    description: "Comprehensive preparation covering NCERT board alignment alongside JEE Main and Advanced problem-solving, daily practice sheets, and structured revision cycles.",
    highlights: [
      "Small classroom batches for direct teacher attention",
      "Daily Practice Problems (DPPs) with next-day discussion",
      "Bi-weekly part tests & quarterly full-syllabus mock exams",
      "Dedicated doubt-resolution desk after lecture hours"
    ],
    batches: [],
    isPublished: true,
    isSample: false
  },
  {
    id: "crs-neet-two-year",
    slug: "neet",
    name: "NEET-UG Two-Year Classroom Program",
    program: "NEET",
    targetClass: "Class 11",
    duration: "2 Academic Years",
    subjects: ["Physics", "Chemistry", "Botany", "Zoology"],
    weeklyHours: "18\u201320 hrs / week",
    mode: "Offline Classroom \xB7 Batla House",
    description: "NCERT-first medical entrance program emphasizing conceptual clarity in Physics and Chemistry, high-retention Biology mastery, and timed OMR mock practice.",
    highlights: [
      "Line-by-line NCERT Biology & Organic Chemistry coverage",
      "Offline OMR-based mock testing aligned with NEET exam pattern",
      "Weekly error-analysis sheets for speed and negative-mark control",
      "Regular parent-mentor progress updates"
    ],
    batches: [],
    isPublished: true,
    isSample: false
  },
  {
    id: "crs-jee-dropper",
    slug: "jee",
    name: "JEE Intensive One-Year / Dropper Batch",
    program: "JEE",
    targetClass: "Class 12 / Dropper",
    duration: "1 Academic Year",
    subjects: ["Physics", "Chemistry", "Mathematics"],
    weeklyHours: "24 hrs / week",
    mode: "Offline Classroom \xB7 Batla House",
    description: "Focused single-year sprint for Class 12 students and repeaters targeting significant score jumps through rapid syllabus revision and high-frequency mock tests.",
    highlights: [
      "Diagnostic entry assessment to pinpoint weak chapters early",
      "Previous-year question (PYQ) deep-dive workshops",
      "Simulated CBT-style score analysis and time allocation drills",
      "One-to-one faculty mentoring for exam temperament"
    ],
    batches: [],
    isPublished: true,
    isSample: false
  },
  {
    id: "crs-neet-dropper",
    slug: "neet",
    name: "NEET Intensive One-Year / Dropper Batch",
    program: "NEET",
    targetClass: "Class 12 / Dropper",
    duration: "1 Academic Year",
    subjects: ["Physics", "Chemistry", "Biology"],
    weeklyHours: "24 hrs / week",
    mode: "Offline Classroom \xB7 Batla House",
    description: "High-discipline offline program engineered for Class 12 and dropper aspirants seeking complete NCERT revision, daily test drills, and stronger Physics accuracy.",
    highlights: [
      "Physics-strengthening clinics designed for medical aspirants",
      "Daily Biology rapid-recall sheets and assertion-reason practice",
      "Full-length 720-mark OMR test series with review lectures",
      "Structured study planner with weekly accountability checks"
    ],
    batches: [],
    isPublished: true,
    isSample: false
  }
];
var INITIAL_FACULTY = [
  {
    id: "fac-anees-ahmad",
    displayName: "Anees Ahmad",
    subject: "Physics",
    designation: "Senior Physics Faculty",
    qualification: "IIT Roorkee",
    experienceText: "Magician of Physics",
    photoUrl: null,
    photoDetailUrl: null,
    photoThumbUrl: null,
    photoBlurUrl: null,
    initials: "AA",
    bio: "Known as the Magician of Physics, Anees Ahmad (IIT Roorkee) leads the Physics department at SAHAR INSTITUTE for Classes 11, 12, and Dropper batches preparing for IIT-JEE and NEET-UG.",
    achievements: "",
    focusAreas: ["Mechanics", "Electromagnetism", "Optics", "Modern Physics"],
    displayOrder: 1,
    isArchived: false,
    isPublished: true,
    isSample: false
  },
  {
    id: "fac-sanjay-sir",
    displayName: "Sanjay Sir",
    subject: "Chemistry",
    designation: "Senior Chemistry Faculty",
    qualification: "IIT Kharagpur",
    experienceText: "Chemistry Faculty",
    photoUrl: null,
    photoDetailUrl: null,
    photoThumbUrl: null,
    photoBlurUrl: null,
    initials: "SS",
    bio: "Sanjay Sir (IIT Kharagpur) leads Chemistry classroom coaching for IIT-JEE and NEET-UG aspirants across Classes 11, 12, and Dropper batches.",
    achievements: "",
    focusAreas: ["Physical Chemistry", "Organic Chemistry", "Inorganic Chemistry"],
    displayOrder: 2,
    isArchived: false,
    isPublished: true,
    isSample: false
  },
  {
    id: "fac-ayubi-sir",
    displayName: "Ayubi Sir",
    subject: "Biology",
    designation: "Biology Faculty",
    qualification: "Biology Department",
    experienceText: "NEET-UG Biology Faculty",
    photoUrl: null,
    photoDetailUrl: null,
    photoThumbUrl: null,
    photoBlurUrl: null,
    initials: "AS",
    bio: "Ayubi Sir guides NEET-UG medical aspirants in Botany and Zoology through NCERT-aligned classroom instruction and disciplined revision cycles for Classes 11, 12, and Droppers.",
    achievements: "",
    focusAreas: ["Botany", "Zoology", "NCERT Mastery"],
    displayOrder: 3,
    isArchived: false,
    isPublished: true,
    isSample: false
  },
  {
    id: "fac-asim-sir",
    displayName: "Asim Sir",
    subject: "Mathematics",
    designation: "Mathematics Faculty",
    qualification: "Mathematics Department",
    experienceText: "IIT-JEE Mathematics Faculty",
    photoUrl: null,
    photoDetailUrl: null,
    photoThumbUrl: null,
    photoBlurUrl: null,
    initials: "AS",
    bio: "Asim Sir mentors IIT-JEE aspirants across Classes 11, 12, and Dropper batches with structured problem-solving in Algebra, Calculus, Coordinate Geometry, and Vectors.",
    achievements: "",
    focusAreas: ["Calculus", "Algebra", "Coordinate Geometry", "Vectors"],
    displayOrder: 4,
    isArchived: false,
    isPublished: true,
    isSample: false
  }
];
var INITIAL_NOTICES = [
  {
    id: "not-admissions-open",
    title: "Admissions & Counselling Open \u2014 Academic Session 2026\u201327",
    body: "Offline campus counselling is open for JEE and NEET batches (Classes 11, 12 & Droppers) in Batla House, Okhla. Book an enquiry slot online to confirm timings and batch availability.",
    audience: "all",
    publishedAt: "2026-12-10T09:00:00.000Z",
    isPublished: true
  }
];

// api/admin.ts
function parseRoute(req) {
  const qRoute = req.query?.route;
  if (typeof qRoute === "string" && qRoute.trim()) {
    return qRoute.replace(/^\/+|\/+$/g, "");
  }
  if (Array.isArray(qRoute) && qRoute.length > 0) {
    return qRoute.join("/").replace(/^\/+|\/+$/g, "");
  }
  const url = req.url || "";
  const pathOnly = url.split("?")[0];
  return pathOnly.replace(/^\/api\/admin\/?/, "").replace(/\/+$/, "");
}
function getBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (typeof req.body === "object") return req.body;
  return {};
}
function makeInitials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("") || "SI";
}
async function writeAuditLog(supabase, session, action, entityType, entityId, summary) {
  if (!supabase) return;
  try {
    await supabase.from("audit_logs").insert({
      actor_id: session?.provider === "supabase" ? session.sub : null,
      actor_role: "admin",
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      metadata: session?.email ? { email: session.email } : {}
    });
  } catch {
  }
}
function mapEnquiry(row) {
  return {
    id: String(row.id),
    studentName: String(row.student_name ?? ""),
    parentName: String(row.parent_name ?? ""),
    phone: String(row.phone ?? ""),
    program: row.program === "NEET" ? "NEET" : "JEE",
    currentClass: String(row.current_class ?? ""),
    preferredCallbackTime: String(row.preferred_callback_time ?? ""),
    consentToContact: Boolean(row.consent_to_contact),
    status: String(row.status ?? "new"),
    sourcePage: String(row.source_page ?? "/"),
    adminNotes: String(row.admin_notes ?? ""),
    createdAt: String(row.created_at ?? (/* @__PURE__ */ new Date()).toISOString()),
    updatedAt: String(row.updated_at ?? (/* @__PURE__ */ new Date()).toISOString())
  };
}
function mapCourse(row) {
  return {
    id: String(row.id),
    slug: String(row.slug ?? "jee"),
    name: String(row.name ?? ""),
    program: row.program === "NEET" ? "NEET" : "JEE",
    targetClass: String(row.target_class ?? ""),
    duration: String(row.duration ?? ""),
    subjects: Array.isArray(row.subjects) ? row.subjects.map(String) : [],
    weeklyHours: "18 hrs / week",
    mode: "Offline Classroom \xB7 Batla House",
    description: String(row.description ?? ""),
    highlights: [
      "Direct offline classroom lectures",
      "Daily practice sheets and review sessions",
      "Periodic mock assessments"
    ],
    batches: [],
    isPublished: Boolean(row.is_published),
    isSample: false
  };
}
function mapFaculty(row) {
  const displayName = String(row.display_name ?? "");
  const photoUrl = row.photo_path ? String(row.photo_path) : null;
  return {
    id: String(row.id),
    displayName,
    subject: String(row.subject ?? ""),
    designation: String(row.designation ?? ""),
    qualification: String(row.qualification ?? ""),
    experienceText: String(row.experience_text ?? ""),
    photoUrl,
    photoDetailUrl: row.photo_detail_url ? String(row.photo_detail_url) : photoUrl,
    photoThumbUrl: row.photo_thumb_url ? String(row.photo_thumb_url) : photoUrl,
    photoBlurUrl: row.photo_blur ? String(row.photo_blur) : null,
    initials: makeInitials(displayName),
    bio: String(row.bio ?? ""),
    achievements: String(row.achievements ?? ""),
    focusAreas: [String(row.subject ?? "")].filter(Boolean),
    displayOrder: Number(row.display_order ?? 0),
    isArchived: Boolean(row.is_archived),
    isPublished: Boolean(row.is_published),
    isSample: false,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? row.created_at ?? "")
  };
}
function mapResult(row) {
  const photoUrl = row.photo_path ? String(row.photo_path) : null;
  return {
    id: String(row.id),
    studentDisplayName: String(row.student_display_name ?? ""),
    program: row.program === "NEET" ? "NEET" : "JEE",
    examYear: Number(row.exam_year ?? 2026),
    achievement: String(row.achievement ?? ""),
    rankOrScore: String(row.rank_or_score ?? ""),
    percentile: String(row.percentile ?? ""),
    streamNote: String(row.stream_note ?? "Classroom Program"),
    photoUrl,
    photoDetailUrl: row.photo_detail_url ? String(row.photo_detail_url) : photoUrl,
    photoThumbUrl: row.photo_thumb_url ? String(row.photo_thumb_url) : photoUrl,
    photoBlurUrl: row.photo_blur ? String(row.photo_blur) : null,
    displayOrder: Number(row.display_order ?? 0),
    isArchived: Boolean(row.is_archived),
    permissionConfirmed: Boolean(row.permission_confirmed),
    isPublished: Boolean(row.is_published),
    isSample: false,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? row.created_at ?? "")
  };
}
function mapNotice(row) {
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    audience: String(row.audience ?? "all"),
    publishedAt: String(row.published_at ?? row.created_at ?? (/* @__PURE__ */ new Date()).toISOString()),
    isPublished: Boolean(row.is_published)
  };
}
function mapAudit(row) {
  return {
    id: String(row.id),
    actorRole: row.actor_role === "system" ? "system" : "admin",
    action: String(row.action ?? ""),
    entityType: String(row.entity_type ?? ""),
    entityId: row.entity_id ? String(row.entity_id) : null,
    summary: String(row.summary ?? ""),
    createdAt: String(row.created_at ?? (/* @__PURE__ */ new Date()).toISOString())
  };
}
function authenticate(req) {
  const { token, source } = extractAuthToken(req.headers);
  const session = verifyAdminToken(token);
  if (!session) return { session: null, source: null };
  return { session, source };
}
async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  const method = (req.method || "GET").toUpperCase();
  const route = parseRoute(req);
  const secureCookie = isHttpsRequest(req.headers);
  const { adminPasscode, adminEmail } = getSupabaseConfig();
  const supabaseAuthEnabled = isSupabaseAuthConfigured();
  if (method === "GET" && route === "auth/status") {
    const passcodeEnabled = Boolean(adminPasscode);
    res.status(200).json({
      setupRequired: !passcodeEnabled && !supabaseAuthEnabled,
      envConfigured: passcodeEnabled,
      supabaseAuthEnabled,
      adminEmailHint: supabaseAuthEnabled ? adminEmail : void 0
    });
    return;
  }
  if (method === "GET" && route === "auth/me") {
    const { session: session2 } = authenticate(req);
    if (!session2) {
      res.status(401).json({ error: "Not authenticated." });
      return;
    }
    res.status(200).json({
      authenticated: true,
      role: "admin",
      email: session2.email,
      provider: session2.provider
    });
    return;
  }
  if (method === "POST" && route === "auth/logout") {
    const { session: session2, source: source2 } = authenticate(req);
    if (session2 && source2 === "cookie" && !isCsrfSafeForCookieMutation(method, req.headers)) {
      res.status(403).json({ error: "Cross-origin request blocked." });
      return;
    }
    if (session2) {
      revokeSession(session2.jti, session2.exp);
      const supabase2 = createServiceSupabase();
      await writeAuditLog(supabase2, session2, "admin.logout", "auth", session2.sub, "Admin signed out");
    }
    res.setHeader("Set-Cookie", buildClearAdminCookie(secureCookie));
    res.status(200).json({ ok: true });
    return;
  }
  if (method === "POST" && route === "auth/setup") {
    res.status(409).json({
      error: "Configure ADMIN_PASSCODE or create an administrator user in Supabase Auth via Vercel Environment Variables."
    });
    return;
  }
  if (method === "POST" && route === "auth/login") {
    const body = getBody(req);
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!password) {
      res.status(400).json({ error: "Enter your administrator password." });
      return;
    }
    let sessionInfo = null;
    if (email) {
      const check = await verifySupabaseAdminCredentials(email, password);
      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }
      sessionInfo = { sub: check.userId, email: check.email, provider: "supabase" };
    } else if (adminPasscode) {
      if (!safeEqualStrings(password, adminPasscode)) {
        res.status(401).json({ error: "Incorrect administrator passcode." });
        return;
      }
      sessionInfo = { sub: "admin", email: adminEmail, provider: "passcode" };
    } else {
      res.status(409).json({
        error: "No admin passcode is set on this deployment. Sign in with your Supabase administrator email and password, or configure ADMIN_PASSCODE in Vercel."
      });
      return;
    }
    const { token } = signAdminToken(sessionInfo);
    res.setHeader("Set-Cookie", buildAdminCookie(token, secureCookie));
    const supabase2 = createServiceSupabase();
    await writeAuditLog(
      supabase2,
      {
        ...sessionInfo,
        role: "admin",
        jti: "login",
        exp: Date.now() + 6e4
      },
      "admin.login",
      "auth",
      sessionInfo.sub,
      `Admin signed in via ${sessionInfo.provider}`
    );
    res.status(200).json({
      token,
      role: "admin",
      email: sessionInfo.email,
      provider: sessionInfo.provider
    });
    return;
  }
  const { session, source } = authenticate(req);
  if (!session) {
    res.status(401).json({ error: "Admin authentication required." });
    return;
  }
  if (source === "cookie" && !isCsrfSafeForCookieMutation(method, req.headers)) {
    res.status(403).json({ error: "Cross-origin state-changing request blocked." });
    return;
  }
  if (route === "media/upload" && method === "POST") {
    const body = getBody(req);
    const folder = body.folder === "results" ? "results" : body.folder === "faculty" ? "faculty" : null;
    const dataUrl = typeof body.dataUrl === "string" ? body.dataUrl : "";
    if (!folder || !dataUrl) {
      res.status(400).json({ error: "Select a valid PNG, JPEG, or WebP image file." });
      return;
    }
    try {
      const { buffer, declaredMime } = decodeBase64Image(dataUrl);
      const asset = await processAndStoreImage({ buffer, declaredMime, folder });
      const supabaseClient = createServiceSupabase();
      await writeAuditLog(
        supabaseClient,
        session,
        "media.uploaded",
        folder,
        asset.assetId,
        `Uploaded optimized WebP (${Math.round(asset.cardBytes / 1024)} KB card / ${Math.round(asset.thumbBytes / 1024)} KB thumb)`
      );
      res.status(201).json({ asset });
    } catch (err) {
      res.status(400).json({ error: err.message || "Image upload failed." });
    }
    return;
  }
  if (route === "media/import-url" && method === "POST") {
    const parsed = externalImageUrlSchema.safeParse(getBody(req));
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Enter a valid public HTTPS image URL."
      });
      return;
    }
    try {
      const { buffer, mimeType } = await fetchSafeExternalImage(parsed.data.url);
      const asset = await processAndStoreImage({
        buffer,
        declaredMime: mimeType,
        folder: parsed.data.folder
      });
      const supabaseClient = createServiceSupabase();
      await writeAuditLog(
        supabaseClient,
        session,
        "media.imported",
        parsed.data.folder,
        asset.assetId,
        `Imported and optimized external image to ${Math.round(asset.cardBytes / 1024)} KB WebP`
      );
      res.status(201).json({ asset });
    } catch (err) {
      res.status(400).json({ error: err.message || "Unable to import external image URL." });
    }
    return;
  }
  if (route === "media" && method === "DELETE") {
    const body = getBody(req);
    const urls = Array.isArray(body.urls) ? body.urls.filter((u) => typeof u === "string") : [];
    if (urls.length > 0) {
      await deleteStoredImageAssets(urls);
    }
    res.status(200).json({ ok: true });
    return;
  }
  const supabase = createServiceSupabase();
  if (!supabase) {
    res.status(503).json({
      error: "Database storage is not configured on this serverless deployment. Configure server database credentials in Vercel."
    });
    return;
  }
  if (method === "GET" && route === "overview") {
    try {
      const [enqRes, coursesRes, facultyRes, resultsRes, noticesRes, auditRes] = await Promise.all([
        supabase.from("enquiries").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("courses").select("*").order("created_at", { ascending: false }),
        supabase.from("faculty").select("*").order("created_at", { ascending: false }),
        supabase.from("public_results").select("*").order("created_at", { ascending: false }),
        supabase.from("notices").select("*").order("created_at", { ascending: false }),
        supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(100)
      ]);
      res.status(200).json({
        enquiries: enqRes.error ? [] : (enqRes.data || []).map(mapEnquiry),
        courses: coursesRes.error || (coursesRes.data || []).length === 0 ? INITIAL_COURSES : (coursesRes.data || []).map(mapCourse),
        faculty: facultyRes.error || (facultyRes.data || []).length === 0 ? sortFacultyList(INITIAL_FACULTY) : sortFacultyList((facultyRes.data || []).map(mapFaculty)),
        results: resultsRes.error ? [] : sortResultsList((resultsRes.data || []).map(mapResult)),
        notices: noticesRes.error || (noticesRes.data || []).length === 0 ? INITIAL_NOTICES : (noticesRes.data || []).map(mapNotice),
        auditLogs: auditRes.error ? [] : (auditRes.data || []).map(mapAudit),
        storageMode: "supabase"
      });
      return;
    } catch {
      res.status(500).json({ error: "Unable to load admin overview from Supabase." });
      return;
    }
  }
  if (method === "GET" && route === "audit-logs") {
    const { data, error } = await supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) {
      res.status(200).json({ auditLogs: [] });
      return;
    }
    res.status(200).json({ auditLogs: (data || []).map(mapAudit) });
    return;
  }
  const parts = route.split("/").filter(Boolean);
  const resource = parts[0];
  const itemId = parts[1];
  if (resource === "enquiries" && itemId) {
    if (method === "PATCH") {
      const parsed = enquiryUpdateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid enquiry update." });
        return;
      }
      const patch = {};
      if (parsed.data.status) patch.status = parsed.data.status;
      if (typeof parsed.data.adminNotes === "string") patch.admin_notes = parsed.data.adminNotes;
      const { data, error } = await supabase.from("enquiries").update(patch).eq("id", itemId).select().single();
      if (error || !data) {
        res.status(404).json({ error: "Enquiry not found." });
        return;
      }
      await writeAuditLog(
        supabase,
        session,
        "enquiry.updated",
        "enquiry",
        itemId,
        `Updated enquiry status${parsed.data.status ? ` to ${parsed.data.status}` : ""}`
      );
      res.status(200).json({ enquiry: mapEnquiry(data) });
      return;
    }
    if (method === "DELETE") {
      const { error } = await supabase.from("enquiries").delete().eq("id", itemId);
      if (error) {
        res.status(500).json({ error: "Failed to delete enquiry." });
        return;
      }
      await writeAuditLog(supabase, session, "enquiry.deleted", "enquiry", itemId, `Deleted enquiry ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }
  if (resource === "courses") {
    if (method === "POST" && !itemId) {
      const parsed = courseCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: "Check course details and try again." });
        return;
      }
      const slug = `${parsed.data.program === "NEET" ? "neet" : "jee"}-${crypto3.randomUUID().slice(0, 6)}`;
      const { data, error } = await supabase.from("courses").insert({
        slug,
        name: parsed.data.name,
        program: parsed.data.program,
        target_class: parsed.data.targetClass,
        duration: parsed.data.duration,
        subjects: parsed.data.subjects,
        description: parsed.data.description,
        is_published: parsed.data.isPublished
      }).select().single();
      if (error || !data) {
        res.status(500).json({ error: "Failed to create course." });
        return;
      }
      await writeAuditLog(supabase, session, "course.created", "course", String(data.id), `Created course: ${parsed.data.name}`);
      res.status(201).json({ course: mapCourse(data) });
      return;
    }
    if (method === "PATCH" && itemId) {
      const body = getBody(req);
      const isPublished = Boolean(body.isPublished);
      const { data, error } = await supabase.from("courses").update({ is_published: isPublished }).eq("id", itemId).select().single();
      if (error || !data) {
        res.status(404).json({ error: "Course not found." });
        return;
      }
      res.status(200).json({ course: mapCourse(data) });
      return;
    }
  }
  if (resource === "faculty") {
    if (method === "POST" && !itemId) {
      const parsed = facultyCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Check faculty details and try again." });
        return;
      }
      const { data, error } = await supabase.from("faculty").insert({
        display_name: parsed.data.displayName,
        subject: parsed.data.subject,
        designation: parsed.data.designation || "",
        qualification: parsed.data.qualification || "",
        experience_text: parsed.data.experienceText || "",
        bio: parsed.data.bio,
        achievements: parsed.data.achievements || "",
        photo_path: parsed.data.photoUrl || null,
        photo_detail_url: parsed.data.photoDetailUrl || null,
        photo_thumb_url: parsed.data.photoThumbUrl || null,
        photo_blur: parsed.data.photoBlurUrl || null,
        display_order: parsed.data.displayOrder ?? 0,
        is_archived: Boolean(parsed.data.isArchived),
        is_published: parsed.data.isArchived ? false : parsed.data.isPublished
      }).select().single();
      if (error || !data) {
        res.status(500).json({ error: "Failed to create faculty profile. Ensure migration 0004 has been applied." });
        return;
      }
      await writeAuditLog(supabase, session, "faculty.created", "faculty", String(data.id), `Added faculty: ${parsed.data.displayName}`);
      res.status(201).json({ faculty: mapFaculty(data) });
      return;
    }
    if (method === "PATCH" && itemId) {
      const parsed = facultyUpdateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid faculty update." });
        return;
      }
      const { data: existing } = await supabase.from("faculty").select("*").eq("id", itemId).maybeSingle();
      if (!existing) {
        res.status(404).json({ error: "Faculty profile not found." });
        return;
      }
      const patch = { updated_at: (/* @__PURE__ */ new Date()).toISOString() };
      if (parsed.data.displayName !== void 0) patch.display_name = parsed.data.displayName;
      if (parsed.data.subject !== void 0) patch.subject = parsed.data.subject;
      if (parsed.data.designation !== void 0) patch.designation = parsed.data.designation;
      if (parsed.data.qualification !== void 0) patch.qualification = parsed.data.qualification;
      if (parsed.data.experienceText !== void 0) patch.experience_text = parsed.data.experienceText;
      if (parsed.data.bio !== void 0) patch.bio = parsed.data.bio;
      if (parsed.data.achievements !== void 0) patch.achievements = parsed.data.achievements;
      if (parsed.data.displayOrder !== void 0) patch.display_order = parsed.data.displayOrder;
      if (parsed.data.isArchived !== void 0) {
        patch.is_archived = parsed.data.isArchived;
        if (parsed.data.isArchived) patch.is_published = false;
      }
      if (parsed.data.isPublished !== void 0) patch.is_published = parsed.data.isPublished;
      if (parsed.data.photoUrl !== void 0) {
        patch.photo_path = parsed.data.photoUrl || null;
        patch.photo_detail_url = parsed.data.photoDetailUrl ?? null;
        patch.photo_thumb_url = parsed.data.photoThumbUrl ?? null;
        patch.photo_blur = parsed.data.photoBlurUrl ?? null;
      }
      const { data, error } = await supabase.from("faculty").update(patch).eq("id", itemId).select().single();
      if (error || !data) {
        res.status(500).json({ error: "Failed to update faculty profile." });
        return;
      }
      if (parsed.data.photoUrl !== void 0 && existing.photo_path && existing.photo_path !== parsed.data.photoUrl) {
        await deleteStoredImageAssets([String(existing.photo_path), existing.photo_detail_url ? String(existing.photo_detail_url) : null, existing.photo_thumb_url ? String(existing.photo_thumb_url) : null]);
      }
      await writeAuditLog(supabase, session, "faculty.updated", "faculty", itemId, `Updated faculty: ${String(data.display_name)}`);
      res.status(200).json({ faculty: mapFaculty(data) });
      return;
    }
    if (method === "DELETE" && itemId) {
      const { data: existing } = await supabase.from("faculty").select("*").eq("id", itemId).maybeSingle();
      if (!existing) {
        res.status(404).json({ error: "Faculty profile not found." });
        return;
      }
      const { error } = await supabase.from("faculty").delete().eq("id", itemId);
      if (error) {
        res.status(500).json({ error: "Failed to delete faculty profile." });
        return;
      }
      await deleteStoredImageAssets([
        existing.photo_path ? String(existing.photo_path) : null,
        existing.photo_detail_url ? String(existing.photo_detail_url) : null,
        existing.photo_thumb_url ? String(existing.photo_thumb_url) : null
      ]);
      await writeAuditLog(supabase, session, "faculty.deleted", "faculty", itemId, `Deleted faculty: ${String(existing.display_name)}`);
      res.status(200).json({ ok: true });
      return;
    }
  }
  if (resource === "results") {
    if (method === "POST" && !itemId) {
      const parsed = resultCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || "Check result details and permission confirmation."
        });
        return;
      }
      const { data, error } = await supabase.from("public_results").insert({
        student_display_name: parsed.data.studentDisplayName,
        program: parsed.data.program,
        exam_year: parsed.data.examYear,
        achievement: parsed.data.achievement || "",
        rank_or_score: parsed.data.rankOrScore,
        percentile: parsed.data.percentile || "",
        stream_note: parsed.data.streamNote || "Classroom Program",
        photo_path: parsed.data.photoUrl || null,
        photo_detail_url: parsed.data.photoDetailUrl || null,
        photo_thumb_url: parsed.data.photoThumbUrl || null,
        photo_blur: parsed.data.photoBlurUrl || null,
        display_order: parsed.data.displayOrder ?? 0,
        is_archived: Boolean(parsed.data.isArchived),
        permission_confirmed: parsed.data.permissionConfirmed,
        is_published: parsed.data.isArchived ? false : parsed.data.isPublished
      }).select().single();
      if (error || !data) {
        res.status(500).json({ error: "Failed to save result. Ensure migration 0004 has been applied." });
        return;
      }
      await writeAuditLog(supabase, session, "result.created", "result", String(data.id), `Added result: ${parsed.data.studentDisplayName}`);
      res.status(201).json({ result: mapResult(data) });
      return;
    }
    if (method === "PATCH" && itemId) {
      const parsed = resultUpdateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid result update." });
        return;
      }
      const { data: current } = await supabase.from("public_results").select("*").eq("id", itemId).maybeSingle();
      if (!current) {
        res.status(404).json({ error: "Result not found." });
        return;
      }
      const nextPermission = parsed.data.permissionConfirmed !== void 0 ? parsed.data.permissionConfirmed : Boolean(current.permission_confirmed);
      const nextArchived = parsed.data.isArchived !== void 0 ? parsed.data.isArchived : Boolean(current.is_archived);
      const nextPublished = nextArchived ? false : parsed.data.isPublished !== void 0 ? parsed.data.isPublished : Boolean(current.is_published);
      if (nextPublished && !nextPermission) {
        res.status(400).json({ error: "Student/guardian permission must be confirmed before publishing." });
        return;
      }
      const patch = {
        permission_confirmed: nextPermission,
        is_published: nextPublished,
        is_archived: nextArchived,
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      };
      if (parsed.data.studentDisplayName !== void 0) patch.student_display_name = parsed.data.studentDisplayName;
      if (parsed.data.program !== void 0) patch.program = parsed.data.program;
      if (parsed.data.examYear !== void 0) patch.exam_year = parsed.data.examYear;
      if (parsed.data.rankOrScore !== void 0) patch.rank_or_score = parsed.data.rankOrScore;
      if (parsed.data.percentile !== void 0) patch.percentile = parsed.data.percentile;
      if (parsed.data.achievement !== void 0) patch.achievement = parsed.data.achievement;
      if (parsed.data.streamNote !== void 0) patch.stream_note = parsed.data.streamNote;
      if (parsed.data.displayOrder !== void 0) patch.display_order = parsed.data.displayOrder;
      if (parsed.data.photoUrl !== void 0) {
        patch.photo_path = parsed.data.photoUrl || null;
        patch.photo_detail_url = parsed.data.photoDetailUrl ?? null;
        patch.photo_thumb_url = parsed.data.photoThumbUrl ?? null;
        patch.photo_blur = parsed.data.photoBlurUrl ?? null;
      }
      const { data, error } = await supabase.from("public_results").update(patch).eq("id", itemId).select().single();
      if (error || !data) {
        res.status(500).json({ error: "Failed to update result." });
        return;
      }
      if (parsed.data.photoUrl !== void 0 && current.photo_path && current.photo_path !== parsed.data.photoUrl) {
        await deleteStoredImageAssets([String(current.photo_path), current.photo_detail_url ? String(current.photo_detail_url) : null, current.photo_thumb_url ? String(current.photo_thumb_url) : null]);
      }
      await writeAuditLog(supabase, session, "result.updated", "result", itemId, `Updated result: ${String(data.student_display_name)}`);
      res.status(200).json({ result: mapResult(data) });
      return;
    }
    if (method === "DELETE" && itemId) {
      const { data: current } = await supabase.from("public_results").select("*").eq("id", itemId).maybeSingle();
      if (!current) {
        res.status(404).json({ error: "Result not found." });
        return;
      }
      const { error } = await supabase.from("public_results").delete().eq("id", itemId);
      if (error) {
        res.status(500).json({ error: "Failed to delete result." });
        return;
      }
      await deleteStoredImageAssets([
        current.photo_path ? String(current.photo_path) : null,
        current.photo_detail_url ? String(current.photo_detail_url) : null,
        current.photo_thumb_url ? String(current.photo_thumb_url) : null
      ]);
      await writeAuditLog(supabase, session, "result.deleted", "result", itemId, `Deleted result: ${String(current.student_display_name)}`);
      res.status(200).json({ ok: true });
      return;
    }
  }
  if (resource === "notices") {
    if (method === "POST" && !itemId) {
      const parsed = noticeCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: "Check notice title and content." });
        return;
      }
      const { data, error } = await supabase.from("notices").insert({
        title: parsed.data.title,
        body: parsed.data.body,
        audience: parsed.data.audience,
        published_at: (/* @__PURE__ */ new Date()).toISOString(),
        is_published: parsed.data.isPublished
      }).select().single();
      if (error || !data) {
        res.status(500).json({ error: "Failed to create notice." });
        return;
      }
      await writeAuditLog(supabase, session, "notice.created", "notice", String(data.id), `Posted notice: ${parsed.data.title}`);
      res.status(201).json({ notice: mapNotice(data) });
      return;
    }
    if (method === "PATCH" && itemId) {
      const body = getBody(req);
      const { data, error } = await supabase.from("notices").update({ is_published: Boolean(body.isPublished) }).eq("id", itemId).select().single();
      if (error || !data) {
        res.status(404).json({ error: "Notice not found." });
        return;
      }
      res.status(200).json({ notice: mapNotice(data) });
      return;
    }
  }
  res.status(404).json({ error: `Admin endpoint not found: /api/admin/${route}` });
}
export {
  handler as default
};
