import fs from 'fs';
import path from 'path';
import { createServiceSupabase } from './serverAuth.js';
import type { GoogleReviewItem, GoogleReviewsPayload } from '../src/lib/advancedTypes.js';

export const PROSPECTUS_BUCKET = 'sahar-prospectus';
export const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB cap
const LOCAL_PROSPECTUS_ROOT = path.resolve(process.cwd(), 'data', 'prospectus');

export const DEFAULT_GOOGLE_REVIEWS_URL = 'https://maps.app.goo.gl/rhwUgwXiQRstrtCS9';
export const DEFAULT_GOOGLE_PLACE_QUERY = 'SAHAR INSTITUTE Batla House Okhla Delhi';

// --------- PDF Prospectus Validation & Safe Storage ---------

export function isPdfMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

export function decodeAndValidatePdfBase64(dataUrlOrBase64: string): { buffer: Buffer; sizeBytes: number } {
  const trimmed = dataUrlOrBase64.trim();
  if (!trimmed) {
    throw new Error('Select a valid PDF prospectus file.');
  }
  let base64Payload = trimmed;
  const match = trimmed.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    const mime = match[1].toLowerCase().trim();
    if (mime !== 'application/pdf') {
      throw new Error('Only PDF files (.pdf) are accepted for the prospectus.');
    }
    base64Payload = match[2];
  }
  const buffer = Buffer.from(base64Payload, 'base64');
  if (buffer.length === 0) {
    throw new Error('The uploaded PDF file appears to be empty.');
  }
  if (buffer.length > MAX_PDF_BYTES) {
    throw new Error('PDF exceeds the 20 MB maximum file size.');
  }
  if (!isPdfMagicBytes(buffer)) {
    throw new Error('Invalid PDF content. Please upload an authentic PDF document.');
  }
  return { buffer, sizeBytes: buffer.length };
}

export function resolveLocalProspectusPath(id: string): string | null {
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(id)) return null;
  const resolved = path.resolve(LOCAL_PROSPECTUS_ROOT, `${id}.pdf`);
  if (!resolved.startsWith(LOCAL_PROSPECTUS_ROOT + path.sep)) return null;
  return resolved;
}

export async function ensureProspectusBucket(): Promise<boolean> {
  const supabase = createServiceSupabase();
  if (!supabase) return false;
  try {
    const { data: buckets } = await supabase.storage.listBuckets();
    if (buckets?.some((b) => b.name === PROSPECTUS_BUCKET)) {
      return true;
    }
    const { error } = await supabase.storage.createBucket(PROSPECTUS_BUCKET, {
      public: false,
      fileSizeLimit: MAX_PDF_BYTES,
      allowedMimeTypes: ['application/pdf'],
    });
    return !error || error.message.toLowerCase().includes('already exists');
  } catch {
    return false;
  }
}

export async function storeProspectusPdf(
  id: string,
  buffer: Buffer,
): Promise<{ fileUrl: string; filePath: string; backend: 'supabase' | 'local' }> {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  const storagePath = `prospectus/${safeId}.pdf`;
  const supabase = createServiceSupabase();
  if (supabase) {
    try {
      const ready = await ensureProspectusBucket();
      if (ready) {
        const { error } = await supabase.storage
          .from(PROSPECTUS_BUCKET)
          .upload(storagePath, buffer, { contentType: 'application/pdf', upsert: true });
        if (!error) {
          return {
            fileUrl: `/api/prospectus/${safeId}/download`,
            filePath: storagePath,
            backend: 'supabase',
          };
        }
      }
    } catch {
      // Fall through to local storage when running on Express without bucket access
    }
  }
  fs.mkdirSync(LOCAL_PROSPECTUS_ROOT, { recursive: true });
  const localPath = resolveLocalProspectusPath(safeId);
  if (!localPath) throw new Error('Invalid prospectus file identifier.');
  fs.writeFileSync(localPath, buffer);
  return {
    fileUrl: `/api/prospectus/${safeId}/download`,
    filePath: storagePath,
    backend: 'local',
  };
}

