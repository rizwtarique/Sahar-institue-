import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildAdminCookie,
  buildClearAdminCookie,
  createServiceSupabase,
  extractAuthToken,
  getSupabaseConfig,
  isCsrfSafeForCookieMutation,
  isHttpsRequest,
  isSupabaseAuthConfigured,
  resolveActorProfileId,
  revokeSession,
  safeEqualStrings,
  signAdminToken,
  verifyAdminToken,
  verifySupabaseAdminCredentials,
  type AdminSessionPayload,
} from '../lib/serverAuth.js';
import {
  checkRateLimit,
  createCaptchaChallenge,
  getClientIp,
  RATE_LIMITS,
  setRateLimitHeaders,
  verifyCaptchaChallenge,
} from '../lib/security.js';
import { executePortalLogin, handleAdminUsersRoute } from '../lib/portalService.js';
import { handleAdminAcademicsRoute } from '../lib/academicService.js';
import { handleAdminAttendanceRoute } from '../lib/attendanceService.js';
import { handleAdminMaterialsRoute } from '../lib/materialsService.js';
import { handleAdminAssignmentsRoute } from '../lib/assignmentsService.js';
import { handleAdminExamsRoute } from '../lib/examsService.js';
import { handleAdminReportCardsRoute } from '../lib/reportCardsService.js';
import { handleAdminFeesRoute } from '../lib/feesService.js';
import { getInstituteAnalyticsReport } from '../lib/analyticsService.js';
import type { MediaFolder } from '../lib/mediaService.js';
import {
  courseCreateSchema,
  enquiryUpdateSchema,
  externalImageUrlSchema,
  facultyCreateSchema,
  facultyUpdateSchema,
  isUuid,
  noticeCreateSchema,
  resultCreateSchema,
  resultUpdateSchema,
  sortFacultyList,
  sortResultsList,
} from '../src/lib/validation.js';
import {
  appointmentSchema,
  computeAdmissionsAnalytics,
  siteSettingsSchema,
  successStorySchema,
} from '../src/lib/advancedUtils.js';
import type { AnalyticsRangePreset } from '../src/lib/advancedTypes.js';
import {
  decodeAndValidatePdfBase64,
  DEFAULT_GOOGLE_REVIEWS_URL,
  deleteStoredProspectusPdf,
  fetchGoogleReviews,
  getGoogleReviewsConfig,
  storeProspectusPdf,
} from '../lib/integrations.js';
import { INITIAL_COURSES, INITIAL_FACULTY, INITIAL_NOTICES } from '../src/lib/seedData.js';

interface ReqLike {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
  send?: (body: unknown) => void;
  end?: (chunk?: unknown) => void;
  headersSent?: boolean;
}

async function safeDeleteMediaAssets(urls: Array<string | null | undefined>): Promise<void> {
  const valid = urls.filter((u): u is string => typeof u === 'string' && u.length > 0);
  if (valid.length === 0) return;
  try {
    const { deleteStoredImageAssets } = await import('../lib/mediaService.js');
    await deleteStoredImageAssets(valid);
  } catch (err) {
    console.error('Media cleanup skipped:', (err as Error).message);
  }
}

function parseRoute(req: ReqLike): string {
  const qRoute = req.query?.route;
  if (typeof qRoute === 'string' && qRoute.trim()) {
    return qRoute.replace(/^\/+|\/+$/g, '');
  }
  if (Array.isArray(qRoute) && qRoute.length > 0) {
    return qRoute.join('/').replace(/^\/+|\/+$/g, '');
  }
  const url = req.url || '';
  const pathOnly = url.split('?')[0];
  return pathOnly.replace(/^\/api\/admin\/?/, '').replace(/\/+$/, '');
}

function getBody(req: ReqLike): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof req.body === 'object') return req.body as Record<string, unknown>;
  return {};
}

function makeInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'SI'
  );
}

async function writeAuditLog(
  supabase: SupabaseClient | null,
  session: AdminSessionPayload | null,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string,
) {
  if (!supabase) return;
  try {
    const actorId = await resolveActorProfileId(supabase, session);
    await supabase.from('audit_logs').insert({
      actor_id: actorId,
      actor_role: 'admin',
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      metadata: session?.email ? { email: session.email } : {},
    });
  } catch {
    // Non-fatal if audit_logs migration has not been applied yet
  }
}

function mapEnquiry(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    studentName: String(row.student_name ?? ''),
    parentName: String(row.parent_name ?? ''),
    phone: String(row.phone ?? ''),
    program: (row.program === 'NEET' ? 'NEET' : 'JEE') as 'JEE' | 'NEET',
    currentClass: String(row.current_class ?? ''),
    preferredCallbackTime: String(row.preferred_callback_time ?? ''),
    consentToContact: Boolean(row.consent_to_contact),
    status: String(row.status ?? 'new'),
    sourcePage: String(row.source_page ?? '/'),
    adminNotes: String(row.admin_notes ?? ''),
    email: row.email ? String(row.email) : '',
    enquirySource: row.enquiry_source ? String(row.enquiry_source) : String(row.source_page ?? 'website'),
    isTestOrArchived: Boolean(row.is_test_or_archived),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapCourse(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    slug: String(row.slug ?? 'jee'),
    name: String(row.name ?? ''),
    program: (row.program === 'NEET' ? 'NEET' : 'JEE') as 'JEE' | 'NEET',
    targetClass: String(row.target_class ?? ''),
    duration: String(row.duration ?? ''),
    subjects: Array.isArray(row.subjects) ? row.subjects.map(String) : [],
    weeklyHours: '18 hrs / week',
    mode: 'Offline Classroom · Batla House',
    description: String(row.description ?? ''),
    highlights: [
      'Direct offline classroom lectures',
      'Daily practice sheets and review sessions',
      'Periodic mock assessments',
    ],
    batches: [],
    isPublished: Boolean(row.is_published),
    isSample: false,
  };
}

function mapFaculty(row: Record<string, unknown>) {
  const displayName = String(row.display_name ?? '');
  const photoUrl = row.photo_path ? String(row.photo_path) : null;
  return {
    id: String(row.id),
    displayName,
    subject: String(row.subject ?? ''),
    designation: String(row.designation ?? ''),
    qualification: String(row.qualification ?? ''),
    experienceText: String(row.experience_text ?? ''),
    photoUrl,
    photoDetailUrl: row.photo_detail_url ? String(row.photo_detail_url) : photoUrl,
    photoThumbUrl: row.photo_thumb_url ? String(row.photo_thumb_url) : photoUrl,
    photoBlurUrl: row.photo_blur ? String(row.photo_blur) : null,
    initials: makeInitials(displayName),
    bio: String(row.bio ?? ''),
    achievements: String(row.achievements ?? ''),
    focusAreas: [String(row.subject ?? '')].filter(Boolean),
    displayOrder: Number(row.display_order ?? 0),
    isArchived: Boolean(row.is_archived),
    isPublished: Boolean(row.is_published),
    isSample: false,
    videoUrl: row.video_url ? String(row.video_url) : null,
    videoThumbnailUrl: row.video_thumbnail_url ? String(row.video_thumbnail_url) : null,
    videoDescription: row.video_description ? String(row.video_description) : '',
    videoPublished: Boolean(row.video_published),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? row.created_at ?? ''),
  };
}

