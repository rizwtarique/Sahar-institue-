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
  facultyCreateSchema,
  isHoneypotTriggered,
  noticeCreateSchema,
  resultCreateSchema,
} from './src/lib/validation';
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
  return {
    id: String(row.id),
    displayName,
    subject: String(row.subject ?? ''),
    qualification: String(row.qualification ?? 'Pending verification'),
    experienceText: String(row.experience_text ?? 'Pending verification'),
    photoUrl: row.photo_path ? String(row.photo_path) : null,
    initials: initials || 'FI',
    bio: String(row.bio ?? ''),
    focusAreas: [String(row.subject ?? '')].filter(Boolean),
    isPublished: Boolean(row.is_published),
    isSample: false,
  };
}

function mapDbResult(row: Record<string, unknown>): PublicResult {
  return {
    id: String(row.id),
    studentDisplayName: String(row.student_display_name ?? ''),
    program: (row.program as PublicResult['program']) || 'JEE',
    examYear: Number(row.exam_year ?? 2026),
    achievement: String(row.achievement ?? ''),
    rankOrScore: String(row.rank_or_score ?? ''),
    streamNote: 'Classroom Program',
    permissionConfirmed: Boolean(row.permission_confirmed),
    isPublished: Boolean(row.is_published),
    isSample: false,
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
  next(err);
});

