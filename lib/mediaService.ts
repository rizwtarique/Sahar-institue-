import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import type { Metadata } from 'sharp';
import { createServiceSupabase, getSupabaseConfig } from './serverAuth.js';

export const MEDIA_BUCKET = 'sahar-media';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB strict cap
export const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const ALLOWED_FOLDERS = new Set(['faculty', 'results']);

const LOCAL_MEDIA_ROOT = path.resolve(process.cwd(), 'data', 'media');
const FETCH_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
const MAX_INPUT_PIXELS = 40_000_000; // Decompression-bomb guard

export type MediaFolder = 'faculty' | 'results';

export interface ProcessedMediaAsset {
  assetId: string;
  folder: MediaFolder;
  photoUrl: string; // Card WebP (~640px max, ~30–80 KB)
  photoDetailUrl: string; // Detail WebP (~1000px max, ~80–180 KB)
  photoThumbUrl: string; // Thumb WebP (160x160, ~8–25 KB)
  photoBlurUrl: string; // Tiny 16x16 WebP base64 placeholder
  originalBytes: number;
  cardBytes: number;
  thumbBytes: number;
  detailBytes: number;
  width: number;
  height: number;
  storageBackend: 'supabase' | 'local';
}

export function detectImageMimeFromMagicBytes(buffer: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (buffer.length < 12) return null;

  // Reject SVG / XML / HTML sniffing even if disguised with a wrong extension or Content-Type
  const headText = buffer.subarray(0, 128).toString('utf8').trimStart().toLowerCase();
  if (headText.startsWith('<svg') || headText.startsWith('<?xml') || headText.startsWith('<!doctype html') || headText.startsWith('<html')) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function isBlockedIpAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // Private 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
    if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }
  if (family === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) return true; // Link-local fe80::/10
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      if (net.isIP(mapped) === 4) return isBlockedIpAddress(mapped);
    }
    return false;
  }
  return true;
}

export async function validateSafeExternalImageUrl(rawUrl: string): Promise<{ ok: true; url: URL } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'Enter a valid HTTPS image URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only HTTPS image URLs are allowed.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Image URLs must not contain embedded credentials.' };
  }
  if (parsed.port && parsed.port !== '443') {
    return { ok: false, error: 'Only standard HTTPS port 443 is permitted.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { ok: false, error: 'This image host is not allowed.' };
  }

  // Literal IP check
  const bareHost = host.replace(/^\[|\]$/g, '');
  if (net.isIP(bareHost)) {
    if (isBlockedIpAddress(bareHost)) {
      return { ok: false, error: 'Private or loopback addresses are blocked.' };
    }
    return { ok: true, url: parsed };
  }

  // DNS resolution check to prevent DNS aliases pointing at private/metadata networks
  try {
    const records = await dns.lookup(bareHost, { all: true });
    if (!records.length) {
      return { ok: false, error: 'Could not resolve the image host.' };
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        return { ok: false, error: 'Image host resolves to a restricted network address.' };
      }
    }
  } catch {
    return { ok: false, error: 'Unable to verify image host. Check the URL and try again.' };
  }

  return { ok: true, url: parsed };
}

export async function fetchSafeExternalImage(rawUrl: string): Promise<{ buffer: Buffer; mimeType: string }> {
  let currentUrl = rawUrl.trim();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const check = await validateSafeExternalImageUrl(currentUrl);
    if (!check.ok) {
      throw new Error(check.error);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(check.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'image/webp,image/png,image/jpeg;q=0.9,*/*;q=0.1',
          'User-Agent': 'SaharInstituteMediaImporter/1.0',
        },
      });
    } catch {
      clearTimeout(timeout);
      throw new Error('Could not download the image URL within the timeout window.');
    }

    // Handle redirect hops safely
    if (response.status >= 300 && response.status < 400) {
      clearTimeout(timeout);
      const location = response.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error('Too many redirects while fetching the image URL.');
      }
      currentUrl = new URL(location, check.url).toString();
      continue;
    }

    if (!response.ok) {
      clearTimeout(timeout);
      throw new Error(`Image server returned HTTP ${response.status}.`);
    }

    const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (contentType && !ALLOWED_IMAGE_MIMES.has(contentType)) {
      clearTimeout(timeout);
      throw new Error('URL does not point to a supported PNG, JPEG, or WebP image.');
    }

    const declaredLen = Number(response.headers.get('content-length') || 0);
    if (declaredLen > MAX_IMAGE_BYTES) {
      clearTimeout(timeout);
      throw new Error('External image exceeds the 5 MB maximum size limit.');
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;

    if (!response.body) {
      clearTimeout(timeout);
      throw new Error('Image response was empty.');
    }

    const reader = response.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_IMAGE_BYTES) {
          await reader.cancel();
          throw new Error('External image exceeds the 5 MB maximum size limit.');
        }
        chunks.push(Buffer.from(value));
      }
    } finally {
      clearTimeout(timeout);
    }

    const buffer = Buffer.concat(chunks);
    const detected = detectImageMimeFromMagicBytes(buffer);
    if (!detected) {
      throw new Error('Downloaded file is not a valid PNG, JPEG, or WebP image.');
    }
    return { buffer, mimeType: detected };
  }

  throw new Error('Failed to fetch image URL.');
}