export async function deleteStoredProspectusPdf(id: string, filePath?: string | null): Promise<void> {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  const storagePath = filePath || (safeId ? `prospectus/${safeId}.pdf` : '');
  const supabase = createServiceSupabase();
  if (supabase && storagePath) {
    try {
      await supabase.storage.from(PROSPECTUS_BUCKET).remove([storagePath]);
    } catch {
      // Non-fatal cleanup
    }
  }
  const localPath = resolveLocalProspectusPath(safeId);
  if (localPath && fs.existsSync(localPath)) {
    try {
      fs.unlinkSync(localPath);
    } catch {
      // Non-fatal cleanup
    }
  }
}

// --------- Official Google Places API (New) Reviews Integration (zero fabricated reviews) ---------

interface PlacesReviewRaw {
  name?: string;
  rating?: number;
  text?: { text?: string };
  relativePublishTimeDescription?: string;
  publishTime?: string;
  googleMapsUri?: string;
  authorAttribution?: {
    displayName?: string;
    uri?: string;
    photoUri?: string;
  };
}

interface PlacesPlaceRaw {
  id?: string;
  displayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: PlacesReviewRaw[];
}

let cachedReviews: { cacheKey: string; expiresAt: number; payload: GoogleReviewsPayload } | null = null;
// Halt / latch on 429, 403, or 400 to prevent automated retry loops
let latchedError: { cacheKey: string; message: string } | null = null;

export function resetGoogleReviewsCacheForTest(): void {
  cachedReviews = null;
  latchedError = null;
}