function mapResult(row: Record<string, unknown>) {
  const photoUrl = row.photo_path ? String(row.photo_path) : null;
  return {
    id: String(row.id),
    studentDisplayName: String(row.student_display_name ?? ''),
    program: (row.program === 'NEET' ? 'NEET' : 'JEE') as 'JEE' | 'NEET',
    examYear: Number(row.exam_year ?? 2026),
    achievement: String(row.achievement ?? ''),
    rankOrScore: String(row.rank_or_score ?? ''),
    percentile: String(row.percentile ?? ''),
    streamNote: String(row.stream_note ?? 'Classroom Program'),
    course: row.course ? String(row.course) : '',
    academicSession: row.academic_session ? String(row.academic_session) : '',
    achievementTitle: row.achievement_title ? String(row.achievement_title) : '',
    achievementBadge: row.achievement_badge ? String(row.achievement_badge) : '',
    successStory: row.success_story ? String(row.success_story) : '',
    preparationJourney: row.preparation_journey ? String(row.preparation_journey) : '',
    photoUrl,
    photoDetailUrl: row.photo_detail_url ? String(row.photo_detail_url) : photoUrl,
    photoThumbUrl: row.photo_thumb_url ? String(row.photo_thumb_url) : photoUrl,
    photoBlurUrl: row.photo_blur ? String(row.photo_blur) : null,
    displayOrder: Number(row.display_order ?? 0),
    isArchived: Boolean(row.is_archived),
    permissionConfirmed: Boolean(row.permission_confirmed),
    isPublished: Boolean(row.is_published),
    isSample: false,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? row.created_at ?? ''),
  };
}

function mapNotice(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    audience: String(row.audience ?? 'all'),
    publishedAt: String(row.published_at ?? row.created_at ?? new Date().toISOString()),
    isPublished: Boolean(row.is_published),
  };
}

function mapAudit(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    actorRole: row.actor_role === 'system' ? 'system' : 'admin',
    action: String(row.action ?? ''),
    entityType: String(row.entity_type ?? ''),
    entityId: row.entity_id ? String(row.entity_id) : null,
    summary: String(row.summary ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapAppointment(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    enquiryId: row.enquiry_id ? String(row.enquiry_id) : null,
    studentName: String(row.student_name ?? ''),
    phone: String(row.phone ?? ''),
    program: (row.program === 'NEET' ? 'NEET' : row.program === 'OTHER' ? 'OTHER' : 'JEE') as 'JEE' | 'NEET' | 'OTHER',
    appointmentDate: String(row.appointment_date ?? ''),
    appointmentTime: String(row.appointment_time ?? ''),
    counsellor: String(row.counsellor ?? ''),
    status: String(row.status ?? 'scheduled'),
    notes: String(row.notes ?? ''),
    reminderScheduledAt: row.reminder_scheduled_at ? String(row.reminder_scheduled_at) : null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? row.created_at ?? ''),
  };
}