async function ensureBucketExists(): Promise<boolean> {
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
      allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    });
    return !error || error.message.toLowerCase().includes('already exists');
  } catch {
    return false;
  }
}

export function resolveLocalMediaPath(folder: string, assetId: string, filename: string): string | null {
  if (!ALLOWED_FOLDERS.has(folder)) return null;
  if (!/^[a-f0-9-]{8,40}$/i.test(assetId)) return null;
  if (!/^(card|detail|thumb)\.webp$/.test(filename)) return null;

  const resolved = path.resolve(LOCAL_MEDIA_ROOT, folder, assetId, filename);
  if (!resolved.startsWith(LOCAL_MEDIA_ROOT + path.sep)) return null;
  return resolved;
}

export async function processAndStoreImage(params: {
  buffer: Buffer;
  declaredMime?: string;
  folder: MediaFolder;
}): Promise<ProcessedMediaAsset> {
  const { buffer, declaredMime, folder } = params;

  if (!ALLOWED_FOLDERS.has(folder)) {
    throw new Error('Invalid image category.');
  }
  if (!buffer.length) {
    throw new Error('Image file is empty.');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 5 MB maximum upload size.');
  }
  if (declaredMime && !ALLOWED_IMAGE_MIMES.has(declaredMime.toLowerCase())) {
    throw new Error('Only PNG, JPEG, and WebP images are supported. SVG and other formats are blocked.');
  }

  const detectedMime = detectImageMimeFromMagicBytes(buffer);
  if (!detectedMime) {
    throw new Error('Invalid image format. Upload a real PNG, JPEG, or WebP photograph.');
  }

  // Lazily load sharp so bundled serverless auth routes never initialize native image binaries
  const { default: sharp } = await import('sharp');

  // Decode & verify metadata with sharp (auto-orient, decompression bomb guard, strip all EXIF/XMP metadata)
  let metadata: Metadata;
  try {
    metadata = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).metadata();
  } catch {
    throw new Error('Unable to decode image. The file may be corrupted or unsupported.');
  }

  if (!metadata.format || !['png', 'jpeg', 'webp'].includes(metadata.format)) {
    throw new Error('Only PNG, JPEG, and WebP images are supported.');
  }

  // Generate optimized WebP variants (metadata is stripped by default in sharp)
  const [cardBuf, detailBuf, thumbBuf, blurBuf] = await Promise.all([
    sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: 640, height: 640, fit: 'cover', position: 'attention' })
      .webp({ quality: 78, effort: 4 })
      .toBuffer(),
    sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80, effort: 4 })
      .toBuffer(),
    sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: 160, height: 160, fit: 'cover', position: 'attention' })
      .webp({ quality: 72, effort: 4 })
      .toBuffer(),
    sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: 16, height: 16, fit: 'cover' })
      .webp({ quality: 30 })
      .toBuffer(),
  ]);

  const cardMeta = await sharp(cardBuf).metadata();
  const assetId = crypto.randomUUID();
  const photoBlurUrl = `data:image/webp;base64,${blurBuf.toString('base64')}`;

  const supabase = createServiceSupabase();
  if (supabase) {
    const ready = await ensureBucketExists();
    if (ready) {
      const basePath = `${folder}/${assetId}`;
      const uploadOpts = {
        contentType: 'image/webp',
        cacheControl: '31536000',
        upsert: true,
      };
      const [upCard, upDetail, upThumb] = await Promise.all([
        supabase.storage.from(MEDIA_BUCKET).upload(`${basePath}/card.webp`, cardBuf, uploadOpts),
        supabase.storage.from(MEDIA_BUCKET).upload(`${basePath}/detail.webp`, detailBuf, uploadOpts),
        supabase.storage.from(MEDIA_BUCKET).upload(`${basePath}/thumb.webp`, thumbBuf, uploadOpts),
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
          storageBackend: 'supabase',
        };
      }
    }
  }

  // Safe local disk fallback when running Express without a provisioned Supabase Storage bucket
  const targetDir = path.resolve(LOCAL_MEDIA_ROOT, folder, assetId);
  if (!targetDir.startsWith(LOCAL_MEDIA_ROOT + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, 'card.webp'), cardBuf);
  fs.writeFileSync(path.join(targetDir, 'detail.webp'), detailBuf);
  fs.writeFileSync(path.join(targetDir, 'thumb.webp'), thumbBuf);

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
    storageBackend: 'local',
  };
}

