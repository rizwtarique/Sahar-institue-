import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  courseCreateSchema,
  enquirySchema,
  enquiryUpdateSchema,
  externalImageUrlSchema,
  facultyCreateSchema,
  facultyUpdateSchema,
  isHoneypotTriggered,
  isUuid,
  noticeCreateSchema,
  resultCreateSchema,
  resultUpdateSchema,
  sortFacultyList,
  sortResultsList,
} from './src/lib/validation';
import {
  decodeAchievementStoryMeta,
  encodeAchievementWithStoryMeta,
  mergeResultStoryMeta,
} from './src/lib/resultStoryCodec';
import {
  decodeBase64Image,
  deleteStoredImageAssets,
  fetchSafeExternalImage,
  processAndStoreImage,
  resolveLocalMediaPath,
  type MediaFolder,
} from './lib/mediaService';
import {
  checkRateLimit,
  createCaptchaChallenge,
  getClientIp,
  RATE_LIMITS,
  setRateLimitHeaders,
  verifyCaptchaChallenge,
  type RateLimitPolicy,
} from './lib/security';
import {
  buildAdminCookie,
  buildClearAdminCookie,
  createServiceSupabase,
  extractAuthToken,
  getSupabaseConfig,
  hashPassword,
  isCsrfSafeForCookieMutation,
  isHttpsRequest,
  isSupabaseAuthConfigured,
  revokeSession,
  safeEqualStrings,
  signAdminToken,
  verifyAdminToken,
  verifyPassword,
  verifySupabaseAdminCredentials,
} from './lib/serverAuth';
import { executePortalLogin, handleAdminUsersRoute, handlePortalEndpoint } from './lib/portalService';
import { handleAdminAcademicsRoute } from './lib/academicService';
import { handleAdminAttendanceRoute } from './lib/attendanceService';
import { handleAdminMaterialsRoute } from './lib/materialsService';
import { handleAdminAssignmentsRoute } from './lib/assignmentsService';
import { handleAdminExamsRoute } from './lib/examsService';
import {
  handleAdminReportCardsRoute,
  verifyPublicReportToken,
} from './lib/reportCardsService';
import { handleAdminFeesRoute } from './lib/feesService';
import { getInstituteAnalyticsReport } from './lib/analyticsService';
import {
  decodeAndValidatePdfBase64,
  DEFAULT_GOOGLE_REVIEWS_URL,
  deleteStoredProspectusPdf,
  fetchGoogleReviews,
  getGoogleReviewsConfig,
  PROSPECTUS_BUCKET,
  resolveLocalProspectusPath,
  storeProspectusPdf,
} from './lib/integrations';
import {
  appointmentSchema,
  computeAdmissionsAnalytics,
  sanitizeSuccessStoryForPublic,
  siteSettingsSchema,
  successStorySchema,
} from './src/lib/advancedUtils';
import type {
  AnalyticsRangePreset,
  CounsellingAppointment,
  ProspectusRecord,
  SiteSettings,
  SuccessStory,
} from './src/lib/advancedTypes';
import {
  INITIAL_COURSES,
  INITIAL_ENQUIRIES,
  INITIAL_FACULTY,
  INITIAL_NOTICES,
  INITIAL_RESULTS,
} from './src/lib/seedData';
import type {
  AuditLogEntry,
  Course,
  Enquiry,
  FacultyMember,
  Notice,
  PublicResult,
} from './src/lib/types';

interface StoreState {
  adminPasswordHash: string | null;
  enquiries: Enquiry[];
  courses: Course[];
  faculty: FacultyMember[];
  results: PublicResult[];
  notices: Notice[];
  auditLogs: AuditLogEntry[];
  appointments: CounsellingAppointment[];
  successStories: SuccessStory[];
  prospectuses: ProspectusRecord[];
  siteSettings: SiteSettings;
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

const supabase: SupabaseClient | null = createServiceSupabase();

function defaultSiteSettings(): SiteSettings {
  return {
    googleReviewsUrl: process.env.GOOGLE_REVIEWS_URL?.trim() || DEFAULT_GOOGLE_REVIEWS_URL,
    googleReviewsVisible: true,
    googleReviewsHiddenIds: [],
    counsellors: ['Admissions Desk', 'Senior Counsellor'],
  };
}

function createInitialStore(): StoreState {
  return {
    adminPasswordHash: null,
    enquiries: [...INITIAL_ENQUIRIES],
    courses: [...INITIAL_COURSES],
    faculty: [...INITIAL_FACULTY],
    results: [...INITIAL_RESULTS],
    notices: [...INITIAL_NOTICES],
    auditLogs: [],
    appointments: [],
    successStories: [],
    prospectuses: [],
    siteSettings: defaultSiteSettings(),
  };
}

function loadStore(): StoreState {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createInitialStore();
      saveStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    return {
      adminPasswordHash: parsed.adminPasswordHash ?? null,
      enquiries: parsed.enquiries ?? [...INITIAL_ENQUIRIES],
      courses: parsed.courses ?? [...INITIAL_COURSES],
      faculty: parsed.faculty ?? [...INITIAL_FACULTY],
      results: parsed.results ?? [...INITIAL_RESULTS],
      notices: parsed.notices ?? [...INITIAL_NOTICES],
      auditLogs: parsed.auditLogs ?? [],
      appointments: parsed.appointments ?? [],
      successStories: parsed.successStories ?? [],
      prospectuses: parsed.prospectuses ?? [],
      siteSettings: { ...defaultSiteSettings(), ...(parsed.siteSettings ?? {}) },
    };
  } catch {
    return createInitialStore();
  }
}

