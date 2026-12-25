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
  noticeCreateSchema,
  resultCreateSchema,
  resultUpdateSchema,
  sortFacultyList,
  sortResultsList,
} from './src/lib/validation';
import {
  decodeBase64Image,
  deleteStoredImageAssets,
  fetchSafeExternalImage,
  processAndStoreImage,
  resolveLocalMediaPath,
  type MediaFolder,
} from './lib/mediaService';
import {
  buildAdminCookie,
  buildClearAdminCookie,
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
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

// Optional server-side Supabase client (configured strictly via environment secrets)
const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  ''
).trim();
const SUPABASE_SERVICE_ROLE_KEY = (
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ''
).trim();

const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

function createInitialStore(): StoreState {
  return {
    adminPasswordHash: null,
    enquiries: [...INITIAL_ENQUIRIES],
    courses: [...INITIAL_COURSES],
    faculty: [...INITIAL_FACULTY],
    results: [...INITIAL_RESULTS],
    notices: [...INITIAL_NOTICES],
    auditLogs: [],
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
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? row.created_at ?? ''),
  };
}

function mapDbResult(row: Record<string, unknown>): PublicResult {
  const photoUrl = row.photo_path ? String(row.photo_path) : null;
  return {
    id: String(row.id),
    studentDisplayName: String(row.student_display_name ?? ''),
    program: (row.program as PublicResult['program']) || 'JEE',
    examYear: Number(row.exam_year ?? 2026),
    achievement: String(row.achievement ?? ''),
    rankOrScore: String(row.rank_or_score ?? ''),
    percentile: String(row.percentile ?? ''),
    streamNote: String(row.stream_note ?? 'Classroom Program'),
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

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }
    bucket.count += 1;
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
// Allow larger JSON payloads strictly for authenticated base64 image uploads (5 MB file -> ~6.8 MB base64)
app.use('/api/admin/media/upload', express.json({ limit: '8mb' }));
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

// Public site payload (reads Supabase when configured & populated, otherwise local store)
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
      if (!coursesRes.error && !facultyRes.error && !resultsRes.error && !noticesRes.error) {
        const dbCourses = (coursesRes.data || []).map(mapDbCourse);
        const dbFaculty = sortFacultyList(
          (facultyRes.data || []).map(mapDbFaculty).filter((f) => !f.isSample && !f.isArchived),
        );
        const dbResults = sortResultsList(
          (resultsRes.data || []).map(mapDbResult).filter((r) => !r.isSample && !r.isArchived),
        );
        const dbNotices = (noticesRes.data || []).map(mapDbNotice);
        res.json({
          courses: (
            dbCourses.length > 0
              ? dbCourses.filter((c) => !c.isSample)
              : store.courses.filter((c) => c.isPublished && !c.isSample)
          ).filter((c) => c.program === 'JEE' || c.program === 'NEET'),
          faculty:
            dbFaculty.length > 0
              ? dbFaculty
              : sortFacultyList(
                  store.faculty.filter((f) => f.isPublished && !f.isArchived && !f.isSample),
                ),
          results: dbResults,
          notices:
            dbNotices.length > 0
              ? dbNotices
              : store.notices.filter((n) => n.isPublished && n.audience === 'all'),
        });
        return;
      }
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

// Public Admission Enquiry submission (persists to Supabase when configured, else local store)
app.post('/api/enquiries', rateLimit(15, 60_000), async (req, res) => {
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

// Admin auth status
app.get('/api/admin/auth/status', (_req, res) => {
  const { adminPasscode, adminEmail } = getSupabaseConfig();
  const passcodeEnabled = Boolean(adminPasscode || store.adminPasswordHash);
  const supabaseAuthEnabled = isSupabaseAuthConfigured();
  res.json({
    setupRequired: isAdminSetupRequired(),
    envConfigured: passcodeEnabled,
    supabaseAuthEnabled,
    adminEmailHint: supabaseAuthEnabled ? adminEmail : undefined,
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
app.post('/api/admin/auth/setup', rateLimit(10, 60_000), (req, res) => {
  if (!isAdminSetupRequired()) {
    res.status(409).json({ error: 'Admin password is already configured.' });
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

app.post('/api/admin/auth/login', rateLimit(15, 60_000), async (req, res) => {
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
        res.json({
          storageMode: 'supabase',
          enquiries: (enqRes.data || []).map(mapDbEnquiry),
          courses: (coursesRes.data || []).map(mapDbCourse),
          faculty: sortFacultyList((facultyRes.data || []).map(mapDbFaculty)),
          results: sortResultsList((resultsRes.data || []).map(mapDbResult)),
          notices: (noticesRes.data || []).map(mapDbNotice),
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
app.post('/api/admin/media/upload', requireAdmin, rateLimit(30, 60_000), async (req, res) => {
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
app.post('/api/admin/media/import-url', requireAdmin, rateLimit(20, 60_000), async (req, res) => {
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
    try {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (parsed.data.status) patch.status = parsed.data.status;
      if (typeof parsed.data.adminNotes === 'string') patch.admin_notes = parsed.data.adminNotes;
      const { data, error } = await supabase
        .from('enquiries')
        .update(patch)
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (!error && data) {
        void recordAudit('enquiry.updated', 'enquiry', String(req.params.id), `Updated enquiry status/notes`);
        res.json({ enquiry: mapDbEnquiry(data) });
        return;
      }
    } catch {
      // Fallback to local
    }
  }

  const target = store.enquiries.find((e) => e.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }
  if (parsed.data.status) target.status = parsed.data.status;
  if (typeof parsed.data.adminNotes === 'string') target.adminNotes = parsed.data.adminNotes;
  target.updatedAt = new Date().toISOString();
  saveStore(store);
  void recordAudit('enquiry.updated', 'enquiry', target.id, `Updated ${target.studentName} (${target.status})`);
  res.json({ enquiry: target });
});

app.delete('/api/admin/enquiries/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    try {
      const { error } = await supabase.from('enquiries').delete().eq('id', req.params.id);
      if (!error) {
        void recordAudit('enquiry.deleted', 'enquiry', String(req.params.id), 'Deleted enquiry record');
        res.json({ ok: true });
        return;
      }
    } catch {
      // Fallback to local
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
        })
        .select('*')
        .single();
      if (!error && data) {
        void recordAudit('faculty.created', 'faculty', String(data.id), `Added faculty: ${parsed.data.displayName}`);
        res.status(201).json({ faculty: mapDbFaculty(data) });
        return;
      }
    } catch {
      // Fallback to local store when migration 0004 is not yet applied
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
      const { data: existing } = await supabase.from('faculty').select('*').eq('id', req.params.id).maybeSingle();
      if (existing) {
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
  target.updatedAt = new Date().toISOString();

  saveStore(store);
  if (oldAssets.length > 0) await deleteStoredImageAssets(oldAssets);
  void recordAudit('faculty.updated', 'faculty', target.id, `Updated faculty: ${target.displayName}`);
  res.json({ faculty: target });
});

app.delete('/api/admin/faculty/:id', requireAdmin, async (req, res) => {
  if (supabase) {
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
  store.faculty = store.faculty.filter((f) => f.id !== req.params.id);
  saveStore(store);
  await deleteStoredImageAssets([target.photoUrl, target.photoDetailUrl, target.photoThumbUrl]);
  void recordAudit('faculty.deleted', 'faculty', target.id, `Deleted faculty: ${target.displayName}`);
  res.json({ ok: true });
});

// Admin Results CMS CRUD (strict permission_confirmed enforcement + media cleanup)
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
      const { data, error } = await supabase
        .from('public_results')
        .insert({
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
        })
        .select('*')
        .single();
      if (!error && data) {
        void recordAudit('result.created', 'public_result', String(data.id), `Added result: ${parsed.data.studentDisplayName}`);
        res.status(201).json({ result: mapDbResult(data) });
        return;
      }
    } catch {
      // Fallback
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
    try {
      const { data: current } = await supabase.from('public_results').select('*').eq('id', req.params.id).maybeSingle();
      if (current) {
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
          res.status(400).json({ error: 'Confirm student/guardian permission before publishing.' });
          return;
        }
        const patch: Record<string, unknown> = {
          permission_confirmed: nextPermission,
          is_published: nextPublished,
          is_archived: nextArchived,
          updated_at: new Date().toISOString(),
        };
        if (parsed.data.studentDisplayName !== undefined) patch.student_display_name = parsed.data.studentDisplayName;
        if (parsed.data.program !== undefined) patch.program = parsed.data.program;
        if (parsed.data.examYear !== undefined) patch.exam_year = parsed.data.examYear;
        if (parsed.data.rankOrScore !== undefined) patch.rank_or_score = parsed.data.rankOrScore;
        if (parsed.data.percentile !== undefined) patch.percentile = parsed.data.percentile;
        if (parsed.data.achievement !== undefined) patch.achievement = parsed.data.achievement;
        if (parsed.data.streamNote !== undefined) patch.stream_note = parsed.data.streamNote;
        if (parsed.data.displayOrder !== undefined) patch.display_order = parsed.data.displayOrder;
        if (parsed.data.photoUrl !== undefined) {
          patch.photo_path = parsed.data.photoUrl || null;
          patch.photo_detail_url = parsed.data.photoDetailUrl ?? null;
          patch.photo_thumb_url = parsed.data.photoThumbUrl ?? null;
          patch.photo_blur = parsed.data.photoBlurUrl ?? null;
        }
        const { data, error } = await supabase
          .from('public_results')
          .update(patch)
          .eq('id', req.params.id)
          .select('*')
          .single();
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
      }
    } catch {
      // Fallback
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
  if (nextPublished && !nextPermission) {
    res.status(400).json({ error: 'Confirm student/guardian permission before publishing.' });
    return;
  }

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
    try {
      const { data: current } = await supabase.from('public_results').select('*').eq('id', req.params.id).maybeSingle();
      if (current) {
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
      }
    } catch {
      // Fallback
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
    } catch {
      // Fallback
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
    } catch {
      // Fallback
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