function parseManagedMediaRef(url: string | null | undefined): {
  backend: 'supabase' | 'local';
  folder: string;
  assetId: string;
} | null {
  if (!url) return null;

  // Local media format: /api/media/{faculty|results}/{uuid}/{card|detail|thumb}.webp
  const localMatch = url.match(/^\/api\/media\/(faculty|results)\/([a-f0-9-]{8,40})\/(?:card|detail|thumb)\.webp$/i);
  if (localMatch) {
    return { backend: 'local', folder: localMatch[1], assetId: localMatch[2] };
  }

  // Supabase Storage public URL format: .../storage/v1/object/public/sahar-media/{folder}/{uuid}/...
  const { url: supabaseUrl } = getSupabaseConfig();
  if (supabaseUrl && url.startsWith(supabaseUrl)) {
    const marker = `/storage/v1/object/public/${MEDIA_BUCKET}/`;
    const idx = url.indexOf(marker);
    if (idx !== -1) {
      const rest = url.slice(idx + marker.length);
      const sbMatch = rest.match(/^(faculty|results)\/([a-f0-9-]{8,40})\/(?:card|detail|thumb)\.webp$/i);
      if (sbMatch) {
        return { backend: 'supabase', folder: sbMatch[1], assetId: sbMatch[2] };
      }
    }
  }

  return null;
}

export async function deleteStoredImageAssets(urls: Array<string | null | undefined>): Promise<void> {
  const seen = new Set<string>();

  for (const url of urls) {
    const ref = parseManagedMediaRef(url);
    if (!ref) continue;
    const key = `${ref.backend}:${ref.folder}:${ref.assetId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (ref.backend === 'supabase') {
      const supabase = createServiceSupabase();
      if (supabase) {
        try {
          await supabase.storage.from(MEDIA_BUCKET).remove([
            `${ref.folder}/${ref.assetId}/card.webp`,
            `${ref.folder}/${ref.assetId}/detail.webp`,
            `${ref.folder}/${ref.assetId}/thumb.webp`,
          ]);
        } catch {
          // Non-fatal cleanup
        }
      }
    } else {
      const dir = path.resolve(LOCAL_MEDIA_ROOT, ref.folder, ref.assetId);
      if (dir.startsWith(LOCAL_MEDIA_ROOT + path.sep) && fs.existsSync(dir)) {
        try {
          fs.rmSync(dir, { recursive: true, force: true });
        } catch {
          // Non-fatal cleanup
        }
      }
    }
  }
}

export function decodeBase64Image(dataUrlOrBase64: string): { buffer: Buffer; declaredMime?: string } {
  const trimmed = dataUrlOrBase64.trim();
  const dataUrlMatch = trimmed.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (dataUrlMatch) {
    const declaredMime = dataUrlMatch[1].toLowerCase();
    const raw = dataUrlMatch[2].replace(/\s+/g, '');
    return { buffer: Buffer.from(raw, 'base64'), declaredMime };
  }
  if (/^[A-Za-z0-9+/=\s]+$/.test(trimmed)) {
    return { buffer: Buffer.from(trimmed.replace(/\s+/g, ''), 'base64') };
  }
  throw new Error('Invalid image upload payload.');
}