// Public site payload (reads Supabase when configured & populated, otherwise local store)
app.get('/api/public/site', async (_req, res) => {
  if (supabase) {
    try {
      const [coursesRes, facultyRes, resultsRes, noticesRes] = await Promise.all([
        supabase.from('courses').select('*').eq('is_published', true).order('created_at', { ascending: false }),
        supabase.from('faculty').select('*').eq('is_published', true).order('created_at', { ascending: false }),
        supabase
          .from('public_results')
          .select('*')
          .eq('is_published', true)
          .eq('permission_confirmed', true)
          .order('created_at', { ascending: false }),
        supabase
          .from('notices')
          .select('*')
          .eq('is_published', true)
          .eq('audience', 'all')
          .order('published_at', { ascending: false }),
      ]);
      if (!coursesRes.error && !facultyRes.error && !resultsRes.error && !noticesRes.error) {
        const dbCourses = (coursesRes.data || []).map(mapDbCourse);
        const dbFaculty = (facultyRes.data || []).map(mapDbFaculty);
        const dbResults = (resultsRes.data || []).map(mapDbResult);
        const dbNotices = (noticesRes.data || []).map(mapDbNotice);
        res.json({
          courses: (
            dbCourses.length > 0
              ? dbCourses.filter((c) => !c.isSample)
              : store.courses.filter((c) => c.isPublished && !c.isSample)
          ).filter((c) => c.program === 'JEE' || c.program === 'NEET'),
          faculty:
            dbFaculty.length > 0
              ? dbFaculty.filter((f) => !f.isSample)
              : store.faculty.filter((f) => f.isPublished && !f.isSample),
          results: dbResults.filter((r) => !r.isSample),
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
    faculty: store.faculty.filter((f) => f.isPublished && !f.isSample),
    results: store.results.filter((r) => r.isPublished && r.permissionConfirmed && !r.isSample),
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
  } else if (store.adminPasswordHash) {
    if (!verifyPassword(password, store.adminPasswordHash)) {
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }
    sessionInfo = { sub: 'admin', email: adminEmail, provider: 'passcode' };
  } else if (adminPasscode) {
    if (!safeEqualStrings(password, adminPasscode)) {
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
  if (supabase) {
    try {
      const [enqRes, coursesRes, facultyRes, resultsRes, noticesRes, auditRes] = await Promise.all([
        supabase.from('enquiries').select('*').order('created_at', { ascending: false }),
        supabase.from('courses').select('*').order('created_at', { ascending: false }),
        supabase.from('faculty').select('*').order('created_at', { ascending: false }),
        supabase.from('public_results').select('*').order('created_at', { ascending: false }),
        supabase.from('notices').select('*').order('created_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
      ]);
      if (!enqRes.error && !coursesRes.error && !facultyRes.error && !resultsRes.error && !noticesRes.error) {
        res.json({
          storageMode: 'supabase',
          enquiries: (enqRes.data || []).map(mapDbEnquiry),
          courses: (coursesRes.data || []).map(mapDbCourse),
          faculty: (facultyRes.data || []).map(mapDbFaculty),
          results: (resultsRes.data || []).map(mapDbResult),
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
    faculty: store.faculty,
    results: store.results,
    notices: store.notices,
    auditLogs: store.auditLogs,
  });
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

// Admin Faculty CRUD
app.post('/api/admin/faculty', requireAdmin, async (req, res) => {
  const parsed = facultyCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check faculty details and try again.' });
    return;
  }

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('faculty')
        .insert({
          display_name: parsed.data.displayName,
          subject: parsed.data.subject,
          qualification: parsed.data.qualification,
          experience_text: parsed.data.experienceText,
          bio: parsed.data.bio,
          is_published: parsed.data.isPublished,
        })
        .select('*')
        .single();
      if (!error && data) {
        res.status(201).json({ faculty: mapDbFaculty(data) });
        return;
      }
    } catch {
      // Fallback
    }
  }

  const parts = parsed.data.displayName.split(/\s+/).filter(Boolean);
  const initials = parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const member: FacultyMember = {
    id: `fac-${crypto.randomUUID().slice(0, 8)}`,
    displayName: parsed.data.displayName,
    subject: parsed.data.subject,
    qualification: parsed.data.qualification,
    experienceText: parsed.data.experienceText,
    photoUrl: null,
    initials: initials || 'FI',
    bio: parsed.data.bio,
    focusAreas: [parsed.data.subject],
    isPublished: parsed.data.isPublished,
    isSample: false,
  };
  store.faculty.unshift(member);
  saveStore(store);
  res.status(201).json({ faculty: member });
});

app.patch('/api/admin/faculty/:id', requireAdmin, async (req, res) => {
  if (supabase && typeof req.body?.isPublished === 'boolean') {
    try {
      const { data, error } = await supabase
        .from('faculty')
        .update({ is_published: req.body.isPublished })
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (!error && data) {
        res.json({ faculty: mapDbFaculty(data) });
        return;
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
  if (typeof req.body?.isPublished === 'boolean') target.isPublished = req.body.isPublished;
  saveStore(store);
  res.json({ faculty: target });
});

// Admin Results CRUD (strict permission_confirmed enforcement)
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
          achievement: parsed.data.achievement,
          rank_or_score: parsed.data.rankOrScore,
          permission_confirmed: parsed.data.permissionConfirmed,
          is_published: parsed.data.isPublished,
        })
        .select('*')
        .single();
      if (!error && data) {
        res.status(201).json({ result: mapDbResult(data) });
        return;
      }
    } catch {
      // Fallback
    }
  }

  const result: PublicResult = {
    id: `res-${crypto.randomUUID().slice(0, 8)}`,
    studentDisplayName: parsed.data.studentDisplayName,
    program: parsed.data.program,
    examYear: parsed.data.examYear,
    achievement: parsed.data.achievement,
    rankOrScore: parsed.data.rankOrScore,
    streamNote: parsed.data.streamNote,
    permissionConfirmed: parsed.data.permissionConfirmed,
    isPublished: parsed.data.isPublished,
    isSample: false,
  };
  store.results.unshift(result);
  saveStore(store);
  res.status(201).json({ result });
});

app.patch('/api/admin/results/:id', requireAdmin, async (req, res) => {
  if (supabase) {
    try {
      const patch: Record<string, unknown> = {};
      if (typeof req.body?.permissionConfirmed === 'boolean') {
        patch.permission_confirmed = req.body.permissionConfirmed;
      }
      if (typeof req.body?.isPublished === 'boolean') {
        patch.is_published = req.body.isPublished;
      }
      const { data, error } = await supabase
        .from('public_results')
        .update(patch)
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (!error && data) {
        void recordAudit('result.updated', 'public_result', String(req.params.id), 'Updated published state');
        res.json({ result: mapDbResult(data) });
        return;
      }
      if (error && error.message?.toLowerCase().includes('publish_requires_permission')) {
        res.status(400).json({ error: 'Confirm student/guardian permission before publishing.' });
        return;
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
  if (typeof req.body?.permissionConfirmed === 'boolean') {
    target.permissionConfirmed = req.body.permissionConfirmed;
  }
  if (typeof req.body?.isPublished === 'boolean') {
    if (req.body.isPublished && !target.permissionConfirmed) {
      res.status(400).json({ error: 'Confirm student/guardian permission before publishing.' });
      return;
    }
    target.isPublished = req.body.isPublished;
  }
  saveStore(store);
  res.json({ result: target });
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
      },
      appType: 'spa',
    });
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