function saveStore(state: StoreState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

let store: StoreState = loadStore();

// Helper mappers for Supabase Postgres rows <-> app types
function mapDbEnquiry(row: Record<string, unknown>): Enquiry {
  return {
    id: String(row.id),
    studentName: String(row.student_name ?? ''),
    parentName: String(row.parent_name ?? ''),
    phone: String(row.phone ?? ''),
    program: (row.program as Enquiry['program']) || 'JEE',
    currentClass: String(row.current_class ?? ''),
    preferredCallbackTime: String(row.preferred_callback_time ?? ''),
    consentToContact: Boolean(row.consent_to_contact),
    status: (row.status as Enquiry['status']) || 'new',
    sourcePage: String(row.source_page ?? '/'),
    adminNotes: String(row.admin_notes ?? ''),
    email: row.email ? String(row.email) : '',
    enquirySource: row.enquiry_source ? String(row.enquiry_source) : String(row.source_page ?? 'website'),
    isTestOrArchived: Boolean(row.is_test_or_archived),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapDbCourse(row: Record<string, unknown>): Course {
  return {
    id: String(row.id),
    slug: String(row.slug ?? 'jee'),
    name: String(row.name ?? ''),
    program: (row.program as Course['program']) || 'JEE',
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

function mapDbFaculty(row: Record<string, unknown>): FacultyMember {
  const displayName = String(row.display_name ?? '');
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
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
    initials: initials || 'FI',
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

function mapDbResult(row: Record<string, unknown>): PublicResult {
  const photoUrl = row.photo_path ? String(row.photo_path) : null;
  const { plainAchievement, meta } = decodeAchievementStoryMeta(row.achievement);
  const pickText = (colVal: unknown, metaVal?: string) => {
    const direct = colVal ? String(colVal).trim() : '';
    return direct || metaVal || '';
  };
  return {
    id: String(row.id),
    studentDisplayName: String(row.student_display_name ?? ''),
    program: (row.program as PublicResult['program']) || 'JEE',
    examYear: Number(row.exam_year ?? 2026),
    achievement: plainAchievement,
    rankOrScore: String(row.rank_or_score ?? ''),
    percentile: String(row.percentile ?? ''),
    streamNote: String(row.stream_note ?? 'Classroom Program'),
    course: pickText(row.course, meta.course),
    academicSession: pickText(row.academic_session, meta.academicSession),
    achievementTitle: pickText(row.achievement_title, meta.achievementTitle),
    achievementBadge: pickText(row.achievement_badge, meta.achievementBadge),
    successStory: pickText(row.success_story, meta.successStory),
    preparationJourney: pickText(row.preparation_journey, meta.preparationJourney),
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

function mapDbNotice(row: Record<string, unknown>): Notice {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    audience: (row.audience as Notice['audience']) || 'all',
    publishedAt: String(row.published_at ?? row.created_at ?? new Date().toISOString()),
    isPublished: Boolean(row.is_published),
  };
}

function mapDbAuditLog(row: Record<string, unknown>): AuditLogEntry {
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

function mapDbAppointment(row: Record<string, unknown>): CounsellingAppointment {
  return {
    id: String(row.id),
    enquiryId: row.enquiry_id ? String(row.enquiry_id) : null,
    studentName: String(row.student_name ?? ''),
    phone: String(row.phone ?? ''),
    program: (row.program === 'NEET' ? 'NEET' : row.program === 'OTHER' ? 'OTHER' : 'JEE'),
    appointmentDate: String(row.appointment_date ?? ''),
    appointmentTime: String(row.appointment_time ?? ''),
    counsellor: String(row.counsellor ?? ''),
    status: (row.status as CounsellingAppointment['status']) || 'scheduled',
    notes: String(row.notes ?? ''),
    reminderScheduledAt: row.reminder_scheduled_at ? String(row.reminder_scheduled_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapDbSuccessStory(row: Record<string, unknown>): SuccessStory {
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
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapDbProspectus(row: Record<string, unknown>): ProspectusRecord {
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
    uploadedAt: String(row.uploaded_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapDbSiteSettings(row: Record<string, unknown> | null | undefined, fallback: SiteSettings): SiteSettings {
  if (!row) return fallback;
  return {
    googleReviewsUrl: String(row.google_reviews_url || fallback.googleReviewsUrl || DEFAULT_GOOGLE_REVIEWS_URL),
    googleReviewsVisible: row.google_reviews_visible !== false,
    googleReviewsHiddenIds: Array.isArray(row.google_reviews_hidden_ids)
      ? row.google_reviews_hidden_ids.map(String)
      : fallback.googleReviewsHiddenIds,
    counsellors: Array.isArray(row.counsellors) ? row.counsellors.map(String) : fallback.counsellors,
    updatedAt: row.updated_at ? String(row.updated_at) : fallback.updatedAt,
  };
}

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === '42703' ||
    err.code === 'PGRST205' ||
    (err.message || '').toLowerCase().includes('schema cache')
  );
}

async function recordAudit(
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string,
): Promise<void> {
  const entry: AuditLogEntry = {
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorRole: 'admin',
    action,
    entityType,
    entityId,
    summary,
    createdAt: new Date().toISOString(),
  };

  if (supabase) {
    try {
      const { error } = await supabase.from('audit_logs').insert({
        actor_role: 'admin',
        action,
        entity_type: entityType,
        entity_id: entityId,
        summary,
      });
      if (!error) return;
    } catch {
      // Fall back to local audit log below
    }
  }

  store.auditLogs.unshift(entry);
  if (store.auditLogs.length > 200) {
    store.auditLogs = store.auditLogs.slice(0, 200);
  }
  saveStore(store);
}

function rateLimit(policy: RateLimitPolicy) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = getClientIp(req.headers, req.ip || req.socket.remoteAddress || 'unknown');
    const result = checkRateLimit(policy, ip);
    setRateLimitHeaders(res, result);
    if (!result.allowed) {
      res.status(429).json({
        error: policy.message || 'Too many requests. Please wait a minute and try again.',
      });
      return;
    }
    next();
  };
}

function getReqSession(req: Request) {
  const { token, source } = extractAuthToken(req.headers);
  const session = verifyAdminToken(token);
  if (!session) return { session: null, source: null };
  return { session, source };
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const { session, source } = getReqSession(req);
  if (!session || session.role !== 'admin') {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (source === 'cookie' && !isCsrfSafeForCookieMutation(req.method, req.headers)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  next();
}

function isAdminSetupRequired(): boolean {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode || isSupabaseAuthConfigured()) return false;
  return !store.adminPasswordHash;
}

const app = express();
// Allow larger JSON payloads strictly for authenticated base64 image, PDF, and student homework uploads
app.use('/api/admin/media/upload', express.json({ limit: '8mb' }));
app.use('/api/admin/prospectuses', express.json({ limit: '28mb' }));
app.use('/api/student/assignments', express.json({ limit: '10mb' }));
app.use(express.json({ limit: '250kb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use((err: Error & { type?: string }, _req: Request, res: Response, next: NextFunction) => {
  if (err && err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  if (err && err.type === 'entity.too.large') {
    res.status(413).json({ error: 'Image exceeds the 5 MB maximum upload size.' });
    return;
  }
  next(err);
});

// Serve locally optimized WebP media assets when running without Supabase Storage bucket
app.get('/api/media/:folder/:id/:file', (req, res) => {
  const safePath = resolveLocalMediaPath(req.params.folder, req.params.id, req.params.file);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }
  res.setHeader('Content-Type', 'image/webp');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(safePath);
});

// Public site payload (reads Supabase independently per table, graceful fallback if a table fails)
app.get('/api/public/site', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  if (supabase) {
    try {
      const [coursesRes, facultyRes, resultsRes, noticesRes] = await Promise.all([
        supabase.from('courses').select('*').eq('is_published', true).order('created_at', { ascending: false }),
        supabase.from('faculty').select('*').eq('is_published', true),
        supabase
          .from('public_results')
          .select('*')
          .eq('is_published', true)
          .eq('permission_confirmed', true),
        supabase
          .from('notices')
          .select('*')
          .eq('is_published', true)
          .eq('audience', 'all')
          .order('published_at', { ascending: false }),
      ]);

      const dbCourses = !coursesRes.error ? (coursesRes.data || []).map(mapDbCourse) : [];
      const dbFaculty = !facultyRes.error
        ? sortFacultyList((facultyRes.data || []).map(mapDbFaculty).filter((f) => !f.isSample && !f.isArchived))
        : [];
      const dbResults = !resultsRes.error
        ? sortResultsList((resultsRes.data || []).map(mapDbResult).filter((r) => !r.isSample && !r.isArchived))
        : [];
      const dbNotices = !noticesRes.error
        ? (noticesRes.data || []).filter((n: Record<string, unknown>) => !n.batch_id).map(mapDbNotice)
        : [];

      res.json({
        courses: (
          dbCourses.length > 0
            ? dbCourses.filter((c) => !c.isSample)
            : store.courses.filter((c) => c.isPublished && !c.isSample)
        ).filter((c) => c.program === 'JEE' || c.program === 'NEET'),
        faculty:
          dbFaculty.length > 0
            ? dbFaculty
            : sortFacultyList(store.faculty.filter((f) => f.isPublished && !f.isArchived && !f.isSample)),
        results: dbResults,
        notices:
          dbNotices.length > 0
            ? dbNotices
            : store.notices.filter((n) => n.isPublished && n.audience === 'all'),
      });
      return;
    } catch {
      // Fallback to local store below
    }
  }

  res.json({
    courses: store.courses.filter(
      (c) => c.isPublished && !c.isSample && (c.program === 'JEE' || c.program === 'NEET'),
    ),
    faculty: sortFacultyList(
      store.faculty.filter((f) => f.isPublished && !f.isArchived && !f.isSample),
    ),
    results: sortResultsList(
      store.results.filter((r) => r.isPublished && r.permissionConfirmed && !r.isArchived && !r.isSample),
    ),
    notices: store.notices.filter((n) => n.isPublished && n.audience === 'all'),
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, supabaseConfigured: Boolean(supabase) });
});

// Public Admission Enquiry submission (rate-limited + honeypot, persists to Supabase when configured)
app.post('/api/enquiries', rateLimit(RATE_LIMITS.enquirySubmit), async (req, res) => {
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check the highlighted fields.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  if (isHoneypotTriggered(parsed.data.website)) {
    res.status(201).json({
      ok: true,
      enquiry: { id: 'received', status: 'new' },
    });
    return;
  }

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('enquiries')
        .insert({
          student_name: parsed.data.studentName,
          parent_name: parsed.data.parentName || null,
          phone: parsed.data.phone,
          program: parsed.data.program,
          current_class: parsed.data.currentClass,
          preferred_callback_time: parsed.data.preferredCallbackTime || 'Anytime (10 AM – 7 PM)',
          consent_to_contact: true,
          status: 'new',
          source_page: parsed.data.sourcePage || '/',
        })
        .select('id, student_name, program, status, created_at')
        .single();

      if (!error && data) {
        res.status(201).json({
          ok: true,
          enquiry: {
            id: String(data.id),
            studentName: String(data.student_name),
            program: data.program,
            status: data.status,
            createdAt: String(data.created_at),
          },
        });
        return;
      }
    } catch {
      // Fall through to local store if tables are not yet migrated
    }
  }

  const now = new Date().toISOString();
  const enquiry: Enquiry = {
    id: `enq-${crypto.randomUUID().slice(0, 8)}`,
    studentName: parsed.data.studentName,
    parentName: parsed.data.parentName,
    phone: parsed.data.phone,
    program: parsed.data.program,
    currentClass: parsed.data.currentClass,
    preferredCallbackTime: parsed.data.preferredCallbackTime || 'Anytime (10 AM – 7 PM)',
    consentToContact: true,
    status: 'new',
    sourcePage: parsed.data.sourcePage || '/',
    adminNotes: '',
    createdAt: now,
    updatedAt: now,
  };

  store.enquiries.unshift(enquiry);
  saveStore(store);

  res.status(201).json({
    ok: true,
    enquiry: {
      id: enquiry.id,
      studentName: enquiry.studentName,
      program: enquiry.program,
      status: enquiry.status,
      createdAt: enquiry.createdAt,
    },
  });
});

// Public extras: consent-gated verified success stories, active PDF prospectus, live Google Reviews
app.get('/api/public/extras', async (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  if (req.query?.action === 'verify-result') {
    const rawToken = typeof req.query?.token === 'string' ? req.query.token : '';
    const verified = await verifyPublicReportToken({ supabase, token: rawToken });
    res.status(verified.statusCode).json(verified.payload);
    return;
  }
  let publicStories: SuccessStory[] = [];
  let activeProspectus: ProspectusRecord | null = null;
  let settings: SiteSettings = store.siteSettings;
  let usedSupabase = false;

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

      if (!storiesRes.error && !prospRes.error) {
        usedSupabase = true;
        publicStories = (storiesRes.data || [])
          .map((row) => sanitizeSuccessStoryForPublic(mapDbSuccessStory(row as Record<string, unknown>)))
          .filter((s): s is SuccessStory => s !== null);

        if (prospRes.data && prospRes.data.length > 0) {
          activeProspectus = mapDbProspectus(prospRes.data[0] as Record<string, unknown>);
        }

        if (!settingsRes.error && settingsRes.data) {
          settings = mapDbSiteSettings(settingsRes.data as Record<string, unknown>, store.siteSettings);
        }
      }
    } catch {
      // Fallback to local store below when migration 0005 is absent
    }
  }

  if (!usedSupabase) {
    publicStories = store.successStories
      .map((s) => sanitizeSuccessStoryForPublic(s))
      .filter((s): s is SuccessStory => s !== null)
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || b.academicYear - a.academicYear);

    activeProspectus =
      store.prospectuses
        .filter((p) => p.published && !p.isArchived)
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))[0] || null;
  }

  const googleReviews = await fetchGoogleReviews({
    overrideUrl: settings.googleReviewsUrl,
    visible: settings.googleReviewsVisible,
    hiddenIds: settings.googleReviewsHiddenIds,
  });

  res.json({
    successStories: publicStories,
    prospectus: activeProspectus,
    googleReviews,
  });
});

// Public QR Report Card verification endpoint (hash-lookup, zero private PII)
app.get('/api/verify/result/:token', rateLimit(RATE_LIMITS.portalRead), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const verified = await verifyPublicReportToken({
    supabase,
    token: String(req.params.token || ''),
  });
  res.status(verified.statusCode).json(verified.payload);
});

// Public counselling appointment booking (rate-limited)
app.post('/api/public/appointments', rateLimit(RATE_LIMITS.enquirySubmit), async (req, res) => {
  const parsed = appointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Please check the highlighted fields.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('counselling_appointments')
        .insert({
          student_name: parsed.data.studentName,
          phone: parsed.data.phone,
          program: parsed.data.program,
          appointment_date: parsed.data.appointmentDate,
          appointment_time: parsed.data.appointmentTime,
          counsellor: parsed.data.counsellor || '',
          status: 'scheduled',
          notes: parsed.data.notes || '',
        })
        .select('*')
        .single();
      if (!error && data) {
        res.status(201).json({ ok: true, appointment: mapDbAppointment(data as Record<string, unknown>) });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(500).json({ error: 'Unable to save appointment right now.' });
        return;
      }
    } catch {
      // Fallback to local store below when migration 0005 is absent
    }
  }

  const now = new Date().toISOString();
  const appointment: CounsellingAppointment = {
    id: crypto.randomUUID(),
    enquiryId: parsed.data.enquiryId || null,
    studentName: parsed.data.studentName,
    phone: parsed.data.phone,
    program: parsed.data.program,
    appointmentDate: parsed.data.appointmentDate,
    appointmentTime: parsed.data.appointmentTime,
    counsellor: parsed.data.counsellor || '',
    status: 'scheduled',
    notes: parsed.data.notes || '',
    reminderScheduledAt: null,
    createdAt: now,
    updatedAt: now,
  };
  store.appointments.unshift(appointment);
  saveStore(store);
  res.status(201).json({ ok: true, appointment });
});

// Safe PDF Prospectus download endpoint (published & non-archived only)
app.get('/api/prospectus/:id/download', async (req, res) => {
  const id = String(req.params.id || '');
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
    res.status(400).json({ error: 'Invalid prospectus identifier.' });
    return;
  }

  let record: ProspectusRecord | null = null;
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('prospectuses')
        .select('*')
        .eq('id', id)
        .eq('published', true)
        .eq('is_archived', false)
        .maybeSingle();
      if (!error && data) {
        record = mapDbProspectus(data as Record<string, unknown>);
      }
    } catch {
      // Fall back to local store below
    }
  }
  if (!record) {
    record = store.prospectuses.find((p) => p.id === id && p.published && !p.isArchived) || null;
  }
  if (!record) {
    res.status(404).json({ error: 'Prospectus not found or unavailable.' });
    return;
  }
  if (supabase && record.filePath) {
    try {
      const { data, error } = await supabase.storage
        .from(PROSPECTUS_BUCKET)
        .createSignedUrl(record.filePath, 120);
      if (!error && data?.signedUrl) {
        res.redirect(302, data.signedUrl);
        return;
      }
    } catch {
      // Fallback to local file
    }
  }
  const safePath = resolveLocalProspectusPath(record.id);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Prospectus PDF file is not available on disk.' });
    return;
  }
  const downloadName = `SAHAR-Institute-Prospectus-${record.academicYear || 'Latest'}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '-');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(safePath);
});

// Default rate limit across every /api/admin/* endpoint that does not set a stricter route-specific limit
app.use('/api/admin', (req, res, next) => {
  const pathOnly = req.path.replace(/\/+$/, '');
  const method = req.method.toUpperCase();
  const isDedicated =
    (method === 'GET' && pathOnly === '/auth/captcha') ||
    (method === 'POST' && (pathOnly === '/auth/login' || pathOnly === '/auth/setup' || pathOnly === '/media/upload' || pathOnly === '/media/import-url'));
  if (isDedicated) {
    next();
    return;
  }
  const policy = pathOnly.startsWith('/auth/')
    ? RATE_LIMITS.adminAuthMeta
    : method === 'GET' || method === 'HEAD'
      ? RATE_LIMITS.adminRead
      : RATE_LIMITS.adminWrite;
  rateLimit(policy)(req, res, next);
});

// Public CAPTCHA challenge for admin sign in
app.get('/api/admin/auth/captcha', rateLimit(RATE_LIMITS.adminCaptcha), (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(createCaptchaChallenge());
});

// Admin auth status
app.get('/api/admin/auth/status', (req, res) => {
  const { adminPasscode, adminEmail } = getSupabaseConfig();
  const passcodeEnabled = Boolean(adminPasscode || store.adminPasswordHash);
  const supabaseAuthEnabled = isSupabaseAuthConfigured();
  const { session } = getReqSession(req);
  res.json({
    setupRequired: isAdminSetupRequired(),
    envConfigured: passcodeEnabled,
    supabaseAuthEnabled,
    adminEmailHint: supabaseAuthEnabled ? adminEmail : undefined,
    authenticated: Boolean(session),
  });
});

// Active session verification (preserves login cleanly across browser refresh)
app.get('/api/admin/auth/me', (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }
  res.json({
    authenticated: true,
    role: 'admin',
    email: session.email,
    provider: session.provider,
  });
});

// Logout revokes token ID and clears HttpOnly cookie
app.post('/api/admin/auth/logout', (req, res) => {
  const { session, source } = getReqSession(req);
  if (session && source === 'cookie' && !isCsrfSafeForCookieMutation(req.method, req.headers)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  if (session) {
    revokeSession(session.jti, session.exp);
    void recordAudit('admin.logout', 'auth', session.sub, 'Admin signed out');
  }
  res.setHeader('Set-Cookie', buildClearAdminCookie(isHttpsRequest(req.headers)));
  res.json({ ok: true });
});

// One-time admin first-run claim
app.post('/api/admin/auth/setup', rateLimit(RATE_LIMITS.adminSetup), (req, res) => {
  if (!isAdminSetupRequired()) {
    res.status(409).json({ error: 'Admin password is already configured.' });
    return;
  }
  const captchaCheck = verifyCaptchaChallenge(req.body?.captchaToken, req.body?.captchaAnswer);
  if (!captchaCheck.ok) {
    res.status(400).json({ error: captchaCheck.error, code: 'CAPTCHA_FAILED' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (password.length < 8) {
    res.status(400).json({ error: 'Choose an admin password of at least 8 characters.' });
    return;
  }
  store.adminPasswordHash = hashPassword(password);
  saveStore(store);
  void recordAudit('admin.setup', 'auth', 'admin', 'First-run admin password claimed');

  const { adminEmail } = getSupabaseConfig();
  const { token } = signAdminToken({ sub: 'admin', email: adminEmail, provider: 'passcode' });
  res.setHeader('Set-Cookie', buildAdminCookie(token, isHttpsRequest(req.headers)));
  res.status(201).json({ token, role: 'admin', email: adminEmail, provider: 'passcode' });
});

app.post('/api/admin/auth/login', rateLimit(RATE_LIMITS.adminLogin), async (req, res) => {
  if (req.body?.loginAs === 'faculty') {
    const facResult = await executePortalLogin({
      body: (req.body || {}) as Record<string, unknown>,
      expectedRole: 'faculty',
      secureCookie: isHttpsRequest(req.headers),
      viaAdminPortal: true,
    });
    if (!facResult.ok) {
      res.status(facResult.status).json(facResult.body);
      return;
    }
    res.setHeader('Set-Cookie', facResult.cookieHeader);
    res.json(facResult.payload);
    return;
  }

  const captchaCheck = verifyCaptchaChallenge(req.body?.captchaToken, req.body?.captchaAnswer);
  if (!captchaCheck.ok) {
    res.status(400).json({ error: captchaCheck.error, code: 'CAPTCHA_FAILED' });
    return;
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Enter the admin password.' });
    return;
  }

  const { adminPasscode, adminEmail } = getSupabaseConfig();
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
  } else if (isSupabaseAuthConfigured()) {
    const check = await verifySupabaseAdminCredentials(adminEmail, password);
    if (!check.ok) {
      res.status(check.status).json({
        error: check.status === 401 ? 'Incorrect admin password.' : check.error,
      });
      return;
    }
    sessionInfo = { sub: check.userId, email: check.email, provider: 'supabase' };
  } else if (adminPasscode) {
    res.status(401).json({ error: 'Incorrect admin password.' });
    return;
  } else if (store.adminPasswordHash) {
    if (!verifyPassword(password, store.adminPasswordHash)) {
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }
    sessionInfo = { sub: 'admin', email: adminEmail, provider: 'passcode' };
  } else {
    res.status(409).json({ error: 'Complete first-run admin setup first.' });
    return;
  }

  void recordAudit('admin.login', 'auth', sessionInfo.sub, `Admin signed in via ${sessionInfo.provider}`);
  const { token } = signAdminToken(sessionInfo);
  res.setHeader('Set-Cookie', buildAdminCookie(token, isHttpsRequest(req.headers)));
  res.json({
    token,
    role: 'admin',
    email: sessionInfo.email,
    provider: sessionInfo.provider,
  });
});

// Protected Admin Overview
app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (supabase) {
    try {
      const [enqRes, coursesRes, facultyRes, resultsRes, noticesRes, auditRes] = await Promise.all([
        supabase.from('enquiries').select('*').order('created_at', { ascending: false }),
        supabase.from('courses').select('*').order('created_at', { ascending: false }),
        supabase.from('faculty').select('*'),
        supabase.from('public_results').select('*'),
        supabase.from('notices').select('*').order('created_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
      ]);
      if (!enqRes.error && !coursesRes.error && !facultyRes.error && !resultsRes.error && !noticesRes.error) {
        const dbCourses = (coursesRes.data || []).map(mapDbCourse);
        const dbFaculty = sortFacultyList((facultyRes.data || []).map(mapDbFaculty));
        res.json({
          storageMode: 'supabase',
          enquiries: (enqRes.data || []).map(mapDbEnquiry),
          courses: dbCourses.length > 0 ? dbCourses : store.courses,
          faculty: dbFaculty.length > 0 ? dbFaculty : sortFacultyList(store.faculty),
          results: sortResultsList((resultsRes.data || []).map(mapDbResult)),
          notices: (noticesRes.data || []).length > 0 ? (noticesRes.data || []).map(mapDbNotice) : store.notices,
          auditLogs: !auditRes.error ? (auditRes.data || []).map(mapDbAuditLog) : store.auditLogs,
        });
        return;
      }
    } catch {
      // Fallback below
    }
  }

  res.json({
    storageMode: 'local',
    enquiries: store.enquiries,
    courses: store.courses,
    faculty: sortFacultyList(store.faculty),
    results: sortResultsList(store.results),
    notices: store.notices,
    auditLogs: store.auditLogs,
  });
});

// Protected Media Upload (PNG/JPEG/WebP <= 5MB -> optimized WebP card/detail/thumb/blur)
app.post('/api/admin/media/upload', requireAdmin, rateLimit(RATE_LIMITS.adminMediaUpload), async (req, res) => {
  const folder = req.body?.folder === 'results' ? 'results' : req.body?.folder === 'faculty' ? 'faculty' : null;
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  if (!folder || !dataUrl) {
    res.status(400).json({ error: 'Select a valid PNG, JPEG, or WebP image file.' });
    return;
  }
  try {
    const { buffer, declaredMime } = decodeBase64Image(dataUrl);
    const asset = await processAndStoreImage({ buffer, declaredMime, folder: folder as MediaFolder });
    void recordAudit(
      'media.uploaded',
      folder,
      asset.assetId,
      `Uploaded optimized WebP (${Math.round(asset.cardBytes / 1024)} KB card, ${Math.round(asset.thumbBytes / 1024)} KB thumb)`,
    );
    res.status(201).json({ asset });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message || 'Image upload failed.' });
  }
});

// Protected External HTTPS Image Import (SSRF-safe + DNS IP check + re-encoded to WebP)
app.post('/api/admin/media/import-url', requireAdmin, rateLimit(RATE_LIMITS.adminMediaImport), async (req, res) => {
  const parsed = externalImageUrlSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Enter a valid public HTTPS image URL.',
    });
    return;
  }
  try {
    const { buffer, mimeType } = await fetchSafeExternalImage(parsed.data.url);
    const asset = await processAndStoreImage({
      buffer,
      declaredMime: mimeType,
      folder: parsed.data.folder,
    });
    void recordAudit(
      'media.imported',
      parsed.data.folder,
      asset.assetId,
      `Imported external image to optimized WebP (${Math.round(asset.cardBytes / 1024)} KB card)`,
    );
    res.status(201).json({ asset });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message || 'Unable to import external image URL.' });
  }
});

// Protected Media Cleanup (unused temporary preview removal)
app.delete('/api/admin/media', requireAdmin, async (req, res) => {
  const urls = Array.isArray(req.body?.urls)
    ? req.body.urls.filter((u: unknown): u is string => typeof u === 'string')
    : [];
  if (urls.length > 0) {
    await deleteStoredImageAssets(urls);
  }
  res.json({ ok: true });
});

app.get('/api/admin/audit-logs', requireAdmin, async (_req, res) => {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (!error && data) {
        res.json({ auditLogs: data.map(mapDbAuditLog) });
        return;
      }
    } catch {
      // Fall back to local
    }
  }
  res.json({ auditLogs: store.auditLogs });
});

// Admin Enquiry mutations
app.patch('/api/admin/enquiries/:id', requireAdmin, async (req, res) => {
  const parsed = enquiryUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid enquiry update payload.' });
    return;
  }

  if (supabase) {
    if (!isUuid(req.params.id)) {
      res.status(404).json({ error: 'Enquiry not found.' });
      return;
    }
    try {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (parsed.data.status) patch.status = parsed.data.status;
      if (typeof parsed.data.adminNotes === 'string') patch.admin_notes = parsed.data.adminNotes;
      if (typeof parsed.data.email === 'string') patch.email = parsed.data.email;
      if (typeof parsed.data.enquirySource === 'string') patch.enquiry_source = parsed.data.enquirySource;
      if (typeof parsed.data.isTestOrArchived === 'boolean') patch.is_test_or_archived = parsed.data.isTestOrArchived;
      let { data, error } = await supabase
        .from('enquiries')
        .update(patch)
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (error?.code === '42703') {
        const basePatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (parsed.data.status) basePatch.status = parsed.data.status;
        if (typeof parsed.data.adminNotes === 'string') basePatch.admin_notes = parsed.data.adminNotes;
        const retry = await supabase
          .from('enquiries')
          .update(basePatch)
          .eq('id', req.params.id)
          .select('*')
          .single();
        data = retry.data;
        error = retry.error;
      }
      if (!error && data) {
        void recordAudit('enquiry.updated', 'enquiry', String(req.params.id), `Updated enquiry status/notes`);
        res.json({ enquiry: mapDbEnquiry(data) });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(404).json({ error: 'Enquiry not found.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'Unable to update enquiry.' });
      return;
    }
  }

  const target = store.enquiries.find((e) => e.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }
  if (parsed.data.status) target.status = parsed.data.status;
  if (typeof parsed.data.adminNotes === 'string') target.adminNotes = parsed.data.adminNotes;
  if (typeof parsed.data.email === 'string') target.email = parsed.data.email;
  if (typeof parsed.data.enquirySource === 'string') target.enquirySource = parsed.data.enquirySource;
  if (typeof parsed.data.isTestOrArchived === 'boolean') target.isTestOrArchived = parsed.data.isTestOrArchived;
  target.updatedAt = new Date().toISOString();
  saveStore(store);
  void recordAudit('enquiry.updated', 'enquiry', target.id, `Updated ${target.studentName} (${target.status})`);
  res.json({ enquiry: target });
});

app.delete('/api/admin/enquiries/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    if (!isUuid(req.params.id)) {
      res.status(404).json({ error: 'Enquiry not found.' });
      return;
    }
    try {
      const { error } = await supabase.from('enquiries').delete().eq('id', req.params.id);
      if (!error) {
        void recordAudit('enquiry.deleted', 'enquiry', String(req.params.id), 'Deleted enquiry record');
        res.json({ ok: true });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(500).json({ error: 'Failed to delete enquiry.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'Failed to delete enquiry.' });
      return;
    }
  }

  const before = store.enquiries.length;
  store.enquiries = store.enquiries.filter((e) => e.id !== req.params.id);
  if (store.enquiries.length === before) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }
  saveStore(store);
  void recordAudit('enquiry.deleted', 'enquiry', String(req.params.id), 'Deleted enquiry record');
  res.json({ ok: true });
});

// Admin Courses CRUD
app.post('/api/admin/courses', requireAdmin, async (req, res) => {
  const parsed = courseCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check course details and try again.' });
    return;
  }
  const slug = parsed.data.program === 'NEET' ? 'neet' : 'jee';

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('courses')
        .insert({
          slug: `${slug}-${crypto.randomUUID().slice(0, 6)}`,
          name: parsed.data.name,
          program: parsed.data.program,
          target_class: parsed.data.targetClass,
          duration: parsed.data.duration,
          subjects: parsed.data.subjects,
          description: parsed.data.description,
          is_published: parsed.data.isPublished,
        })
        .select('*')
        .single();
      if (!error && data) {
        res.status(201).json({ course: mapDbCourse(data) });
        return;
      }
    } catch {
      // Fallback
    }
  }

  const course: Course = {
    id: `crs-${crypto.randomUUID().slice(0, 8)}`,
    slug,
    name: parsed.data.name,
    program: parsed.data.program,
    targetClass: parsed.data.targetClass,
    duration: parsed.data.duration,
    subjects: parsed.data.subjects,
    weeklyHours: parsed.data.weeklyHours,
    mode: 'Offline Classroom · Batla House',
    description: parsed.data.description,
    highlights: [
      'Direct offline classroom lectures',
      'Daily practice sheets and review sessions',
      'Periodic mock assessments',
    ],
    batches: [],
    isPublished: parsed.data.isPublished,
    isSample: false,
  };
  store.courses.unshift(course);
  saveStore(store);
  res.status(201).json({ course });
});

app.patch('/api/admin/courses/:id', requireAdmin, async (req, res) => {
  if (supabase && typeof req.body?.isPublished === 'boolean') {
    try {
      const { data, error } = await supabase
        .from('courses')
        .update({ is_published: req.body.isPublished, updated_at: new Date().toISOString() })
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (!error && data) {
        res.json({ course: mapDbCourse(data) });
        return;
      }
    } catch {
      // Fallback
    }
  }

  const target = store.courses.find((c) => c.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  if (typeof req.body?.isPublished === 'boolean') target.isPublished = req.body.isPublished;
  saveStore(store);
  res.json({ course: target });
});

// Admin Faculty CMS CRUD (create, edit, publish/unpublish, archive, reorder, delete + media cleanup)
app.post('/api/admin/faculty', requireAdmin, async (req, res) => {
  const parsed = facultyCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check faculty details and try again.' });
    return;
  }

  if (supabase) {
    try {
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
        .select('*')
        .single();
      if (!error && data) {
        void recordAudit('faculty.created', 'faculty', String(data.id), `Added faculty: ${parsed.data.displayName}`);
        res.status(201).json({ faculty: mapDbFaculty(data) });
        return;
      }
    } catch {
      // Fallback to local store when migration 0004/0005 is not yet applied
    }
  }

  const now = new Date().toISOString();
  const parts = parsed.data.displayName.split(/\s+/).filter(Boolean);
  const initials = parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const maxOrder = store.faculty.reduce((m, f) => Math.max(m, f.displayOrder ?? 0), 0);
  const member: FacultyMember = {
    id: `fac-${crypto.randomUUID().slice(0, 8)}`,
    displayName: parsed.data.displayName,
    subject: parsed.data.subject,
    designation: parsed.data.designation || '',
    qualification: parsed.data.qualification || '',
    experienceText: parsed.data.experienceText || '',
    photoUrl: parsed.data.photoUrl || null,
    photoDetailUrl: parsed.data.photoDetailUrl || parsed.data.photoUrl || null,
    photoThumbUrl: parsed.data.photoThumbUrl || parsed.data.photoUrl || null,
    photoBlurUrl: parsed.data.photoBlurUrl || null,
    initials: initials || 'FI',
    bio: parsed.data.bio,
    achievements: parsed.data.achievements || '',
    focusAreas: [parsed.data.subject],
    displayOrder: parsed.data.displayOrder ?? maxOrder + 1,
    isArchived: Boolean(parsed.data.isArchived),
    isPublished: parsed.data.isArchived ? false : parsed.data.isPublished,
    isSample: false,
    videoUrl: parsed.data.videoUrl || null,
    videoThumbnailUrl: parsed.data.videoThumbnailUrl || null,
    videoDescription: parsed.data.videoDescription || '',
    videoPublished: Boolean(parsed.data.videoPublished),
    createdAt: now,
    updatedAt: now,
  };
  store.faculty.push(member);
  saveStore(store);
  void recordAudit('faculty.created', 'faculty', member.id, `Added faculty: ${member.displayName}`);
  res.status(201).json({ faculty: member });
});

app.patch('/api/admin/faculty/:id', requireAdmin, async (req, res) => {
  const parsed = facultyUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid faculty update payload.' });
    return;
  }

  if (supabase) {
    try {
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

      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id);
      const { data: existing } = isUuid
        ? await supabase.from('faculty').select('*').eq('id', req.params.id).maybeSingle()
        : { data: null };

      if (!existing && req.params.id.startsWith('fac-')) {
        const seedTarget = store.faculty.find((f) => f.id === req.params.id);
        if (seedTarget) {
          const { count } = await supabase.from('faculty').select('id', { count: 'exact', head: true });
          if ((count ?? 0) === 0) {
            const seedRows = store.faculty.map((f) => {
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
              if (f.id === req.params.id) {
                Object.assign(base, patch);
              }
              return base;
            });
            const { data: insertedRows, error: insertErr } = await supabase
              .from('faculty')
              .insert(seedRows)
              .select('*');
            if (!insertErr && insertedRows && insertedRows.length > 0) {
              const targetName = String(patch.display_name || seedTarget.displayName);
              const matched = insertedRows.find((r) => String(r.display_name) === targetName) || insertedRows[0];
              void recordAudit('faculty.updated', 'faculty', String(matched.id), `Updated faculty: ${targetName}`);
              res.json({ faculty: mapDbFaculty(matched) });
              return;
            }
          }
        }
      }

      if (existing) {
        const { data, error } = await supabase
          .from('faculty')
          .update(patch)
          .eq('id', req.params.id)
          .select('*')
          .single();
        if (!error && data) {
          if (parsed.data.photoUrl !== undefined && existing.photo_path && existing.photo_path !== parsed.data.photoUrl) {
            await deleteStoredImageAssets([
              String(existing.photo_path),
              existing.photo_detail_url ? String(existing.photo_detail_url) : null,
              existing.photo_thumb_url ? String(existing.photo_thumb_url) : null,
            ]);
          }
          void recordAudit('faculty.updated', 'faculty', String(req.params.id), `Updated faculty: ${String(data.display_name)}`);
          res.json({ faculty: mapDbFaculty(data) });
          return;
        }
      }
    } catch {
      // Fallback
    }
  }

  const target = store.faculty.find((f) => f.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }

  const oldAssets: Array<string | null | undefined> = [];
  if (parsed.data.photoUrl !== undefined && target.photoUrl && target.photoUrl !== parsed.data.photoUrl) {
    oldAssets.push(target.photoUrl, target.photoDetailUrl, target.photoThumbUrl);
  }

  if (parsed.data.displayName !== undefined) {
    target.displayName = parsed.data.displayName;
    target.initials =
      parsed.data.displayName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('') || 'FI';
  }
  if (parsed.data.subject !== undefined) {
    target.subject = parsed.data.subject;
    target.focusAreas = [parsed.data.subject];
  }
  if (parsed.data.designation !== undefined) target.designation = parsed.data.designation;
  if (parsed.data.qualification !== undefined) target.qualification = parsed.data.qualification;
  if (parsed.data.experienceText !== undefined) target.experienceText = parsed.data.experienceText;
  if (parsed.data.bio !== undefined) target.bio = parsed.data.bio;
  if (parsed.data.achievements !== undefined) target.achievements = parsed.data.achievements;
  if (parsed.data.displayOrder !== undefined) target.displayOrder = parsed.data.displayOrder;
  if (parsed.data.isArchived !== undefined) {
    target.isArchived = parsed.data.isArchived;
    if (parsed.data.isArchived) target.isPublished = false;
  }
  if (parsed.data.isPublished !== undefined) target.isPublished = parsed.data.isPublished;
  if (parsed.data.photoUrl !== undefined) {
    target.photoUrl = parsed.data.photoUrl || null;
    target.photoDetailUrl = parsed.data.photoDetailUrl ?? target.photoUrl;
    target.photoThumbUrl = parsed.data.photoThumbUrl ?? target.photoUrl;
    target.photoBlurUrl = parsed.data.photoBlurUrl ?? null;
  }
  if (parsed.data.videoUrl !== undefined) target.videoUrl = parsed.data.videoUrl || null;
  if (parsed.data.videoThumbnailUrl !== undefined) target.videoThumbnailUrl = parsed.data.videoThumbnailUrl || null;
  if (parsed.data.videoDescription !== undefined) target.videoDescription = parsed.data.videoDescription;
  if (parsed.data.videoPublished !== undefined) target.videoPublished = parsed.data.videoPublished;
  target.updatedAt = new Date().toISOString();

  saveStore(store);
  if (oldAssets.length > 0) await deleteStoredImageAssets(oldAssets);
  void recordAudit('faculty.updated', 'faculty', target.id, `Updated faculty: ${target.displayName}`);
  res.json({ faculty: target });
});

app.delete('/api/admin/faculty/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    if (!isUuid(req.params.id)) {
      res.status(404).json({ error: 'Faculty profile not found.' });
      return;
    }
    try {
      const { data: existing } = await supabase.from('faculty').select('*').eq('id', req.params.id).maybeSingle();
      if (existing) {
        const { error } = await supabase.from('faculty').delete().eq('id', req.params.id);
        if (!error) {
          await deleteStoredImageAssets([
            existing.photo_path ? String(existing.photo_path) : null,
            existing.photo_detail_url ? String(existing.photo_detail_url) : null,
            existing.photo_thumb_url ? String(existing.photo_thumb_url) : null,
          ]);
          void recordAudit('faculty.deleted', 'faculty', String(req.params.id), `Deleted faculty: ${String(existing.display_name)}`);
          res.json({ ok: true });
          return;
        }
        if (!isMissingSchemaError(error)) {
          res.status(500).json({ error: 'Failed to delete faculty profile.' });
          return;
        }
      } else {
        res.status(404).json({ error: 'Faculty profile not found.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'Failed to delete faculty profile.' });
      return;
    }
  }

  const target = store.faculty.find((f) => f.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Faculty profile not found.' });
    return;
  }
  store.faculty = store.faculty.filter((f) => f.id !== req.params.id);
  saveStore(store);
  await deleteStoredImageAssets([target.photoUrl, target.photoDetailUrl, target.photoThumbUrl]);
  void recordAudit('faculty.deleted', 'faculty', target.id, `Deleted faculty: ${target.displayName}`);
  res.json({ ok: true });
});

// Admin Results & Student Achievers CMS CRUD (strict permission_confirmed enforcement + media cleanup)
app.post('/api/admin/results', requireAdmin, async (req, res) => {
  const parsed = resultCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Check result details.',
    });
    return;
  }

  if (supabase) {
    try {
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
        .select('*')
        .single();
      if (error?.code === '42703') {
        const fallbackInsert = {
          ...baseInsert,
          achievement: encodeAchievementWithStoryMeta(parsed.data.achievement || '', {
            course: parsed.data.course,
            academicSession: parsed.data.academicSession,
            achievementTitle: parsed.data.achievementTitle,
            achievementBadge: parsed.data.achievementBadge,
            successStory: parsed.data.successStory,
            preparationJourney: parsed.data.preparationJourney,
          }),
        };
        const retry = await supabase.from('public_results').insert(fallbackInsert).select('*').single();
        data = retry.data;
        error = retry.error;
      }
      if (!error && data) {
        void recordAudit('result.created', 'public_result', String(data.id), `Added result: ${parsed.data.studentDisplayName}`);
        res.status(201).json({ result: mapDbResult(data) });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(500).json({ error: error?.message || 'Failed to save student result record.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'Unable to save student result record.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const maxOrder = store.results.reduce((m, r) => Math.max(m, r.displayOrder ?? 0), 0);
  const result: PublicResult = {
    id: `res-${crypto.randomUUID().slice(0, 8)}`,
    studentDisplayName: parsed.data.studentDisplayName,
    program: parsed.data.program,
    examYear: parsed.data.examYear,
    achievement: parsed.data.achievement || '',
    rankOrScore: parsed.data.rankOrScore,
    percentile: parsed.data.percentile || '',
    streamNote: parsed.data.streamNote || 'Classroom Program',
    course: parsed.data.course || '',
    academicSession: parsed.data.academicSession || '',
    achievementTitle: parsed.data.achievementTitle || '',
    achievementBadge: parsed.data.achievementBadge || '',
    successStory: parsed.data.successStory || '',
    preparationJourney: parsed.data.preparationJourney || '',
    photoUrl: parsed.data.photoUrl || null,
    photoDetailUrl: parsed.data.photoDetailUrl || parsed.data.photoUrl || null,
    photoThumbUrl: parsed.data.photoThumbUrl || parsed.data.photoUrl || null,
    photoBlurUrl: parsed.data.photoBlurUrl || null,
    displayOrder: parsed.data.displayOrder ?? maxOrder + 1,
    isArchived: Boolean(parsed.data.isArchived),
    permissionConfirmed: parsed.data.permissionConfirmed,
    isPublished: parsed.data.isArchived ? false : parsed.data.isPublished,
    isSample: false,
    createdAt: now,
    updatedAt: now,
  };
  store.results.unshift(result);
  saveStore(store);
  void recordAudit('result.created', 'public_result', result.id, `Added result: ${result.studentDisplayName}`);
  res.status(201).json({ result });
});

app.patch('/api/admin/results/:id', requireAdmin, async (req, res) => {
  const parsed = resultUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid result update payload.' });
    return;
  }

  if (supabase) {
    if (!isUuid(req.params.id)) {
      res.status(404).json({ error: 'Result entry not found.' });
      return;
    }
    try {
      const { data: current } = await supabase.from('public_results').select('*').eq('id', req.params.id).maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Result entry not found.' });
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
      const { plainAchievement: currentPlainAchievement, meta: currentFallbackMeta } =
        decodeAchievementStoryMeta(current.achievement);
      const nextPlainAchievement =
        parsed.data.achievement !== undefined
          ? decodeAchievementStoryMeta(parsed.data.achievement).plainAchievement
          : currentPlainAchievement;
      const nextMergedMeta = mergeResultStoryMeta(
        {
          course: current.course ? String(current.course) : currentFallbackMeta.course,
          academicSession: current.academic_session
            ? String(current.academic_session)
            : currentFallbackMeta.academicSession,
          achievementTitle: current.achievement_title
            ? String(current.achievement_title)
            : currentFallbackMeta.achievementTitle,
          achievementBadge: current.achievement_badge
            ? String(current.achievement_badge)
            : currentFallbackMeta.achievementBadge,
          successStory: current.success_story
            ? String(current.success_story)
            : currentFallbackMeta.successStory,
          preparationJourney: current.preparation_journey
            ? String(current.preparation_journey)
            : currentFallbackMeta.preparationJourney,
        },
        {
          course: parsed.data.course,
          academicSession: parsed.data.academicSession,
          achievementTitle: parsed.data.achievementTitle,
          achievementBadge: parsed.data.achievementBadge,
          successStory: parsed.data.successStory,
          preparationJourney: parsed.data.preparationJourney,
        },
      );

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
      if (parsed.data.achievement !== undefined) basePatch.achievement = nextPlainAchievement;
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
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (error?.code === '42703') {
        const fallbackPatch: Record<string, unknown> = {
          ...basePatch,
          achievement: encodeAchievementWithStoryMeta(nextPlainAchievement, nextMergedMeta),
        };
        const retry = await supabase
          .from('public_results')
          .update(fallbackPatch)
          .eq('id', req.params.id)
          .select('*')
          .single();
        data = retry.data;
        error = retry.error;
      }
      if (!error && data) {
        if (parsed.data.photoUrl !== undefined && current.photo_path && current.photo_path !== parsed.data.photoUrl) {
          await deleteStoredImageAssets([
            String(current.photo_path),
            current.photo_detail_url ? String(current.photo_detail_url) : null,
            current.photo_thumb_url ? String(current.photo_thumb_url) : null,
          ]);
        }
        void recordAudit('result.updated', 'public_result', String(req.params.id), `Updated result: ${String(data.student_display_name)}`);
        res.json({ result: mapDbResult(data) });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(500).json({ error: error?.message || 'Failed to update result entry.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'Unable to update result entry.' });
      return;
    }
  }

  const target = store.results.find((r) => r.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Result entry not found.' });
    return;
  }
  const nextPermission =
    parsed.data.permissionConfirmed !== undefined
      ? parsed.data.permissionConfirmed
      : target.permissionConfirmed;
  const nextArchived =
    parsed.data.isArchived !== undefined
      ? parsed.data.isArchived
      : Boolean(target.isArchived);
  const nextPublished = nextArchived
    ? false
    : parsed.data.isPublished !== undefined
      ? parsed.data.isPublished
      : target.isPublished;

  const oldAssets: Array<string | null | undefined> = [];
  if (parsed.data.photoUrl !== undefined && target.photoUrl && target.photoUrl !== parsed.data.photoUrl) {
    oldAssets.push(target.photoUrl, target.photoDetailUrl, target.photoThumbUrl);
  }

  if (parsed.data.studentDisplayName !== undefined) target.studentDisplayName = parsed.data.studentDisplayName;
  if (parsed.data.program !== undefined) target.program = parsed.data.program;
  if (parsed.data.examYear !== undefined) target.examYear = parsed.data.examYear;
  if (parsed.data.rankOrScore !== undefined) target.rankOrScore = parsed.data.rankOrScore;
  if (parsed.data.percentile !== undefined) target.percentile = parsed.data.percentile;
  if (parsed.data.achievement !== undefined) target.achievement = parsed.data.achievement;
  if (parsed.data.streamNote !== undefined) target.streamNote = parsed.data.streamNote;
  if (parsed.data.course !== undefined) target.course = parsed.data.course;
  if (parsed.data.academicSession !== undefined) target.academicSession = parsed.data.academicSession;
  if (parsed.data.achievementTitle !== undefined) target.achievementTitle = parsed.data.achievementTitle;
  if (parsed.data.achievementBadge !== undefined) target.achievementBadge = parsed.data.achievementBadge;
  if (parsed.data.successStory !== undefined) target.successStory = parsed.data.successStory;
  if (parsed.data.preparationJourney !== undefined) target.preparationJourney = parsed.data.preparationJourney;
  if (parsed.data.displayOrder !== undefined) target.displayOrder = parsed.data.displayOrder;
  target.permissionConfirmed = nextPermission;
  target.isArchived = nextArchived;
  target.isPublished = nextPublished;
  if (parsed.data.photoUrl !== undefined) {
    target.photoUrl = parsed.data.photoUrl || null;
    target.photoDetailUrl = parsed.data.photoDetailUrl ?? target.photoUrl;
    target.photoThumbUrl = parsed.data.photoThumbUrl ?? target.photoUrl;
    target.photoBlurUrl = parsed.data.photoBlurUrl ?? null;
  }
  target.updatedAt = new Date().toISOString();

  saveStore(store);
  if (oldAssets.length > 0) await deleteStoredImageAssets(oldAssets);
  void recordAudit('result.updated', 'public_result', target.id, `Updated result: ${target.studentDisplayName}`);
  res.json({ result: target });
});

app.delete('/api/admin/results/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    if (!isUuid(req.params.id)) {
      res.status(404).json({ error: 'Result entry not found.' });
      return;
    }
    try {
      const { data: current } = await supabase.from('public_results').select('*').eq('id', req.params.id).maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Result entry not found.' });
        return;
      }
      const { error } = await supabase.from('public_results').delete().eq('id', req.params.id);
      if (!error) {
        await deleteStoredImageAssets([
          current.photo_path ? String(current.photo_path) : null,
          current.photo_detail_url ? String(current.photo_detail_url) : null,
          current.photo_thumb_url ? String(current.photo_thumb_url) : null,
        ]);
        void recordAudit('result.deleted', 'public_result', String(req.params.id), `Deleted result: ${String(current.student_display_name)}`);
        res.json({ ok: true });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(500).json({ error: 'Failed to delete result entry.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'Unable to delete result entry.' });
      return;
    }
  }

  const target = store.results.find((r) => r.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Result entry not found.' });
    return;
  }
  store.results = store.results.filter((r) => r.id !== req.params.id);
  saveStore(store);
  await deleteStoredImageAssets([target.photoUrl, target.photoDetailUrl, target.photoThumbUrl]);
  void recordAudit('result.deleted', 'public_result', target.id, `Deleted result: ${target.studentDisplayName}`);
  res.json({ ok: true });
});

// Admin Notices CRUD
app.post('/api/admin/notices', requireAdmin, async (req, res) => {
  const parsed = noticeCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check notice title and body.' });
    return;
  }

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('notices')
        .insert({
          title: parsed.data.title,
          body: parsed.data.body,
          audience: parsed.data.audience,
          published_at: new Date().toISOString(),
          is_published: parsed.data.isPublished,
        })
        .select('*')
        .single();
      if (!error && data) {
        res.status(201).json({ notice: mapDbNotice(data) });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(500).json({ error: 'Failed to publish notice.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'Failed to publish notice.' });
      return;
    }
  }

  const notice: Notice = {
    id: `not-${crypto.randomUUID().slice(0, 8)}`,
    title: parsed.data.title,
    body: parsed.data.body,
    audience: parsed.data.audience,
    publishedAt: new Date().toISOString(),
    isPublished: parsed.data.isPublished,
  };
  store.notices.unshift(notice);
  saveStore(store);
  res.status(201).json({ notice });
});

app.patch('/api/admin/notices/:id', requireAdmin, async (req, res) => {
  if (supabase && typeof req.body?.isPublished === 'boolean') {
    if (!isUuid(req.params.id)) {
      res.status(404).json({ error: 'Notice not found.' });
      return;
    }
    try {
      const { data, error } = await supabase
        .from('notices')
        .update({ is_published: req.body.isPublished })
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (!error && data) {
        res.json({ notice: mapDbNotice(data) });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(404).json({ error: 'Notice not found.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'Failed to update notice.' });
      return;
    }
  }

  const target = store.notices.find((n) => n.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Notice not found.' });
    return;
  }
  if (typeof req.body?.isPublished === 'boolean') target.isPublished = req.body.isPublished;
  saveStore(store);
  res.json({ notice: target });
});

// --------- Advanced Admin Modules (Appointments, Success Stories, Prospectus, Google Reviews, Settings, Analytics) ---------

app.get('/api/admin/crm', requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (supabase) {
    try {
      const [aptRes, storyRes, prospRes, setRes] = await Promise.all([
        supabase.from('counselling_appointments').select('*').order('appointment_date', { ascending: false }),
        supabase.from('success_stories').select('*').order('display_order', { ascending: true }),
        supabase.from('prospectuses').select('*').order('uploaded_at', { ascending: false }),
        supabase.from('site_settings').select('*').eq('id', 'default').maybeSingle(),
      ]);
      const hasMissing = Boolean(aptRes.error) || Boolean(storyRes.error) || Boolean(prospRes.error);
      if (!hasMissing) {
        const siteSettings = mapDbSiteSettings(setRes.data as Record<string, unknown> | undefined, store.siteSettings);
        const gCfg = getGoogleReviewsConfig(siteSettings.googleReviewsUrl);
        res.json({
          appointments: (aptRes.data || []).map((r) => mapDbAppointment(r as Record<string, unknown>)),
          successStories: (storyRes.data || []).map((r) => mapDbSuccessStory(r as Record<string, unknown>)),
          prospectuses: (prospRes.data || []).map((r) => mapDbProspectus(r as Record<string, unknown>)),
          siteSettings,
          googleReviewsStatus: {
            configured: gCfg.configured,
            missingVars: gCfg.missingVars,
            reviewsUrl: gCfg.reviewsUrl,
          },
          storageMode: 'supabase',
          migrationNote: undefined,
        });
        return;
      }
    } catch {
      // Fall back to local JSON store when migration 0005 has not been applied
    }
  }

  const gCfg = getGoogleReviewsConfig(store.siteSettings.googleReviewsUrl);
  res.json({
    appointments: store.appointments,
    successStories: [...store.successStories].sort(
      (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || b.academicYear - a.academicYear,
    ),
    prospectuses: [...store.prospectuses].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)),
    siteSettings: store.siteSettings,
    googleReviewsStatus: {
      configured: gCfg.configured,
      missingVars: gCfg.missingVars,
      reviewsUrl: gCfg.reviewsUrl,
    },
    storageMode: 'local',
    migrationNote: supabase
      ? 'Apply supabase/migrations/0005_advanced_platform.sql in Supabase SQL Editor to persist appointments, stories, and prospectus in Supabase.'
      : undefined,
  });
});

app.get('/api/admin/analytics', requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const rawPreset = typeof req.query.preset === 'string' ? req.query.preset : '30d';
  const preset = (['today', '7d', '30d', 'month', '3m', 'custom'].includes(rawPreset)
    ? rawPreset
    : '30d') as AnalyticsRangePreset;
  const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
  const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;

  let enquiries = store.enquiries;
  if (supabase) {
    try {
      const enqRes = await supabase
        .from('enquiries')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(2000);
      if (!enqRes.error && enqRes.data) {
        enquiries = enqRes.data.map((r) => mapDbEnquiry(r as Record<string, unknown>));
      }
    } catch {
      // Fallback to local enquiries
    }
  }

  const report = computeAdmissionsAnalytics(enquiries, {
    preset,
    startDate,
    endDate,
  });
  res.json({ report });
});

// Counselling Appointments CRUD
app.post('/api/admin/appointments', requireAdmin, async (req, res) => {
  const parsed = appointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check appointment details.' });
    return;
  }

  if (supabase) {
    try {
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
      if (!error && data) {
        const appointment = mapDbAppointment(data as Record<string, unknown>);
        void recordAudit('appointment.created', 'appointment', appointment.id, `Booked counselling for ${appointment.studentName}`);
        res.status(201).json({ appointment });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(500).json({ error: 'Failed to save appointment.' });
        return;
      }
    } catch {
      // Fall back to local store
    }
  }

  const now = new Date().toISOString();
  const item: CounsellingAppointment = {
    id: crypto.randomUUID(),
    enquiryId: parsed.data.enquiryId || null,
    studentName: parsed.data.studentName,
    phone: parsed.data.phone,
    program: parsed.data.program,
    appointmentDate: parsed.data.appointmentDate,
    appointmentTime: parsed.data.appointmentTime,
    counsellor: parsed.data.counsellor || '',
    status: parsed.data.status || 'scheduled',
    notes: parsed.data.notes || '',
    reminderScheduledAt: parsed.data.reminderScheduledAt || null,
    createdAt: now,
    updatedAt: now,
  };
  store.appointments.unshift(item);
  saveStore(store);
  void recordAudit('appointment.created', 'appointment', item.id, `Booked counselling for ${item.studentName}`);
  res.status(201).json({ appointment: item });
});

app.patch('/api/admin/appointments/:id', requireAdmin, async (req, res) => {
  if (typeof req.body?.status === 'string' && !['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'].includes(req.body.status)) {
    res.status(400).json({ error: 'Invalid appointment status.' });
    return;
  }

  if (supabase) {
    try {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof req.body?.appointmentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.appointmentDate)) {
        patch.appointment_date = req.body.appointmentDate;
      }
      if (typeof req.body?.appointmentTime === 'string' && req.body.appointmentTime.trim()) {
        patch.appointment_time = req.body.appointmentTime.trim().slice(0, 60);
      }
      if (typeof req.body?.counsellor === 'string') patch.counsellor = req.body.counsellor.trim().slice(0, 80);
      if (typeof req.body?.notes === 'string') patch.notes = req.body.notes.trim().slice(0, 600);
      if (typeof req.body?.status === 'string') patch.status = req.body.status;
      const { data, error } = await supabase
        .from('counselling_appointments')
        .update(patch)
        .eq('id', req.params.id)
        .select()
        .single();
      if (!error && data) {
        const appointment = mapDbAppointment(data as Record<string, unknown>);
        void recordAudit('appointment.updated', 'appointment', appointment.id, `Updated appointment for ${appointment.studentName} (${appointment.status})`);
        res.json({ appointment });
        return;
      }
      if (!isMissingSchemaError(error) && !error?.code?.includes('22P02')) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
    } catch {
      // Fall back to local store
    }
  }

  const target = store.appointments.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  if (typeof req.body?.appointmentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.appointmentDate)) {
    target.appointmentDate = req.body.appointmentDate;
  }
  if (typeof req.body?.appointmentTime === 'string') target.appointmentTime = req.body.appointmentTime.trim();
  if (typeof req.body?.counsellor === 'string') target.counsellor = req.body.counsellor.trim();
  if (typeof req.body?.notes === 'string') target.notes = req.body.notes.trim().slice(0, 600);
  if (['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'].includes(req.body?.status)) {
    target.status = req.body.status;
  }
  target.updatedAt = new Date().toISOString();
  saveStore(store);
  void recordAudit('appointment.updated', 'appointment', target.id, `Updated appointment for ${target.studentName} (${target.status})`);
  res.json({ appointment: target });
});

app.delete('/api/admin/appointments/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    try {
      const { data: existing, error: selErr } = await supabase
        .from('counselling_appointments')
        .select('id, student_name')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!selErr && existing) {
        await supabase.from('counselling_appointments').delete().eq('id', req.params.id);
        void recordAudit('appointment.deleted', 'appointment', String(req.params.id), `Deleted appointment for ${String(existing.student_name)}`);
        res.json({ ok: true });
        return;
      }
      if (!isMissingSchemaError(selErr) && !selErr?.code?.includes('22P02')) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
    } catch {
      // Fall back to local store
    }
  }

  const before = store.appointments.length;
  store.appointments = store.appointments.filter((a) => a.id !== req.params.id);
  if (store.appointments.length === before) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  saveStore(store);
  void recordAudit('appointment.deleted', 'appointment', String(req.params.id), 'Deleted appointment');
  res.json({ ok: true });
});

// Success Stories CRUD (enforces verification & consent workflow)
app.post('/api/admin/success-stories', requireAdmin, async (req, res) => {
  const parsed = successStorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check success story fields.' });
    return;
  }
  const data = parsed.data;
  const wantsPublish = data.published || data.verificationStatus === 'published';
  if (wantsPublish && !data.consentName) {
    res.status(400).json({ error: 'Confirm student/parent consent to display name before publishing.' });
    return;
  }
  const now = new Date().toISOString();
  const isVerifiedOrPublished = data.verificationStatus === 'verified' || wantsPublish;
  const nextStatus = data.isArchived ? 'draft' : wantsPublish ? 'published' : data.verificationStatus;

  if (supabase) {
    try {
      const { data: row, error } = await supabase
        .from('success_stories')
        .insert({
          student_name: data.studentName,
          exam_type: data.examType,
          academic_year: data.academicYear,
          rank_text: data.rankText,
          percentile: data.percentile,
          institute_selection: data.instituteSelection,
          achievement_title: data.achievementTitle,
          description: data.description,
          image_url: data.imageUrl,
          image_thumb_url: data.imageThumbUrl,
          image_blur: data.imageBlurUrl,
          video_url: data.videoUrl,
          verification_status: nextStatus,
          verification_evidence: data.verificationEvidence,
          verified_at: isVerifiedOrPublished ? now : null,
          verified_by: isVerifiedOrPublished ? 'admin' : null,
          consent_name: data.consentName,
          consent_photo: data.consentPhoto,
          consent_rank: data.consentRank,
          consent_video: data.consentVideo,
          is_featured: data.isFeatured,
          is_archived: data.isArchived,
          published: data.isArchived ? false : wantsPublish,
          display_order: data.displayOrder,
        })
        .select()
        .single();
      if (!error && row) {
        const story = mapDbSuccessStory(row as Record<string, unknown>);
        void recordAudit('story.created', 'success_story', story.id, `Added success story: ${story.studentName} (${story.verificationStatus})`);
        res.status(201).json({ story });
        return;
      }
      if (!isMissingSchemaError(error)) {
        res.status(500).json({ error: 'Unable to save success story.' });
        return;
      }
    } catch {
      // Fall back to local store
    }
  }

  const item: SuccessStory = {
    id: crypto.randomUUID(),
    studentName: data.studentName,
    examType: data.examType,
    academicYear: data.academicYear,
    rankText: data.rankText,
    percentile: data.percentile,
    instituteSelection: data.instituteSelection,
    achievementTitle: data.achievementTitle,
    description: data.description,
    imageUrl: data.imageUrl,
    imageThumbUrl: data.imageThumbUrl,
    imageBlurUrl: data.imageBlurUrl,
    videoUrl: data.videoUrl,
    verificationStatus: nextStatus,
    verificationEvidence: data.verificationEvidence,
    verifiedAt: isVerifiedOrPublished ? now : null,
    verifiedBy: isVerifiedOrPublished ? 'admin' : null,
    consentName: data.consentName,
    consentPhoto: data.consentPhoto,
    consentRank: data.consentRank,
    consentVideo: data.consentVideo,
    isFeatured: data.isFeatured,
    isArchived: data.isArchived,
    published: data.isArchived ? false : wantsPublish,
    displayOrder: data.displayOrder,
    createdAt: now,
    updatedAt: now,
  };
  store.successStories.unshift(item);
  saveStore(store);
  void recordAudit('story.created', 'success_story', item.id, `Added success story: ${item.studentName} (${item.verificationStatus})`);
  res.status(201).json({ story: item });
});

app.patch('/api/admin/success-stories/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    try {
      const { data: current, error: selErr } = await supabase
        .from('success_stories')
        .select('*')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!selErr && current) {
        const currentMapped = mapDbSuccessStory(current as Record<string, unknown>);
        const parsed = successStorySchema.safeParse({ ...currentMapped, ...req.body });
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid success story update.' });
          return;
        }
        const d = parsed.data;
        const wantsPublish = d.published || d.verificationStatus === 'published';
        if (wantsPublish && !d.consentName) {
          res.status(400).json({ error: 'Confirm student/parent consent to display name before publishing.' });
          return;
        }
        const now = new Date().toISOString();
        const isVerifiedOrPublished = d.verificationStatus === 'verified' || wantsPublish;
        const nextStatus = d.isArchived ? 'draft' : wantsPublish ? 'published' : d.verificationStatus;
        const { data: updated, error: updErr } = await supabase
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
            verified_by: isVerifiedOrPublished ? currentMapped.verifiedBy || 'admin' : null,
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
          .eq('id', req.params.id)
          .select()
          .single();
        if (updErr || !updated) {
          res.status(500).json({ error: 'Failed to update success story.' });
          return;
        }
        if (current.image_url && current.image_url !== d.imageUrl) {
          await deleteStoredImageAssets([
            String(current.image_url),
            current.image_thumb_url ? String(current.image_thumb_url) : '',
          ].filter(Boolean));
        }
        const story = mapDbSuccessStory(updated as Record<string, unknown>);
        void recordAudit('story.updated', 'success_story', story.id, `Updated success story: ${story.studentName} (${story.verificationStatus})`);
        res.json({ story });
        return;
      }
      if (!isMissingSchemaError(selErr) && !selErr?.code?.includes('22P02')) {
        res.status(404).json({ error: 'Success story not found.' });
        return;
      }
    } catch {
      // Fall back to local store
    }
  }

  const target = store.successStories.find((s) => s.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Success story not found.' });
    return;
  }
  const merged = { ...target, ...req.body };
  const parsed = successStorySchema.safeParse(merged);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid success story update.' });
    return;
  }
  const data = parsed.data;
  const wantsPublish = data.published || data.verificationStatus === 'published';
  if (wantsPublish && !data.consentName) {
    res.status(400).json({ error: 'Confirm student/parent consent to display name before publishing.' });
    return;
  }
  const now = new Date().toISOString();
  const isVerifiedOrPublished = data.verificationStatus === 'verified' || wantsPublish;
  Object.assign(target, {
    ...data,
    verificationStatus: data.isArchived
      ? 'draft'
      : wantsPublish
        ? 'published'
        : data.verificationStatus,
    published: data.isArchived ? false : wantsPublish,
    verifiedAt: isVerifiedOrPublished ? target.verifiedAt || now : null,
    verifiedBy: isVerifiedOrPublished ? target.verifiedBy || 'admin' : null,
    updatedAt: now,
  });
  saveStore(store);
  void recordAudit('story.updated', 'success_story', target.id, `Updated success story: ${target.studentName} (${target.verificationStatus})`);
  res.json({ story: target });
});

app.delete('/api/admin/success-stories/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    try {
      const { data: current, error: selErr } = await supabase
        .from('success_stories')
        .select('*')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!selErr && current) {
        const { error: delErr } = await supabase.from('success_stories').delete().eq('id', req.params.id);
        if (delErr) {
          res.status(500).json({ error: 'Failed to delete success story.' });
          return;
        }
        await deleteStoredImageAssets(
          [current.image_url ? String(current.image_url) : '', current.image_thumb_url ? String(current.image_thumb_url) : ''].filter(Boolean),
        );
        void recordAudit('story.deleted', 'success_story', String(req.params.id), `Deleted success story: ${String(current.student_name ?? req.params.id)}`);
        res.json({ ok: true });
        return;
      }
      if (!isMissingSchemaError(selErr) && !selErr?.code?.includes('22P02')) {
        res.status(404).json({ error: 'Success story not found.' });
        return;
      }
    } catch {
      // Fall back to local store
    }
  }

  const before = store.successStories.length;
  store.successStories = store.successStories.filter((s) => s.id !== req.params.id);
  if (store.successStories.length === before) {
    res.status(404).json({ error: 'Success story not found.' });
    return;
  }
  saveStore(store);
  void recordAudit('story.deleted', 'success_story', String(req.params.id), 'Deleted success story');
  res.json({ ok: true });
});

// Prospectus PDF Management
app.post('/api/admin/prospectuses', requireAdmin, async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim().slice(0, 140) : 'SAHAR Institute Prospectus';
    const academicYear = typeof req.body?.academicYear === 'string' ? req.body.academicYear.trim().slice(0, 30) : '2026-27';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
    const published = Boolean(req.body?.published);
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';

    const { buffer, sizeBytes } = decodeAndValidatePdfBase64(dataUrl);
    const id = crypto.randomUUID();
    const stored = await storeProspectusPdf(id, buffer);

    if (supabase) {
      try {
        if (published) {
          await supabase.from('prospectuses').update({ published: false }).eq('published', true).neq('id', id);
        }
        const { data: row, error } = await supabase
          .from('prospectuses')
          .insert({
            id,
            title,
            academic_year: academicYear,
            description,
            file_url: stored.fileUrl,
            file_path: stored.filePath,
            file_size_bytes: sizeBytes,
            published,
            is_archived: false,
          })
          .select()
          .single();
        if (!error && row) {
          const prospectus = mapDbProspectus(row as Record<string, unknown>);
          void recordAudit('prospectus.uploaded', 'prospectus', id, `Uploaded PDF prospectus: ${title} (${academicYear})`);
          res.status(201).json({ prospectus });
          return;
        }
        if (!isMissingSchemaError(error)) {
          await deleteStoredProspectusPdf(id, stored.filePath);
          res.status(500).json({ error: 'Unable to save prospectus metadata.' });
          return;
        }
      } catch {
        // Fall back to local store
      }
    }

    if (published) {
      for (const existing of store.prospectuses) {
        if (existing.published) existing.published = false;
      }
    }

    const record: ProspectusRecord = {
      id,
      title,
      academicYear,
      description,
      fileUrl: stored.fileUrl,
      filePath: stored.filePath,
      fileSizeBytes: sizeBytes,
      published,
      isArchived: false,
      uploadedAt: new Date().toISOString(),
    };
    store.prospectuses.unshift(record);
    saveStore(store);
    void recordAudit('prospectus.uploaded', 'prospectus', id, `Uploaded PDF prospectus: ${title} (${academicYear})`);
    res.status(201).json({ prospectus: record });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message || 'Invalid PDF upload.' });
  }
});

app.patch('/api/admin/prospectuses/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    try {
      const { data: current, error: selErr } = await supabase
        .from('prospectuses')
        .select('*')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!selErr && current) {
        const nextArchived = typeof req.body?.isArchived === 'boolean' ? req.body.isArchived : Boolean(current.is_archived);
        const nextPublished = nextArchived
          ? false
          : typeof req.body?.published === 'boolean'
            ? req.body.published
            : Boolean(current.published);
        if (nextPublished) {
          await supabase.from('prospectuses').update({ published: false }).eq('published', true).neq('id', req.params.id);
        }
        const patch: Record<string, unknown> = {
          is_archived: nextArchived,
          published: nextPublished,
          updated_at: new Date().toISOString(),
        };
        if (typeof req.body?.title === 'string' && req.body.title.trim()) patch.title = req.body.title.trim().slice(0, 140);
        if (typeof req.body?.academicYear === 'string') patch.academic_year = req.body.academicYear.trim().slice(0, 30);
        if (typeof req.body?.description === 'string') patch.description = req.body.description.trim().slice(0, 500);
        const { data: updated, error: updErr } = await supabase
          .from('prospectuses')
          .update(patch)
          .eq('id', req.params.id)
          .select()
          .single();
        if (updErr || !updated) {
          res.status(500).json({ error: 'Failed to update prospectus.' });
          return;
        }
        const prospectus = mapDbProspectus(updated as Record<string, unknown>);
        void recordAudit('prospectus.updated', 'prospectus', prospectus.id, `Updated prospectus: ${prospectus.title}`);
        res.json({ prospectus });
        return;
      }
      if (!isMissingSchemaError(selErr) && !selErr?.code?.includes('22P02')) {
        res.status(404).json({ error: 'Prospectus not found.' });
        return;
      }
    } catch {
      // Fall back to local store
    }
  }

  const target = store.prospectuses.find((p) => p.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Prospectus not found.' });
    return;
  }
  if (typeof req.body?.title === 'string' && req.body.title.trim()) target.title = req.body.title.trim().slice(0, 140);
  if (typeof req.body?.academicYear === 'string') target.academicYear = req.body.academicYear.trim().slice(0, 30);
  if (typeof req.body?.description === 'string') target.description = req.body.description.trim().slice(0, 500);
  if (typeof req.body?.isArchived === 'boolean') {
    target.isArchived = req.body.isArchived;
    if (target.isArchived) target.published = false;
  }
  if (typeof req.body?.published === 'boolean' && !target.isArchived) {
    if (req.body.published) {
      for (const p of store.prospectuses) {
        if (p.id !== target.id) p.published = false;
      }
    }
    target.published = req.body.published;
  }
  saveStore(store);
  void recordAudit('prospectus.updated', 'prospectus', target.id, `Updated prospectus: ${target.title}`);
  res.json({ prospectus: target });
});

app.delete('/api/admin/prospectuses/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    try {
      const { data: current, error: selErr } = await supabase
        .from('prospectuses')
        .select('*')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!selErr && current) {
        const { error: delErr } = await supabase.from('prospectuses').delete().eq('id', req.params.id);
        if (delErr) {
          res.status(500).json({ error: 'Failed to delete prospectus.' });
          return;
        }
        await deleteStoredProspectusPdf(String(req.params.id), current.file_path ? String(current.file_path) : null);
        void recordAudit('prospectus.deleted', 'prospectus', String(req.params.id), `Deleted prospectus: ${String(current.title ?? req.params.id)}`);
        res.json({ ok: true });
        return;
      }
      if (!isMissingSchemaError(selErr) && !selErr?.code?.includes('22P02')) {
        res.status(404).json({ error: 'Prospectus not found.' });
        return;
      }
    } catch {
      // Fall back to local store
    }
  }

  const target = store.prospectuses.find((p) => p.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Prospectus not found.' });
    return;
  }
  store.prospectuses = store.prospectuses.filter((p) => p.id !== req.params.id);
  await deleteStoredProspectusPdf(target.id, target.filePath);
  saveStore(store);
  void recordAudit('prospectus.deleted', 'prospectus', target.id, `Deleted prospectus: ${target.title}`);
  res.json({ ok: true });
});

// Refresh live Google Maps Reviews directly via Google Places API
app.post('/api/admin/google-reviews/refresh', requireAdmin, async (_req, res) => {
  let settings = store.siteSettings;
  if (supabase) {
    try {
      const { data, error } = await supabase.from('site_settings').select('*').eq('id', 'default').maybeSingle();
      if (!error && data) {
        settings = mapDbSiteSettings(data as Record<string, unknown>, store.siteSettings);
      }
    } catch {
      // Use local settings
    }
  }
  const googleReviews = await fetchGoogleReviews({
    overrideUrl: settings.googleReviewsUrl,
    visible: settings.googleReviewsVisible,
    hiddenIds: settings.googleReviewsHiddenIds,
    forceRefresh: true,
  });
  res.json({ googleReviews });
});

// Website Settings PATCH
app.patch('/api/admin/settings', requireAdmin, async (req, res) => {
  let baseSettings = store.siteSettings;
  if (supabase) {
    try {
      const { data: existing, error: selErr } = await supabase
        .from('site_settings')
        .select('*')
        .eq('id', 'default')
        .maybeSingle();
      if (!selErr && existing) {
        baseSettings = mapDbSiteSettings(existing as Record<string, unknown>, store.siteSettings);
      }
    } catch {
      // Use local base
    }
  }

  const parsed = siteSettingsSchema.safeParse({ ...baseSettings, ...req.body });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid website settings.' });
    return;
  }

  if (supabase) {
    try {
      const { data: savedRow, error } = await supabase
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
      if (!error && savedRow) {
        const siteSettings = mapDbSiteSettings(savedRow as Record<string, unknown>, store.siteSettings);
        void recordAudit('settings.updated', 'site_settings', 'default', 'Updated website & integration settings');
        res.json({ siteSettings });
        return;
      }
    } catch {
      // Fall back to local store
    }
  }

  store.siteSettings = {
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  saveStore(store);
  void recordAudit('settings.updated', 'site_settings', 'default', 'Updated website & integration settings');
  res.json({ siteSettings: store.siteSettings });
});

// Admin Portal Account Provisioning & Management (/api/admin/users*)
app.all('/api/admin/users', requireAdmin, async (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  await handleAdminUsersRoute({
    method: req.method,
    body: (req.body || {}) as Record<string, unknown>,
    supabase,
    session,
    res,
  });
});

app.all('/api/admin/users/:id', requireAdmin, async (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  await handleAdminUsersRoute({
    method: req.method,
    itemId: req.params.id,
    body: (req.body || {}) as Record<string, unknown>,
    supabase,
    session,
    res,
  });
});

// Admin Academic Core & Timetables (/api/admin/academics/*)
app.all('/api/admin/academics/*', requireAdmin, async (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const subRoute = req.path.replace(/^\/api\/admin\/academics\/?/, '').replace(/\/+$/, '');
  await handleAdminAcademicsRoute({
    method: req.method,
    subRoute,
    body: (req.body || {}) as Record<string, unknown>,
    supabase,
    session,
    res,
  });
});

// Admin Attendance Oversight & Audited Corrections (/api/admin/attendance*)
app.all('/api/admin/attendance*', requireAdmin, async (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const subRoute = req.path.replace(/^\/api\/admin\/attendance\/?/, '').replace(/\/+$/, '');
  await handleAdminAttendanceRoute({
    method: req.method,
    subRoute,
    query: req.query as Record<string, string | string[] | undefined>,
    body: (req.body || {}) as Record<string, unknown>,
    supabase,
    session,
    res,
  });
});

// Admin Study Materials Management (/api/admin/materials*)
app.all('/api/admin/materials*', requireAdmin, async (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const subRoute = req.path.replace(/^\/api\/admin\/materials\/?/, '').replace(/\/+$/, '');
  await handleAdminMaterialsRoute({
    method: req.method,
    subRoute,
    query: req.query as Record<string, string | string[] | undefined>,
    body: (req.body || {}) as Record<string, unknown>,
    supabase,
    session,
    res,
  });
});

// Admin Assignments & Submissions Oversight (/api/admin/assignments*)
app.all('/api/admin/assignments*', requireAdmin, async (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const subRoute = req.path.replace(/^\/api\/admin\/assignments\/?/, '').replace(/\/+$/, '');
  await handleAdminAssignmentsRoute({
    method: req.method,
    subRoute,
    query: req.query as Record<string, string | string[] | undefined>,
    body: (req.body || {}) as Record<string, unknown>,
    supabase,
    session,
    res,
  });
});

// Admin Examinations, Batch Templates & Result Approvals (/api/admin/exams*)
app.all('/api/admin/exams*', requireAdmin, async (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const subRoute = req.path.replace(/^\/api\/admin\/exams\/?/, '').replace(/\/+$/, '');
  await handleAdminExamsRoute({
    method: req.method,
    subRoute,
    query: req.query as Record<string, string | string[] | undefined>,
    body: (req.body || {}) as Record<string, unknown>,
    supabase,
    session,
    res,
  });
});

// Admin Result Approvals & QR PDF Report Cards (/api/admin/report-cards*)
app.all('/api/admin/report-cards*', requireAdmin, async (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (!supabase) {
    res.status(503).json({ error: 'Database storage is not configured on this server.' });
    return;
  }
  const subRoute = req.path.replace(/^\/api\/admin\/report-cards\/?/, '').replace(/\/+$/, '');
  await handleAdminReportCardsRoute({
    method: req.method,
    subRoute,
    body: (req.body || {}) as Record<string, unknown>,
    headers: req.headers,
    supabase,
    session,
    res,
  });
});

// Admin Fee Tracking & Payment Ledger (/api/admin/fees*)
app.all('/api/admin/fees*', requireAdmin, async (req, res) => {
  const { session } = getReqSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (!supabase) {
    res.status(503).json({ error: 'Database storage is not configured on this server.' });
    return;
  }
  const subRoute = req.path.replace(/^\/api\/admin\/fees\/?/, '').replace(/\/+$/, '');
  await handleAdminFeesRoute({
    method: req.method,
    subRoute,
    body: (req.body || {}) as Record<string, unknown>,
    supabase,
    session,
    res,
  });
});

// Admin Institute Operational Analytics & Audit Logs (/api/admin/institute-analytics)
app.get('/api/admin/institute-analytics', requireAdmin, async (_req, res) => {
  if (!supabase) {
    res.status(503).json({ error: 'Database storage is not configured on this server.' });
    return;
  }
  const report = await getInstituteAnalyticsReport(supabase);
  res.json(report);
});

// Student & Faculty Portal Endpoints (identical parity with api/student.ts & api/faculty.ts)
app.use('/api/student', async (req, res) => {
  await handlePortalEndpoint(
    {
      method: req.method,
      url: req.originalUrl,
      query: req.query as Record<string, string | string[] | undefined>,
      headers: req.headers,
      body: req.body,
    },
    res,
    'student',
  );
});

app.use('/api/faculty', async (req, res) => {
  await handlePortalEndpoint(
    {
      method: req.method,
      url: req.originalUrl,
      query: req.query as Record<string, string | string[] | undefined>,
      headers: req.headers,
      body: req.body,
    },
    res,
    'faculty',
  );
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const disableHmr =
      process.env.DISABLE_HMR === 'true' ||
      Boolean(process.env.K_SERVICE) ||
      Boolean(process.env.APP_URL?.includes('.run.app'));
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : undefined,
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : undefined,
      },
      appType: 'spa',
    });
    if (disableHmr) {
      // Vite 8 injects /@vite/client with a fallback port 24678 WebSocket even when hmr/ws are false.
      // Serve a lightweight WebSocket-free shim while keeping dev style injection intact.
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`
const sheets = new Map();
export function updateStyle(id, content) {
  let style = sheets.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheets.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheets.get(id);
  if (style) {
    style.remove();
    sheets.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `SAHAR INSTITUTE server listening on http://localhost:${PORT} (storage: ${supabase ? 'supabase-ready' : 'local-json'})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