function mapSuccessStory(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    studentName: String(row.student_name ?? ''),
    examType: (row.exam_type === 'NEET' ? 'NEET' : row.exam_type === 'OTHER' ? 'OTHER' : 'JEE') as 'JEE' | 'NEET' | 'OTHER',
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
    verificationStatus: String(row.verification_status ?? 'draft'),
    verificationEvidence: String(row.verification_evidence ?? ''),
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

function mapProspectus(row: Record<string, unknown>) {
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

function authenticate(headers: Record<string, string | string[] | undefined>): {
  session: AdminSessionPayload | null;
  source: 'bearer' | 'cookie' | null;
} {
  const { token, source } = extractAuthToken(headers);
  const session = verifyAdminToken(token);
  if (!session) return { session: null, source: null };
  return { session, source };
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  try {
    const headers = req.headers || {};
    const method = (req.method || 'GET').toUpperCase();
    const route = parseRoute(req);
    const clientIp = getClientIp(headers);
    const secureCookie = isHttpsRequest(headers);
    const { adminPasscode, adminEmail } = getSupabaseConfig();
    const supabaseAuthEnabled = isSupabaseAuthConfigured();

    // Enforce route-specific rate limiting on every admin endpoint
    const ratePolicy =
      route === 'auth/captcha'
        ? RATE_LIMITS.adminCaptcha
        : route === 'auth/login' && method === 'POST'
          ? RATE_LIMITS.adminLogin
          : route === 'auth/setup' && method === 'POST'
            ? RATE_LIMITS.adminSetup
            : route.startsWith('auth/')
              ? RATE_LIMITS.adminAuthMeta
              : route === 'media/upload' && method === 'POST'
                ? RATE_LIMITS.adminMediaUpload
                : route === 'media/import-url' && method === 'POST'
                  ? RATE_LIMITS.adminMediaImport
                  : method === 'GET' || method === 'HEAD'
                    ? RATE_LIMITS.adminRead
                    : RATE_LIMITS.adminWrite;

    const rl = checkRateLimit(ratePolicy, clientIp);
    setRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({
        error: ratePolicy.message || 'Too many requests. Please try again later.',
      });
      return;
    }

  // Public CAPTCHA challenge endpoint for admin login
  if (method === 'GET' && route === 'auth/captcha') {
    res.status(200).json(createCaptchaChallenge());
    return;
  }

  // Public auth status endpoint
  if (method === 'GET' && route === 'auth/status') {
    const passcodeEnabled = Boolean(adminPasscode);
    const { session: adminSession } = authenticate(headers);
    res.status(200).json({
      setupRequired: !passcodeEnabled && !supabaseAuthEnabled,
      envConfigured: passcodeEnabled,
      supabaseAuthEnabled,
      adminEmailHint: supabaseAuthEnabled ? adminEmail : undefined,
      authenticated: Boolean(adminSession),
    });
    return;
  }

  // Session check endpoint (used to preserve authenticated session across page refreshes)
  if (method === 'GET' && route === 'auth/me') {
    const { session } = authenticate(headers);
    if (!session) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.status(200).json({
      authenticated: true,
      role: 'admin',
      email: session.email,
      provider: session.provider,
    });
    return;
  }

  // Sign out endpoint (revokes session ID + clears HttpOnly cookie)
  if (method === 'POST' && route === 'auth/logout') {
    const { session, source } = authenticate(headers);
    if (session && source === 'cookie' && !isCsrfSafeForCookieMutation(method, headers)) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
    if (session) {
      revokeSession(session.jti, session.exp);
      const supabase = createServiceSupabase();
      await writeAuditLog(supabase, session, 'admin.logout', 'auth', session.sub, 'Admin signed out');
    }
    res.setHeader('Set-Cookie', buildClearAdminCookie(secureCookie));
    res.status(200).json({ ok: true });
    return;
  }

  // First-run setup is disabled in serverless mode; configure secrets via Supabase/Vercel
  if (method === 'POST' && route === 'auth/setup') {
    res.status(409).json({
      error:
        'Configure ADMIN_PASSCODE or create an administrator user in Supabase Auth via Vercel Environment Variables.',
    });
    return;
  }

  // Administrator / Faculty unified login endpoint on /admin/login (CAPTCHA + strict server role enforcement)
  if (method === 'POST' && route === 'auth/login') {
    const body = getBody(req);
    if (body.loginAs === 'faculty') {
      const facResult = await executePortalLogin({
        body,
        expectedRole: 'faculty',
        secureCookie,
        viaAdminPortal: true,
      });
      if (!facResult.ok) {
        res.status(facResult.status).json(facResult.body);
        return;
      }
      res.setHeader('Set-Cookie', facResult.cookieHeader);
      res.status(200).json(facResult.payload);
      return;
    }

    const captchaCheck = verifyCaptchaChallenge(body.captchaToken, body.captchaAnswer);
    if (!captchaCheck.ok) {
      res.status(400).json({ error: captchaCheck.error, code: 'CAPTCHA_FAILED' });
      return;
    }

    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!password) {
      res.status(400).json({ error: 'Enter your administrator password.' });
      return;
    }

    let sessionInfo: { sub: string; email: string; provider: 'supabase' | 'passcode' } | null = null;

    if (email) {
      const check = await verifySupabaseAdminCredentials(email, password);
      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }
      sessionInfo = { sub: check.userId, email: check.email, provider: 'supabase' };
    } else if (adminPasscode && safeEqualStrings(password, adminPasscode)) {
      sessionInfo = { sub: 'admin', email: adminEmail, provider: 'passcode' };
    } else if (supabaseAuthEnabled) {
      const check = await verifySupabaseAdminCredentials(adminEmail, password);
      if (!check.ok) {
        res.status(check.status).json({
          error: check.status === 401 ? 'Incorrect administrator passcode.' : check.error,
        });
        return;
      }
      sessionInfo = { sub: check.userId, email: check.email, provider: 'supabase' };
    } else if (adminPasscode) {
      res.status(401).json({ error: 'Incorrect administrator passcode.' });
      return;
    } else {
      res.status(409).json({
        error:
          'No admin passcode is set on this deployment. Sign in with your Supabase administrator email and password, or configure ADMIN_PASSCODE in Vercel.',
      });
      return;
    }

    const { token } = signAdminToken(sessionInfo);
    res.setHeader('Set-Cookie', buildAdminCookie(token, secureCookie));
    const supabase = createServiceSupabase();
    await writeAuditLog(
      supabase,
      {
        ...sessionInfo,
        role: 'admin',
        jti: 'login',
        exp: Date.now() + 60_000,
      },
      'admin.login',
      'auth',
      sessionInfo.sub,
      `Admin signed in via ${sessionInfo.provider}`,
    );

    res.status(200).json({
      token,
      role: 'admin',
      email: sessionInfo.email,
      provider: sessionInfo.provider,
    });
    return;
  }

  // Everything below requires verified server-side admin authentication
  const { session, source } = authenticate(headers);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (source === 'cookie' && !isCsrfSafeForCookieMutation(method, headers)) {
    res.status(403).json({ error: 'Cross-origin state-changing request blocked.' });
    return;
  }

  // Media routes lazily import mediaService (sharp) so auth routes never load native image binaries
  if (route === 'media/upload' && method === 'POST') {
    const body = getBody(req);
    const folder = body.folder === 'results' ? 'results' : body.folder === 'faculty' ? 'faculty' : null;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
    if (!folder || !dataUrl) {
      res.status(400).json({ error: 'Select a valid PNG, JPEG, or WebP image file.' });
      return;
    }
    try {
      const { decodeBase64Image, processAndStoreImage } = await import('../lib/mediaService.js');
      const { buffer, declaredMime } = decodeBase64Image(dataUrl);
      const asset = await processAndStoreImage({ buffer, declaredMime, folder: folder as MediaFolder });
      const supabaseClient = createServiceSupabase();
      await writeAuditLog(
        supabaseClient,
        session,
        'media.uploaded',
        folder,
        asset.assetId,
        `Uploaded optimized WebP (${Math.round(asset.cardBytes / 1024)} KB card / ${Math.round(asset.thumbBytes / 1024)} KB thumb)`,
      );
      res.status(201).json({ asset });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || 'Image upload failed.' });
    }
    return;
  }

  if (route === 'media/import-url' && method === 'POST') {
    const parsed = externalImageUrlSchema.safeParse(getBody(req));
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Enter a valid public HTTPS image URL.',
      });
      return;
    }
    try {
      const { fetchSafeExternalImage, processAndStoreImage } = await import('../lib/mediaService.js');
      const { buffer, mimeType } = await fetchSafeExternalImage(parsed.data.url);
      const asset = await processAndStoreImage({
        buffer,
        declaredMime: mimeType,
        folder: parsed.data.folder,
      });
      const supabaseClient = createServiceSupabase();
      await writeAuditLog(
        supabaseClient,
        session,
        'media.imported',
        parsed.data.folder,
        asset.assetId,
        `Imported and optimized external image to ${Math.round(asset.cardBytes / 1024)} KB WebP`,
      );
      res.status(201).json({ asset });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || 'Unable to import external image URL.' });
    }
    return;
  }

  if (route === 'media' && method === 'DELETE') {
    const body = getBody(req);
    const urls = Array.isArray(body.urls) ? body.urls.filter((u): u is string => typeof u === 'string') : [];
    if (urls.length > 0) {
      await safeDeleteMediaAssets(urls);
    }
    res.status(200).json({ ok: true });
    return;
  }

  const supabase = createServiceSupabase();
  if (!supabase) {
    res.status(503).json({
      error:
        'Database storage is not configured on this serverless deployment. Configure server database credentials in Vercel.',
    });
    return;
  }

  // GET /api/admin/overview
  if (method === 'GET' && route === 'overview') {
    try {
      const [enqRes, coursesRes, facultyRes, resultsRes, noticesRes, auditRes] = await Promise.all([
        supabase.from('enquiries').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('courses').select('*').order('created_at', { ascending: false }),
        supabase.from('faculty').select('*').order('created_at', { ascending: false }),
        supabase.from('public_results').select('*').order('created_at', { ascending: false }),
        supabase.from('notices').select('*').order('created_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
      ]);

      res.status(200).json({
        enquiries: enqRes.error ? [] : (enqRes.data || []).map(mapEnquiry),
        courses:
          coursesRes.error || (coursesRes.data || []).length === 0
            ? INITIAL_COURSES
            : (coursesRes.data || []).map(mapCourse),
        faculty:
          facultyRes.error || (facultyRes.data || []).length === 0
            ? sortFacultyList(INITIAL_FACULTY)
            : sortFacultyList((facultyRes.data || []).map(mapFaculty)),
        results: resultsRes.error ? [] : sortResultsList((resultsRes.data || []).map(mapResult)),
        notices:
          noticesRes.error || (noticesRes.data || []).length === 0
            ? INITIAL_NOTICES
            : (noticesRes.data || []).map(mapNotice),
        auditLogs: auditRes.error ? [] : (auditRes.data || []).map(mapAudit),
        storageMode: 'supabase',
      });
      return;
    } catch {
      res.status(500).json({ error: 'Unable to load admin overview from Supabase.' });
      return;
    }
  }

  // GET /api/admin/audit-logs
  if (method === 'GET' && route === 'audit-logs') {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      res.status(200).json({ auditLogs: [] });
      return;
    }
    res.status(200).json({ auditLogs: (data || []).map(mapAudit) });
    return;
  }

  const parts = route.split('/').filter(Boolean);
  const resource = parts[0];
  const itemId = parts[1];

  // Admin User & Portal Account Provisioning (Students, Faculty, Admins)
  if (resource === 'users') {
    await handleAdminUsersRoute({
      method,
      itemId,
      body: getBody(req),
      supabase,
      session,
      res,
    });
    return;
  }

  // Admin Academic Core, Batches, Enrollments, Faculty Assignments & Timetables
  if (resource === 'academics') {
    await handleAdminAcademicsRoute({
      method,
      subRoute: parts.slice(1).join('/'),
      body: getBody(req),
      supabase,
      session,
      res,
    });
    return;
  }

  // Admin Attendance Oversight & Audited Corrections
  if (resource === 'attendance') {
    const queryMap: Record<string, string | string[] | undefined> = { ...(req.query || {}) };
    const qsPart = (req.url || '').split('?')[1];
    if (qsPart) {
      const sp = new URLSearchParams(qsPart);
      sp.forEach((val, key) => {
        if (queryMap[key] === undefined) queryMap[key] = val;
      });
    }
    await handleAdminAttendanceRoute({
      method,
      subRoute: parts.slice(1).join('/'),
      query: queryMap,
      body: getBody(req),
      supabase,
      session,
      res,
    });
    return;
  }

  // Admin Google Drive Study Materials Management
  if (resource === 'materials') {
    const queryMap: Record<string, string | string[] | undefined> = { ...(req.query || {}) };
    const qsPart = (req.url || '').split('?')[1];
    if (qsPart) {
      const sp = new URLSearchParams(qsPart);
      sp.forEach((val, key) => {
        if (queryMap[key] === undefined) queryMap[key] = val;
      });
    }
    await handleAdminMaterialsRoute({
      method,
      subRoute: parts.slice(1).join('/'),
      query: queryMap,
      body: getBody(req),
      supabase,
      session,
      res,
    });
    return;
  }

  // Admin Assignments & Submissions Oversight
  if (resource === 'assignments') {
    const queryMap: Record<string, string | string[] | undefined> = { ...(req.query || {}) };
    const qsPart = (req.url || '').split('?')[1];
    if (qsPart) {
      const sp = new URLSearchParams(qsPart);
      sp.forEach((val, key) => {
        if (queryMap[key] === undefined) queryMap[key] = val;
      });
    }
    await handleAdminAssignmentsRoute({
      method,
      subRoute: parts.slice(1).join('/'),
      query: queryMap,
      body: getBody(req),
      supabase,
      session,
      res,
    });
    return;
  }

  // Admin Examinations, Batch Templates & Result Approvals
  if (resource === 'exams') {
    const queryMap: Record<string, string | string[] | undefined> = { ...(req.query || {}) };
    const qsPart = (req.url || '').split('?')[1];
    if (qsPart) {
      const sp = new URLSearchParams(qsPart);
      sp.forEach((val, key) => {
        if (queryMap[key] === undefined) queryMap[key] = val;
      });
    }
    await handleAdminExamsRoute({
      method,
      subRoute: parts.slice(1).join('/'),
      query: queryMap,
      body: getBody(req),
      supabase,
      session,
      res,
    });
    return;
  }

  // Admin Result Approvals & QR-Verified PDF Report Cards (Phase 8)
  if (resource === 'report-cards') {
    await handleAdminReportCardsRoute({
      method,
      subRoute: parts.slice(1).join('/'),
      body: getBody(req),
      headers,
      supabase,
      session,
      res,
    });
    return;
  }

  // Admin Fee Structures, Student Accounts & Append-Only Ledger (Phase 9)
  if (resource === 'fees') {
    await handleAdminFeesRoute({
      method,
      subRoute: parts.slice(1).join('/'),
      body: getBody(req),
      supabase,
      session,
      res,
    });
    return;
  }

  // Admin Institute-Wide Operational Analytics & Audit Logs (Phase 10)
  if (method === 'GET' && route === 'institute-analytics') {
    const report = await getInstituteAnalyticsReport(supabase);
    res.status(200).json(report);
    return;
  }

  // Enquiries PATCH / DELETE
  if (resource === 'enquiries' && itemId) {
    if (!isUuid(itemId)) {
      res.status(404).json({ error: 'Enquiry not found.' });
      return;
    }
    if (method === 'PATCH') {
      const parsed = enquiryUpdateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid enquiry update.' });
        return;
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (parsed.data.status) patch.status = parsed.data.status;
      if (typeof parsed.data.adminNotes === 'string') patch.admin_notes = parsed.data.adminNotes;
      if (typeof parsed.data.email === 'string') patch.email = parsed.data.email;
      if (typeof parsed.data.enquirySource === 'string') patch.enquiry_source = parsed.data.enquirySource;
      if (typeof parsed.data.isTestOrArchived === 'boolean') patch.is_test_or_archived = parsed.data.isTestOrArchived;
      let { data, error } = await supabase
        .from('enquiries')
        .update(patch)
        .eq('id', itemId)
        .select()
        .single();
      if (error?.code === '42703') {
        const basePatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (parsed.data.status) basePatch.status = parsed.data.status;
        if (typeof parsed.data.adminNotes === 'string') basePatch.admin_notes = parsed.data.adminNotes;
        const retry = await supabase.from('enquiries').update(basePatch).eq('id', itemId).select().single();
        data = retry.data;
        error = retry.error;
      }
      if (error || !data) {
        res.status(404).json({ error: 'Enquiry not found.' });
        return;
      }
      await writeAuditLog(
        supabase,
        session,
        'enquiry.updated',
        'enquiry',
        itemId,
        `Updated enquiry status${parsed.data.status ? ` to ${parsed.data.status}` : ''}`,
      );
      res.status(200).json({ enquiry: mapEnquiry(data) });
      return;
    }
    if (method === 'DELETE') {
      const { error } = await supabase.from('enquiries').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: 'Failed to delete enquiry.' });
        return;
      }
      await writeAuditLog(supabase, session, 'enquiry.deleted', 'enquiry', itemId, `Deleted enquiry ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // Courses POST / PATCH
  if (resource === 'courses') {
    if (method === 'POST' && !itemId) {
      const parsed = courseCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: 'Check course details and try again.' });
        return;
      }
      const slug = `${parsed.data.program === 'NEET' ? 'neet' : 'jee'}-${crypto.randomUUID().slice(0, 6)}`;
      const { data, error } = await supabase
        .from('courses')
        .insert({
          slug,
          name: parsed.data.name,
          program: parsed.data.program,
          target_class: parsed.data.targetClass,
          duration: parsed.data.duration,
          subjects: parsed.data.subjects,
          description: parsed.data.description,
          is_published: parsed.data.isPublished,
        })
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to create course.' });
        return;
      }
      await writeAuditLog(supabase, session, 'course.created', 'course', String(data.id), `Created course: ${parsed.data.name}`);
      res.status(201).json({ course: mapCourse(data) });
      return;
    }
    if (method === 'PATCH' && itemId) {
      if (!isUuid(itemId)) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      const body = getBody(req);
      const isPublished = Boolean(body.isPublished);
      const { data, error } = await supabase
        .from('courses')
        .update({ is_published: isPublished })
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      res.status(200).json({ course: mapCourse(data) });
      return;
    }
  }

  // Faculty POST / PATCH / DELETE
  if (resource === 'faculty') {
    if (method === 'POST' && !itemId) {
      const parsed = facultyCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check faculty details and try again.' });
        return;
      }
      const { data, error } = await supabase
        .from('faculty')
        .insert({
          display_name: parsed.data.displayName,
          subject: parsed.data.subject,
          designation: parsed.data.designation || '',
          qualification: parsed.data.qualification || '',
          experience_text: parsed.data.experienceText || '',
          bio: parsed.data.bio,
          achievements: parsed.data.achievements || '',
          photo_path: parsed.data.photoUrl || null,
          photo_detail_url: parsed.data.photoDetailUrl || null,
          photo_thumb_url: parsed.data.photoThumbUrl || null,
          photo_blur: parsed.data.photoBlurUrl || null,
          display_order: parsed.data.displayOrder ?? 0,
          is_archived: Boolean(parsed.data.isArchived),
          is_published: parsed.data.isArchived ? false : parsed.data.isPublished,
          video_url: parsed.data.videoUrl || null,
          video_thumbnail_url: parsed.data.videoThumbnailUrl || null,
          video_description: parsed.data.videoDescription || '',
          video_published: Boolean(parsed.data.videoPublished),
        })
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to create faculty profile. Ensure migrations 0004 & 0005 have been applied.' });
        return;
      }
      await writeAuditLog(supabase, session, 'faculty.created', 'faculty', String(data.id), `Added faculty: ${parsed.data.displayName}`);
      res.status(201).json({ faculty: mapFaculty(data) });
      return;
    }
    if (method === 'PATCH' && itemId) {
      const parsed = facultyUpdateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid faculty update.' });
        return;
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (parsed.data.displayName !== undefined) patch.display_name = parsed.data.displayName;
      if (parsed.data.subject !== undefined) patch.subject = parsed.data.subject;
      if (parsed.data.designation !== undefined) patch.designation = parsed.data.designation;
      if (parsed.data.qualification !== undefined) patch.qualification = parsed.data.qualification;
      if (parsed.data.experienceText !== undefined) patch.experience_text = parsed.data.experienceText;
      if (parsed.data.bio !== undefined) patch.bio = parsed.data.bio;
      if (parsed.data.achievements !== undefined) patch.achievements = parsed.data.achievements;
      if (parsed.data.displayOrder !== undefined) patch.display_order = parsed.data.displayOrder;
      if (parsed.data.isArchived !== undefined) {
        patch.is_archived = parsed.data.isArchived;
        if (parsed.data.isArchived) patch.is_published = false;
      }
      if (parsed.data.isPublished !== undefined) patch.is_published = parsed.data.isPublished;
      if (parsed.data.photoUrl !== undefined) {
        patch.photo_path = parsed.data.photoUrl || null;
        patch.photo_detail_url = parsed.data.photoDetailUrl ?? null;
        patch.photo_thumb_url = parsed.data.photoThumbUrl ?? null;
        patch.photo_blur = parsed.data.photoBlurUrl ?? null;
      }
      if (parsed.data.videoUrl !== undefined) patch.video_url = parsed.data.videoUrl || null;
      if (parsed.data.videoThumbnailUrl !== undefined) patch.video_thumbnail_url = parsed.data.videoThumbnailUrl || null;
      if (parsed.data.videoDescription !== undefined) patch.video_description = parsed.data.videoDescription;
      if (parsed.data.videoPublished !== undefined) patch.video_published = parsed.data.videoPublished;

      const isUuidMatch = isUuid(itemId);
      const { data: existing } = isUuidMatch
        ? await supabase.from('faculty').select('*').eq('id', itemId).maybeSingle()
        : { data: null };

      if (!existing && itemId.startsWith('fac-')) {
        const seedTarget = INITIAL_FACULTY.find((f) => f.id === itemId);
        if (seedTarget) {
          // Promote all default seed faculty into Supabase so saving one keeps the rest visible
          const { count } = await supabase.from('faculty').select('id', { count: 'exact', head: true });
          if ((count ?? 0) === 0) {
            const seedRows = INITIAL_FACULTY.map((f) => {
              const base: Record<string, unknown> = {
                display_name: f.displayName,
                subject: f.subject,
                designation: f.designation || '',
                qualification: f.qualification || '',
                experience_text: f.experienceText || '',
                bio: f.bio,
                achievements: f.achievements || '',
                photo_path: f.photoUrl || null,
                photo_detail_url: f.photoDetailUrl || null,
                photo_thumb_url: f.photoThumbUrl || null,
                photo_blur: f.photoBlurUrl || null,
                display_order: f.displayOrder ?? 0,
                is_archived: Boolean(f.isArchived),
                is_published: Boolean(f.isPublished),
                video_url: f.videoUrl || null,
                video_thumbnail_url: f.videoThumbnailUrl || null,
                video_description: f.videoDescription || '',
                video_published: Boolean(f.videoPublished),
              };
              if (f.id === itemId) {
                Object.assign(base, patch);
              }
              return base;
            });
            const { data: insertedRows, error: insertErr } = await supabase
              .from('faculty')
              .insert(seedRows)
              .select();
            if (insertErr || !insertedRows) {
              res.status(500).json({
                error: insertErr?.code === '42703'
                  ? 'Run supabase/migrations/0005_advanced_platform.sql in Supabase SQL Editor to enable faculty video fields.'
                  : 'Failed to initialize faculty profile in database.',
              });
              return;
            }
            const targetName = String(patch.display_name || seedTarget.displayName);
            const matched = insertedRows.find((r) => String(r.display_name) === targetName) || insertedRows[0];
            await writeAuditLog(supabase, session, 'faculty.updated', 'faculty', String(matched.id), `Updated faculty: ${targetName}`);
            res.status(200).json({ faculty: mapFaculty(matched) });
            return;
          }
        }
      }

      if (!existing) {
        res.status(404).json({ error: 'Faculty profile not found.' });
        return;
      }

      const { data, error } = await supabase
        .from('faculty')
        .update(patch)
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({
          error: error?.code === '42703'
            ? 'Run supabase/migrations/0005_advanced_platform.sql in Supabase SQL Editor to enable faculty video fields.'
            : 'Failed to update faculty profile.',
        });
        return;
      }
      if (parsed.data.photoUrl !== undefined && existing.photo_path && existing.photo_path !== parsed.data.photoUrl) {
        await safeDeleteMediaAssets([String(existing.photo_path), existing.photo_detail_url ? String(existing.photo_detail_url) : null, existing.photo_thumb_url ? String(existing.photo_thumb_url) : null]);
      }
      await writeAuditLog(supabase, session, 'faculty.updated', 'faculty', itemId, `Updated faculty: ${String(data.display_name)}`);
      res.status(200).json({ faculty: mapFaculty(data) });
      return;
    }
    if (method === 'DELETE' && itemId) {
      if (!isUuid(itemId)) {
        res.status(404).json({ error: 'Faculty profile not found.' });
        return;
      }
      const { data: existing } = await supabase.from('faculty').select('*').eq('id', itemId).maybeSingle();
      if (!existing) {
        res.status(404).json({ error: 'Faculty profile not found.' });
        return;
      }
      const { error } = await supabase.from('faculty').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: 'Failed to delete faculty profile.' });
        return;
      }
      await safeDeleteMediaAssets([
        existing.photo_path ? String(existing.photo_path) : null,
        existing.photo_detail_url ? String(existing.photo_detail_url) : null,
        existing.photo_thumb_url ? String(existing.photo_thumb_url) : null,
      ]);
      await writeAuditLog(supabase, session, 'faculty.deleted', 'faculty', itemId, `Deleted faculty: ${String(existing.display_name)}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // Results & Student Achievers POST / PATCH / DELETE
  if (resource === 'results') {
    if (method === 'POST' && !itemId) {
      const parsed = resultCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Check result details and permission confirmation.',
        });
        return;
      }
      const baseInsert = {
        student_display_name: parsed.data.studentDisplayName,
        program: parsed.data.program,
        exam_year: parsed.data.examYear,
        achievement: parsed.data.achievement || '',
        rank_or_score: parsed.data.rankOrScore,
        percentile: parsed.data.percentile || '',
        stream_note: parsed.data.streamNote || 'Classroom Program',
        photo_path: parsed.data.photoUrl || null,
        photo_detail_url: parsed.data.photoDetailUrl || null,
        photo_thumb_url: parsed.data.photoThumbUrl || null,
        photo_blur: parsed.data.photoBlurUrl || null,
        display_order: parsed.data.displayOrder ?? 0,
        is_archived: Boolean(parsed.data.isArchived),
        permission_confirmed: parsed.data.permissionConfirmed,
        is_published: parsed.data.isArchived ? false : parsed.data.isPublished,
      };
      const extendedInsert = {
        ...baseInsert,
        course: parsed.data.course || '',
        academic_session: parsed.data.academicSession || '',
        achievement_title: parsed.data.achievementTitle || '',
        achievement_badge: parsed.data.achievementBadge || '',
        success_story: parsed.data.successStory || '',
        preparation_journey: parsed.data.preparationJourney || '',
      };
      let { data, error } = await supabase
        .from('public_results')
        .insert(extendedInsert)
        .select()
        .single();
      if (error?.code === '42703') {
        const retry = await supabase.from('public_results').insert(baseInsert).select().single();
        data = retry.data;
        error = retry.error;
      }
      if (error || !data) {
        res.status(500).json({ error: 'Failed to save student result record.' });
        return;
      }
      await writeAuditLog(supabase, session, 'result.created', 'result', String(data.id), `Added result: ${parsed.data.studentDisplayName}`);
      res.status(201).json({ result: mapResult(data) });
      return;
    }
    if (method === 'PATCH' && itemId) {
      if (!isUuid(itemId)) {
        res.status(404).json({ error: 'Result not found.' });
        return;
      }
      const parsed = resultUpdateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid result update.' });
        return;
      }
      const { data: current } = await supabase
        .from('public_results')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Result not found.' });
        return;
      }
      const nextPermission =
        parsed.data.permissionConfirmed !== undefined
          ? parsed.data.permissionConfirmed
          : Boolean(current.permission_confirmed);
      const nextArchived =
        parsed.data.isArchived !== undefined
          ? parsed.data.isArchived
          : Boolean(current.is_archived);
      const nextPublished = nextArchived
        ? false
        : parsed.data.isPublished !== undefined
          ? parsed.data.isPublished
          : Boolean(current.is_published);
      if (nextPublished && !nextPermission) {
        res.status(400).json({ error: 'Student/guardian permission must be confirmed before publishing.' });
        return;
      }
      const basePatch: Record<string, unknown> = {
        permission_confirmed: nextPermission,
        is_published: nextPublished,
        is_archived: nextArchived,
        updated_at: new Date().toISOString(),
      };
      if (parsed.data.studentDisplayName !== undefined) basePatch.student_display_name = parsed.data.studentDisplayName;
      if (parsed.data.program !== undefined) basePatch.program = parsed.data.program;
      if (parsed.data.examYear !== undefined) basePatch.exam_year = parsed.data.examYear;
      if (parsed.data.rankOrScore !== undefined) basePatch.rank_or_score = parsed.data.rankOrScore;
      if (parsed.data.percentile !== undefined) basePatch.percentile = parsed.data.percentile;
      if (parsed.data.achievement !== undefined) basePatch.achievement = parsed.data.achievement;
      if (parsed.data.streamNote !== undefined) basePatch.stream_note = parsed.data.streamNote;
      if (parsed.data.displayOrder !== undefined) basePatch.display_order = parsed.data.displayOrder;
      if (parsed.data.photoUrl !== undefined) {
        basePatch.photo_path = parsed.data.photoUrl || null;
        basePatch.photo_detail_url = parsed.data.photoDetailUrl ?? null;
        basePatch.photo_thumb_url = parsed.data.photoThumbUrl ?? null;
        basePatch.photo_blur = parsed.data.photoBlurUrl ?? null;
      }
      const extendedPatch: Record<string, unknown> = { ...basePatch };
      if (parsed.data.course !== undefined) extendedPatch.course = parsed.data.course;
      if (parsed.data.academicSession !== undefined) extendedPatch.academic_session = parsed.data.academicSession;
      if (parsed.data.achievementTitle !== undefined) extendedPatch.achievement_title = parsed.data.achievementTitle;
      if (parsed.data.achievementBadge !== undefined) extendedPatch.achievement_badge = parsed.data.achievementBadge;
      if (parsed.data.successStory !== undefined) extendedPatch.success_story = parsed.data.successStory;
      if (parsed.data.preparationJourney !== undefined) extendedPatch.preparation_journey = parsed.data.preparationJourney;

      let { data, error } = await supabase
        .from('public_results')
        .update(extendedPatch)
        .eq('id', itemId)
        .select()
        .single();
      if (error?.code === '42703') {
        const retry = await supabase
          .from('public_results')
          .update(basePatch)
          .eq('id', itemId)
          .select()
          .single();
        data = retry.data;
        error = retry.error;
      }
      if (error || !data) {
        res.status(500).json({ error: 'Failed to update result.' });
        return;
      }
      if (parsed.data.photoUrl !== undefined && current.photo_path && current.photo_path !== parsed.data.photoUrl) {
        await safeDeleteMediaAssets([String(current.photo_path), current.photo_detail_url ? String(current.photo_detail_url) : null, current.photo_thumb_url ? String(current.photo_thumb_url) : null]);
      }
      await writeAuditLog(supabase, session, 'result.updated', 'result', itemId, `Updated result: ${String(data.student_display_name)}`);
      res.status(200).json({ result: mapResult(data) });
      return;
    }
    if (method === 'DELETE' && itemId) {
      if (!isUuid(itemId)) {
        res.status(404).json({ error: 'Result not found.' });
        return;
      }
      const { data: current } = await supabase
        .from('public_results')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Result not found.' });
        return;
      }
      const { error } = await supabase.from('public_results').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: 'Failed to delete result.' });
        return;
      }
      await safeDeleteMediaAssets([
        current.photo_path ? String(current.photo_path) : null,
        current.photo_detail_url ? String(current.photo_detail_url) : null,
        current.photo_thumb_url ? String(current.photo_thumb_url) : null,
      ]);
      await writeAuditLog(supabase, session, 'result.deleted', 'result', itemId, `Deleted result: ${String(current.student_display_name)}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // Notices POST / PATCH
  if (resource === 'notices') {
    if (method === 'POST' && !itemId) {
      const parsed = noticeCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: 'Check notice title and content.' });
        return;
      }
      const { data, error } = await supabase
        .from('notices')
        .insert({
          title: parsed.data.title,
          body: parsed.data.body,
          audience: parsed.data.audience,
          published_at: new Date().toISOString(),
          is_published: parsed.data.isPublished,
        })
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to create notice.' });
        return;
      }
      await writeAuditLog(supabase, session, 'notice.created', 'notice', String(data.id), `Posted notice: ${parsed.data.title}`);
      res.status(201).json({ notice: mapNotice(data) });
      return;
    }
    if (method === 'PATCH' && itemId) {
      if (!isUuid(itemId)) {
        res.status(404).json({ error: 'Notice not found.' });
        return;
      }
      const body = getBody(req);
      const { data, error } = await supabase
        .from('notices')
        .update({ is_published: Boolean(body.isPublished) })
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(404).json({ error: 'Notice not found.' });
        return;
      }
      res.status(200).json({ notice: mapNotice(data) });
      return;
    }
  }

  // GET /api/admin/crm
  if (method === 'GET' && route === 'crm') {
    const [aptRes, storyRes, prospRes, setRes] = await Promise.all([
      supabase.from('counselling_appointments').select('*').order('appointment_date', { ascending: false }),
      supabase.from('success_stories').select('*').order('display_order', { ascending: true }),
      supabase.from('prospectuses').select('*').order('uploaded_at', { ascending: false }),
      supabase.from('site_settings').select('*').eq('id', 'default').maybeSingle(),
    ]);
    const hasMissing =
      Boolean(aptRes.error) ||
      Boolean(storyRes.error) ||
      Boolean(prospRes.error);
    const settingsRow = (setRes.data ?? {}) as Record<string, unknown>;
    const siteSettings = {
      googleReviewsUrl: String(settingsRow.google_reviews_url || DEFAULT_GOOGLE_REVIEWS_URL),
      googleReviewsVisible: settingsRow.google_reviews_visible !== false,
      googleReviewsHiddenIds: Array.isArray(settingsRow.google_reviews_hidden_ids)
        ? settingsRow.google_reviews_hidden_ids.map(String)
        : [],
      counsellors: Array.isArray(settingsRow.counsellors) ? settingsRow.counsellors.map(String) : ['Admissions Desk'],
    };
    const gCfg = getGoogleReviewsConfig(siteSettings.googleReviewsUrl);
    res.status(200).json({
      appointments: aptRes.error ? [] : (aptRes.data || []).map((r) => mapAppointment(r as Record<string, unknown>)),
      successStories: storyRes.error
        ? []
        : (storyRes.data || []).map((r) => mapSuccessStory(r as Record<string, unknown>)),
      prospectuses: prospRes.error
        ? []
        : (prospRes.data || []).map((r) => mapProspectus(r as Record<string, unknown>)),
      siteSettings,
      googleReviewsStatus: {
        configured: gCfg.configured,
        missingVars: gCfg.missingVars,
        reviewsUrl: gCfg.reviewsUrl,
      },
      storageMode: 'supabase',
      migrationNote: hasMissing
        ? 'Run supabase/migrations/0005_advanced_platform.sql in Supabase SQL Editor to enable full persistence for appointments, stories, and prospectus.'
        : undefined,
    });
    return;
  }

  // GET /api/admin/analytics
  if (method === 'GET' && route === 'analytics') {
    const rawPreset = typeof req.query?.preset === 'string' ? req.query.preset : '30d';
    const preset = (['today', '7d', '30d', 'month', '3m', 'custom'].includes(rawPreset)
      ? rawPreset
      : '30d') as AnalyticsRangePreset;
    const startDate = typeof req.query?.startDate === 'string' ? req.query.startDate : undefined;
    const endDate = typeof req.query?.endDate === 'string' ? req.query.endDate : undefined;
    const enqRes = await supabase
      .from('enquiries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(2000);
    const enquiries = enqRes.error ? [] : (enqRes.data || []).map(mapEnquiry);
    res.status(200).json({ report: computeAdmissionsAnalytics(enquiries, { preset, startDate, endDate }) });
    return;
  }

  // Counselling Appointments CRUD
  if (resource === 'appointments') {
    if (method === 'POST' && !itemId) {
      const parsed = appointmentSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid appointment.' });
        return;
      }
      const { data, error } = await supabase
        .from('counselling_appointments')
        .insert({
          enquiry_id: parsed.data.enquiryId || null,
          student_name: parsed.data.studentName,
          phone: parsed.data.phone,
          program: parsed.data.program,
          appointment_date: parsed.data.appointmentDate,
          appointment_time: parsed.data.appointmentTime,
          counsellor: parsed.data.counsellor || '',
          status: parsed.data.status || 'scheduled',
          notes: parsed.data.notes || '',
        })
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Unable to save appointment. Ensure migration 0005 is applied.' });
        return;
      }
      const appointment = mapAppointment(data as Record<string, unknown>);
      await writeAuditLog(
        supabase,
        session,
        'appointment.created',
        'appointment',
        appointment.id,
        `Booked counselling for ${appointment.studentName}`,
      );
      res.status(201).json({ appointment });
      return;
    }
    if (method === 'PATCH' && itemId) {
      const b = getBody(req);
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof b.appointmentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.appointmentDate)) {
        patch.appointment_date = b.appointmentDate;
      }
      if (typeof b.appointmentTime === 'string' && b.appointmentTime.trim()) {
        patch.appointment_time = b.appointmentTime.trim().slice(0, 60);
      }
      if (typeof b.counsellor === 'string') {
        patch.counsellor = b.counsellor.trim().slice(0, 80);
      }
      if (typeof b.status === 'string') {
        if (!['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'].includes(b.status)) {
          res.status(400).json({ error: 'Invalid appointment status.' });
          return;
        }
        patch.status = b.status;
      }
      if (typeof b.notes === 'string') {
        patch.notes = b.notes.trim().slice(0, 600);
      }
      const { data, error } = await supabase
        .from('counselling_appointments')
        .update(patch)
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
      const appointment = mapAppointment(data as Record<string, unknown>);
      await writeAuditLog(
        supabase,
        session,
        'appointment.updated',
        'appointment',
        appointment.id,
        `Updated appointment for ${appointment.studentName} (${appointment.status})`,
      );
      res.status(200).json({ appointment });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { data: existing } = await supabase
        .from('counselling_appointments')
        .select('id, student_name')
        .eq('id', itemId)
        .maybeSingle();
      if (!existing) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
      const { error } = await supabase.from('counselling_appointments').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: 'Failed to delete appointment.' });
        return;
      }
      await writeAuditLog(
        supabase,
        session,
        'appointment.deleted',
        'appointment',
        itemId,
        `Deleted appointment for ${String(existing.student_name ?? itemId)}`,
      );
      res.status(200).json({ ok: true });
      return;
    }
  }

  // Success Stories CRUD
  if (resource === 'success-stories') {
    if (method === 'POST' && !itemId) {
      const parsed = successStorySchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check success story details.' });
        return;
      }
      const d = parsed.data;
      const wantsPublish = d.published || d.verificationStatus === 'published';
      if (wantsPublish && !d.consentName) {
        res.status(400).json({ error: 'Confirm student/parent consent before publishing.' });
        return;
      }
      const now = new Date().toISOString();
      const isVerifiedOrPublished = d.verificationStatus === 'verified' || wantsPublish;
      const nextStatus = d.isArchived ? 'draft' : wantsPublish ? 'published' : d.verificationStatus;
      const { data, error } = await supabase
        .from('success_stories')
        .insert({
          student_name: d.studentName,
          exam_type: d.examType,
          academic_year: d.academicYear,
          rank_text: d.rankText,
          percentile: d.percentile,
          institute_selection: d.instituteSelection,
          achievement_title: d.achievementTitle,
          description: d.description,
          image_url: d.imageUrl,
          image_thumb_url: d.imageThumbUrl,
          image_blur: d.imageBlurUrl,
          video_url: d.videoUrl,
          verification_status: nextStatus,
          verification_evidence: d.verificationEvidence,
          verified_at: isVerifiedOrPublished ? now : null,
          verified_by: isVerifiedOrPublished ? session.email || 'admin' : null,
          consent_name: d.consentName,
          consent_photo: d.consentPhoto,
          consent_rank: d.consentRank,
          consent_video: d.consentVideo,
          is_featured: d.isFeatured,
          is_archived: d.isArchived,
          published: d.isArchived ? false : wantsPublish,
          display_order: d.displayOrder,
        })
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Unable to save success story. Ensure migration 0005 is applied.' });
        return;
      }
      const story = mapSuccessStory(data as Record<string, unknown>);
      await writeAuditLog(
        supabase,
        session,
        'story.created',
        'success_story',
        story.id,
        `Added success story: ${story.studentName} (${story.verificationStatus})`,
      );
      res.status(201).json({ story });
      return;
    }
    if (method === 'PATCH' && itemId) {
      const { data: current } = await supabase
        .from('success_stories')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Success story not found.' });
        return;
      }
      const currentMapped = mapSuccessStory(current as Record<string, unknown>);
      const parsed = successStorySchema.safeParse({ ...currentMapped, ...getBody(req) });
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid success story update.' });
        return;
      }
      const d = parsed.data;
      const wantsPublish = d.published || d.verificationStatus === 'published';
      if (wantsPublish && !d.consentName) {
        res.status(400).json({ error: 'Confirm student/parent consent before publishing.' });
        return;
      }
      const now = new Date().toISOString();
      const isVerifiedOrPublished = d.verificationStatus === 'verified' || wantsPublish;
      const nextStatus = d.isArchived ? 'draft' : wantsPublish ? 'published' : d.verificationStatus;
      const { data, error } = await supabase
        .from('success_stories')
        .update({
          student_name: d.studentName,
          exam_type: d.examType,
          academic_year: d.academicYear,
          rank_text: d.rankText,
          percentile: d.percentile,
          institute_selection: d.instituteSelection,
          achievement_title: d.achievementTitle,
          description: d.description,
          image_url: d.imageUrl,
          image_thumb_url: d.imageThumbUrl,
          image_blur: d.imageBlurUrl,
          video_url: d.videoUrl,
          verification_status: nextStatus,
          verification_evidence: d.verificationEvidence,
          verified_at: isVerifiedOrPublished ? currentMapped.verifiedAt || now : null,
          verified_by: isVerifiedOrPublished ? currentMapped.verifiedBy || session.email || 'admin' : null,
          consent_name: d.consentName,
          consent_photo: d.consentPhoto,
          consent_rank: d.consentRank,
          consent_video: d.consentVideo,
          is_featured: d.isFeatured,
          is_archived: d.isArchived,
          published: d.isArchived ? false : wantsPublish,
          display_order: d.displayOrder,
          updated_at: now,
        })
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to update success story.' });
        return;
      }
      if (current.image_url && current.image_url !== d.imageUrl) {
        await safeDeleteMediaAssets([
          String(current.image_url),
          current.image_thumb_url ? String(current.image_thumb_url) : null,
        ]);
      }
      const story = mapSuccessStory(data as Record<string, unknown>);
      await writeAuditLog(
        supabase,
        session,
        'story.updated',
        'success_story',
        story.id,
        `Updated success story: ${story.studentName} (${story.verificationStatus})`,
      );
      res.status(200).json({ story });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { data: current } = await supabase
        .from('success_stories')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Success story not found.' });
        return;
      }
      const { error } = await supabase.from('success_stories').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: 'Failed to delete success story.' });
        return;
      }
      await safeDeleteMediaAssets([
        current.image_url ? String(current.image_url) : null,
        current.image_thumb_url ? String(current.image_thumb_url) : null,
      ]);
      await writeAuditLog(
        supabase,
        session,
        'story.deleted',
        'success_story',
        itemId,
        `Deleted success story: ${String(current.student_name ?? itemId)}`,
      );
      res.status(200).json({ ok: true });
      return;
    }
  }

  // Prospectus PDF upload / publish / archive / delete
  if (resource === 'prospectuses') {
    if (method === 'POST' && !itemId) {
      try {
        const b = getBody(req);
        const { buffer, sizeBytes } = decodeAndValidatePdfBase64(typeof b.dataUrl === 'string' ? b.dataUrl : '');
        const id = crypto.randomUUID();
        const title =
          typeof b.title === 'string' && b.title.trim()
            ? b.title.trim().slice(0, 140)
            : 'SAHAR Institute Prospectus';
        const academicYear =
          typeof b.academicYear === 'string' && b.academicYear.trim()
            ? b.academicYear.trim().slice(0, 30)
            : '2026-27';
        const description = typeof b.description === 'string' ? b.description.trim().slice(0, 500) : '';
        const wantsPublish = Boolean(b.published);
        const stored = await storeProspectusPdf(id, buffer);
        if (wantsPublish) {
          await supabase.from('prospectuses').update({ published: false }).eq('published', true).neq('id', id);
        }
        const { data, error } = await supabase
          .from('prospectuses')
          .insert({
            id,
            title,
            academic_year: academicYear,
            description,
            file_url: stored.fileUrl,
            file_path: stored.filePath,
            file_size_bytes: sizeBytes,
            published: wantsPublish,
            is_archived: false,
          })
          .select()
          .single();
        if (error || !data) {
          await deleteStoredProspectusPdf(id, stored.filePath);
          res.status(500).json({ error: 'Unable to save prospectus metadata. Ensure migration 0005 is applied.' });
          return;
        }
        const prospectus = mapProspectus(data as Record<string, unknown>);
        await writeAuditLog(
          supabase,
          session,
          'prospectus.uploaded',
          'prospectus',
          prospectus.id,
          `Uploaded PDF prospectus: ${prospectus.title} (${prospectus.academicYear})`,
        );
        res.status(201).json({ prospectus });
        return;
      } catch (err) {
        res.status(400).json({ error: (err as Error).message || 'Invalid PDF upload.' });
        return;
      }
    }
    if (method === 'PATCH' && itemId) {
      const { data: current } = await supabase
        .from('prospectuses')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Prospectus not found.' });
        return;
      }
      const b = getBody(req);
      const nextArchived =
        typeof b.isArchived === 'boolean' ? b.isArchived : Boolean(current.is_archived);
      const nextPublished = nextArchived
        ? false
        : typeof b.published === 'boolean'
          ? b.published
          : Boolean(current.published);

      if (nextPublished) {
        await supabase.from('prospectuses').update({ published: false }).eq('published', true).neq('id', itemId);
      }

      const patch: Record<string, unknown> = {
        is_archived: nextArchived,
        published: nextPublished,
        updated_at: new Date().toISOString(),
      };
      if (typeof b.title === 'string' && b.title.trim()) patch.title = b.title.trim().slice(0, 140);
      if (typeof b.academicYear === 'string') patch.academic_year = b.academicYear.trim().slice(0, 30);
      if (typeof b.description === 'string') patch.description = b.description.trim().slice(0, 500);

      const { data, error } = await supabase
        .from('prospectuses')
        .update(patch)
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to update prospectus.' });
        return;
      }
      const prospectus = mapProspectus(data as Record<string, unknown>);
      await writeAuditLog(
        supabase,
        session,
        'prospectus.updated',
        'prospectus',
        prospectus.id,
        `Updated prospectus: ${prospectus.title}`,
      );
      res.status(200).json({ prospectus });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { data: current } = await supabase
        .from('prospectuses')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Prospectus not found.' });
        return;
      }
      const { error } = await supabase.from('prospectuses').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: 'Failed to delete prospectus.' });
        return;
      }
      await deleteStoredProspectusPdf(itemId, current.file_path ? String(current.file_path) : null);
      await writeAuditLog(
        supabase,
        session,
        'prospectus.deleted',
        'prospectus',
        itemId,
        `Deleted prospectus: ${String(current.title ?? itemId)}`,
      );
      res.status(200).json({ ok: true });
      return;
    }
  }

  // Refresh live Google Maps Reviews directly via Google Places API
  if (route === 'google-reviews/refresh' && (method === 'POST' || method === 'GET')) {
    const { data: setRow } = await supabase.from('site_settings').select('*').eq('id', 'default').maybeSingle();
    const s = (setRow ?? {}) as Record<string, unknown>;
    const googleReviews = await fetchGoogleReviews({
      overrideUrl: s.google_reviews_url ? String(s.google_reviews_url) : undefined,
      visible: s.google_reviews_visible !== false,
      hiddenIds: Array.isArray(s.google_reviews_hidden_ids) ? s.google_reviews_hidden_ids.map(String) : [],
      forceRefresh: true,
    });
    res.status(200).json({ googleReviews });
    return;
  }

  // Website Settings PATCH (merge with existing row so partial updates never wipe other settings)
  if (route === 'settings' && method === 'PATCH') {
    const { data: existing } = await supabase.from('site_settings').select('*').eq('id', 'default').maybeSingle();
    const row = (existing ?? {}) as Record<string, unknown>;
    const baseSettings = {
      googleReviewsUrl: String(row.google_reviews_url || DEFAULT_GOOGLE_REVIEWS_URL),
      googleReviewsVisible: row.google_reviews_visible !== false,
      googleReviewsHiddenIds: Array.isArray(row.google_reviews_hidden_ids)
        ? row.google_reviews_hidden_ids.map(String)
        : [],
      counsellors: Array.isArray(row.counsellors) ? row.counsellors.map(String) : ['Admissions Desk'],
    };
    const parsed = siteSettingsSchema.safeParse({ ...baseSettings, ...getBody(req) });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings.' });
      return;
    }
    const { data, error } = await supabase
      .from('site_settings')
      .upsert({
        id: 'default',
        google_reviews_url: parsed.data.googleReviewsUrl,
        google_reviews_visible: parsed.data.googleReviewsVisible,
        google_reviews_hidden_ids: parsed.data.googleReviewsHiddenIds,
        counsellors: parsed.data.counsellors,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error || !data) {
      res.status(500).json({ error: 'Unable to save settings. Ensure migration 0005 is applied.' });
      return;
    }
    await writeAuditLog(
      supabase,
      session,
      'settings.updated',
      'site_settings',
      'default',
      'Updated website & integration settings',
    );
    res.status(200).json({ siteSettings: parsed.data });
    return;
  }

  res.status(404).json({ error: `Admin endpoint not found: /api/admin/${route}` });
  } catch (err) {
    console.error('Admin API handler error:', (err as Error)?.message || 'Unknown error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error while processing admin request.' });
    }
  }
}
