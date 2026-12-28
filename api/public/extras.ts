import { createServiceSupabase } from '../../lib/serverAuth.js';
import {
  DEFAULT_GOOGLE_REVIEWS_URL,
  fetchGoogleReviews,
} from '../../lib/integrations.js';
import {
  appointmentSchema,
  sanitizeSuccessStoryForPublic,
} from '../../src/lib/advancedUtils.js';
import type {
  ProspectusRecord,
  PublicExtrasData,
  SiteSettings,
  SuccessStory,
} from '../../src/lib/advancedTypes.js';
import {
  checkRateLimit,
  getClientIp,
  RATE_LIMITS,
  setRateLimitHeaders,
} from '../../lib/security.js';
import { verifyPublicReportToken } from '../../lib/reportCardsService.js';

interface ReqLike {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  redirect?: (status: number, url: string) => void;
  end?: (data?: string) => void;
}

function mapStory(row: Record<string, unknown>): SuccessStory {
  return {
    id: String(row.id),
    studentName: String(row.student_name ?? ''),
    examType: (row.exam_type === 'NEET' ? 'NEET' : row.exam_type === 'OTHER' ? 'OTHER' : 'JEE'),
    academicYear: Number(row.academic_year ?? new Date().getFullYear()),
    rankText: String(row.rank_text ?? ''),
    percentile: String(row.percentile ?? ''),
    instituteSelection: String(row.institute_selection ?? ''),
    achievementTitle: String(row.achievement_title ?? ''),
    description: String(row.description ?? ''),
    imageUrl: row.image_url ? String(row.image_url) : null,
    imageThumbUrl: row.image_thumb_url ? String(row.image_thumb_url) : null,
    imageBlurUrl: row.image_blur ? String(row.image_blur) : null,
    videoUrl: row.video_url ? String(row.video_url) : null,
    verificationStatus: (row.verification_status as SuccessStory['verificationStatus']) || 'draft',
    verificationEvidence: '',
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    verifiedBy: row.verified_by ? String(row.verified_by) : null,
    consentName: Boolean(row.consent_name),
    consentPhoto: Boolean(row.consent_photo),
    consentRank: Boolean(row.consent_rank),
    consentVideo: Boolean(row.consent_video),
    isFeatured: Boolean(row.is_featured),
    isArchived: Boolean(row.is_archived),
    published: Boolean(row.published),
    displayOrder: Number(row.display_order ?? 0),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? row.created_at ?? ''),
  };
}

function mapProspectus(row: Record<string, unknown>): ProspectusRecord {
  return {
    id: String(row.id),
    title: String(row.title ?? 'SAHAR Institute Prospectus'),
    academicYear: String(row.academic_year ?? ''),
    description: String(row.description ?? ''),
    fileUrl: String(row.file_url ?? ''),
    filePath: row.file_path ? String(row.file_path) : undefined,
    fileSizeBytes: Number(row.file_size_bytes ?? 0),
    published: Boolean(row.published),
    isArchived: Boolean(row.is_archived),
    uploadedAt: String(row.uploaded_at ?? row.created_at ?? ''),
  };
}

function defaultSettings(): SiteSettings {
  return {
    googleReviewsUrl: DEFAULT_GOOGLE_REVIEWS_URL,
    googleReviewsVisible: true,
    googleReviewsHiddenIds: [],
    counsellors: [],
  };
}