export function getGoogleReviewsConfig(overrideUrl?: string, overridePlaceId?: string) {
  const apiKey = (
    process.env.GOOGLE_PLACES_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
  const placeId = (overridePlaceId?.trim() || process.env.GOOGLE_PLACE_ID?.trim() || '').trim();
  const reviewsUrl = (
    overrideUrl?.trim() ||
    process.env.GOOGLE_REVIEWS_URL?.trim() ||
    DEFAULT_GOOGLE_REVIEWS_URL
  );
  const missingVars: string[] = [];
  if (!apiKey) missingVars.push('VITE_GOOGLE_MAPS_API_KEY');
  return {
    apiKey,
    placeId,
    reviewsUrl,
    configured: Boolean(apiKey),
    missingVars,
  };
}

function mapPlaceReviews(data: PlacesPlaceRaw, fallbackReviewsUrl: string): GoogleReviewsPayload {
  const reviews: GoogleReviewItem[] = (data.reviews || [])
    .filter((r) => typeof r.rating === 'number' && (r.text?.text || r.authorAttribution?.displayName))
    .map((r, idx) => ({
      id: r.name || `rev-${idx}`,
      authorName: r.authorAttribution?.displayName || 'Google Reviewer',
      authorUri: r.authorAttribution?.uri || null,
      authorPhotoUri: r.authorAttribution?.photoUri || null,
      rating: r.rating as number,
      text: r.text?.text || '',
      relativeTime: r.relativePublishTimeDescription || '',
      publishTime: r.publishTime || null,
      googleMapsUri: r.googleMapsUri || null,
    }));

  return {
    configured: true,
    visible: true,
    status: 'ok',
    reviewsUrl: data.googleMapsUri || fallbackReviewsUrl,
    placeId: data.id || null,
    placeName: data.displayName?.text || null,
    rating: typeof data.rating === 'number' ? data.rating : null,
    totalReviews: typeof data.userRatingCount === 'number' ? data.userRatingCount : null,
    reviews,
  };
}

export async function fetchGoogleReviews(options: {
  overrideUrl?: string;
  overridePlaceId?: string;
  visible?: boolean;
  hiddenIds?: string[];
  forceRefresh?: boolean;
}): Promise<GoogleReviewsPayload> {
  const cfg = getGoogleReviewsConfig(options.overrideUrl, options.overridePlaceId);
  const visible = options.visible !== false;
  const hiddenSet = new Set(options.hiddenIds || []);

  if (!visible) {
    return {
      configured: cfg.configured,
      visible: false,
      status: 'hidden',
      reviewsUrl: cfg.reviewsUrl,
      rating: null,
      totalReviews: null,
      reviews: [],
    };
  }

  if (!cfg.configured) {
    return {
      configured: false,
      visible: true,
      status: 'unconfigured',
      reviewsUrl: cfg.reviewsUrl,
      rating: null,
      totalReviews: null,
      reviews: [],
      message: 'Connect Google Maps Places API on the server to display live verified Google Reviews.',
    };
  }

  const cacheKey = `${cfg.apiKey.slice(-6)}:${cfg.placeId || DEFAULT_GOOGLE_PLACE_QUERY}`;

  if (options.forceRefresh) {
    cachedReviews = null;
    latchedError = null;
  }

  if (latchedError && latchedError.cacheKey === cacheKey) {
    return {
      configured: true,
      visible: true,
      status: 'error',
      reviewsUrl: cfg.reviewsUrl,
      rating: null,
      totalReviews: null,
      reviews: [],
      message: latchedError.message,
    };
  }

  const now = Date.now();
  if (cachedReviews && cachedReviews.cacheKey === cacheKey && cachedReviews.expiresAt > now) {
    return {
      ...cachedReviews.payload,
      reviewsUrl: cfg.reviewsUrl && cfg.reviewsUrl !== DEFAULT_GOOGLE_REVIEWS_URL ? cfg.reviewsUrl : cachedReviews.payload.reviewsUrl,
      reviews: cachedReviews.payload.reviews.filter((r) => !hiddenSet.has(r.id)),
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    let res: Response;
    let placeData: PlacesPlaceRaw | null = null;

    if (cfg.placeId) {
      const fields = 'id,displayName,rating,userRatingCount,reviews,googleMapsUri';
      const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(cfg.placeId)}`;
      res = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': cfg.apiKey,
          'X-Goog-FieldMask': fields,
          'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
        },
        signal: controller.signal,
      });
      if (res.ok) {
        placeData = (await res.json()) as PlacesPlaceRaw;
      }
    } else {
      const fields =
        'places.id,places.displayName,places.rating,places.userRatingCount,places.reviews,places.googleMapsUri';
      res = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': cfg.apiKey,
          'X-Goog-FieldMask': fields,
          'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
        },
        body: JSON.stringify({
          textQuery: DEFAULT_GOOGLE_PLACE_QUERY,
          pageSize: 1,
          languageCode: 'en',
          regionCode: 'IN',
        }),
        signal: controller.signal,
      });
      if (res.ok) {
        const searchData = (await res.json()) as { places?: PlacesPlaceRaw[] };
        placeData = searchData.places?.[0] ?? null;
      }
    }

    clearTimeout(timeout);

    if (!res.ok) {
      const errorMsg =
        res.status === 429
          ? 'Google Places API quota exceeded (429). Please view reviews directly on Google Maps.'
          : res.status === 403 || res.status === 400
            ? 'Google Places API request could not be authorized for live reviews right now. View all verified reviews on Google Maps.'
            : 'Unable to load Google Reviews right now. Please view them directly on Google Maps.';

      // Strictly halt/latch on 429, 403, or 400 (no automatic retries)
      if (res.status === 429 || res.status === 403 || res.status === 400) {
        latchedError = { cacheKey, message: errorMsg };
      }

      return {
        configured: true,
        visible: true,
        status: 'error',
        reviewsUrl: cfg.reviewsUrl,
        rating: null,
        totalReviews: null,
        reviews: [],
        message: errorMsg,
      };
    }

    if (!placeData) {
      return {
        configured: true,
        visible: true,
        status: 'ok',
        reviewsUrl: cfg.reviewsUrl,
        placeId: cfg.placeId || null,
        rating: null,
        totalReviews: null,
        reviews: [],
      };
    }

    const payload = mapPlaceReviews(placeData, cfg.reviewsUrl);
    cachedReviews = { cacheKey, expiresAt: now + 15 * 60_000, payload };

    return {
      ...payload,
      reviews: payload.reviews.filter((r) => !hiddenSet.has(r.id)),
    };
  } catch {
    clearTimeout(timeout);
    return {
      configured: true,
      visible: true,
      status: 'error',
      reviewsUrl: cfg.reviewsUrl,
      rating: null,
      totalReviews: null,
      reviews: [],
      message: 'Google Reviews are temporarily unavailable.',
    };
  }
}