function getBody(req: ReqLike): unknown {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  const method = (req.method || 'GET').toUpperCase();

  // Optional POST action for booking counselling sessions via the same serverless function
  if (method === 'POST') {
    const clientIp = getClientIp(req.headers);
    const rl = checkRateLimit(RATE_LIMITS.enquirySubmit, clientIp);
    setRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({ error: RATE_LIMITS.enquirySubmit.message || 'Too many requests.' });
      return;
    }

    const parsed = appointmentSchema.safeParse(getBody(req));
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Check booking details and try again.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const supabase = createServiceSupabase();
    if (!supabase) {
      res.status(503).json({
        error: 'Counselling booking storage is not configured on this deployment.',
      });
      return;
    }

    const { data, error } = await supabase
      .from('counselling_appointments')
      .insert({
        student_name: parsed.data.studentName,
        phone: parsed.data.phone,
        program: parsed.data.program,
        appointment_date: parsed.data.appointmentDate,
        appointment_time: parsed.data.appointmentTime,
        status: 'scheduled',
        notes: parsed.data.notes || '',
      })
      .select('*')
      .single();

    if (error || !data) {
      res.status(500).json({
        error: 'Unable to save appointment. Ensure migration 0005_advanced_platform.sql has been applied.',
      });
      return;
    }

    const row = data as Record<string, unknown>;
    res.status(201).json({
      ok: true,
      appointment: {
        id: String(row.id),
        enquiryId: row.enquiry_id ? String(row.enquiry_id) : null,
        studentName: String(row.student_name ?? ''),
        phone: String(row.phone ?? ''),
        program: row.program === 'NEET' ? 'NEET' : row.program === 'OTHER' ? 'OTHER' : 'JEE',
        appointmentDate: String(row.appointment_date ?? ''),
        appointmentTime: String(row.appointment_time ?? ''),
        counsellor: String(row.counsellor ?? ''),
        status: String(row.status ?? 'scheduled'),
        notes: String(row.notes ?? ''),
        reminderScheduledAt: row.reminder_scheduled_at ? String(row.reminder_scheduled_at) : null,
        createdAt: String(row.created_at ?? ''),
        updatedAt: String(row.updated_at ?? row.created_at ?? ''),
      },
    });
    return;
  }

  if (method !== 'GET') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const action = typeof req.query?.action === 'string' ? req.query.action : '';
  if (action === 'verify-result') {
    const clientIp = getClientIp(req.headers);
    const rl = checkRateLimit(RATE_LIMITS.portalRead, clientIp);
    setRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({ error: RATE_LIMITS.portalRead.message || 'Too many verification requests.' });
      return;
    }
    const rawToken =
      typeof req.query?.token === 'string'
        ? req.query.token
        : Array.isArray(req.query?.token)
          ? String(req.query.token[0] || '')
          : '';
    const supabaseVerify = createServiceSupabase();
    const verified = await verifyPublicReportToken({ supabase: supabaseVerify, token: rawToken });
    res.status(verified.statusCode).json(verified.payload);
    return;
  }

  let successStories: SuccessStory[] = [];
  let prospectus: ProspectusRecord | null = null;
  let settings: SiteSettings = defaultSettings();

  const supabase = createServiceSupabase();
  if (supabase) {
    try {
      const [storiesRes, prospRes, settingsRes] = await Promise.all([
        supabase
          .from('success_stories')
          .select('*')
          .eq('published', true)
          .eq('verification_status', 'published')
          .eq('is_archived', false)
          .order('display_order', { ascending: true })
          .order('academic_year', { ascending: false }),
        supabase
          .from('prospectuses')
          .select('*')
          .eq('published', true)
          .eq('is_archived', false)
          .order('uploaded_at', { ascending: false })
          .limit(1),
        supabase.from('site_settings').select('*').eq('id', 'default').maybeSingle(),
      ]);

      if (!storiesRes.error && storiesRes.data) {
        successStories = storiesRes.data
          .map((row) => sanitizeSuccessStoryForPublic(mapStory(row as Record<string, unknown>)))
          .filter((s): s is SuccessStory => s !== null);
      }

      if (!prospRes.error && prospRes.data && prospRes.data.length > 0) {
        prospectus = mapProspectus(prospRes.data[0] as Record<string, unknown>);
      }

      if (!settingsRes.error && settingsRes.data) {
        const s = settingsRes.data as Record<string, unknown>;
        settings = {
          googleReviewsUrl: String(s.google_reviews_url || DEFAULT_GOOGLE_REVIEWS_URL),
          googleReviewsVisible: s.google_reviews_visible !== false,
          googleReviewsHiddenIds: Array.isArray(s.google_reviews_hidden_ids)
            ? s.google_reviews_hidden_ids.map(String)
            : [],
          counsellors: Array.isArray(s.counsellors) ? s.counsellors.map(String) : [],
        };
      }
    } catch {
      // Safe fallback when migration 0005 is not yet applied
    }
  }

  const googleReviews = await fetchGoogleReviews({
    overrideUrl: settings.googleReviewsUrl,
    visible: settings.googleReviewsVisible,
    hiddenIds: settings.googleReviewsHiddenIds,
  });

  const payload: PublicExtrasData = {
    successStories,
    prospectus,
    googleReviews,
  };

  res.status(200).json(payload);
}
