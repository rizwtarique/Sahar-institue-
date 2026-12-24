import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  attendanceCreateSchema,
  courseCreateSchema,
  enquirySchema,
  enquiryUpdateSchema,
  facultyCreateSchema,
  isHoneypotTriggered,
  noticeCreateSchema,
  resultCreateSchema,
  studentCreateSchema,
  studentProfileUpdateSchema,
  testScoreCreateSchema,
} from './src/lib/validation';
import {
  DEMO_ASSIGNMENTS,
  DEMO_ATTENDANCE,
  DEMO_STUDENT,
  DEMO_TEST_RESULTS,
  INITIAL_COURSES,
  INITIAL_ENQUIRIES,
  INITIAL_FACULTY,
  INITIAL_NOTICES,
  INITIAL_RESULTS,
} from './src/lib/seedData';
import type {
  AssignmentItem,
  AttendanceRecord,
  Course,
  Enquiry,
  FacultyMember,
  Notice,
  PublicResult,
  StudentRecord,
  TestScore,
} from './src/lib/types';

interface StoredStudentAccount {
  student: StudentRecord;
  passwordHash: string;
}

interface StoreState {
  adminPasswordHash: string | null;
  enquiries: Enquiry[];
  courses: Course[];
  faculty: FacultyMember[];
  results: PublicResult[];
  notices: Notice[];
  students: StoredStudentAccount[];
  attendance: AttendanceRecord[];
  testResults: TestScore[];
  assignments: AssignmentItem[];
}

interface SessionPayload {
  sub: string;
  role: 'admin' | 'student';
  exp: number;
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12;

function createInitialStore(): StoreState {
  return {
    adminPasswordHash: null,
    enquiries: [...INITIAL_ENQUIRIES],
    courses: [...INITIAL_COURSES],
    faculty: [...INITIAL_FACULTY],
    results: [...INITIAL_RESULTS],
    notices: [...INITIAL_NOTICES],
    students: [],
    attendance: [],
    testResults: [],
    assignments: [...DEMO_ASSIGNMENTS],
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
    return { ...createInitialStore(), ...parsed };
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

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, keyBuf.length);
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    if (parsed.role !== 'admin' && parsed.role !== 'student') return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): SessionPayload | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return verifyToken(header.slice(7).trim());
}

// Simple in-memory rate limiter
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

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = extractBearer(req);
  if (!session || session.role !== 'admin') {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}

function requireStudent(req: Request, res: Response, next: NextFunction): void {
  const session = extractBearer(req);
  if (!session || session.role !== 'student') {
    res.status(401).json({ error: 'Student authentication required.' });
    return;
  }
  (req as Request & { studentId: string }).studentId = session.sub;
  next();
}

function isAdminSetupRequired(): boolean {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) return false;
  return !store.adminPasswordHash;
}

const app = express();
app.use(express.json({ limit: '250kb' }));

// Security headers for API and HTML
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Public site payload
app.get('/api/public/site', (_req, res) => {
  res.json({
    courses: store.courses.filter((c) => c.isPublished),
    faculty: store.faculty.filter((f) => f.isPublished),
    results: store.results.filter((r) => r.isPublished && r.permissionConfirmed),
    notices: store.notices.filter((n) => n.isPublished && n.audience === 'all'),
  });
});

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Public Admission Enquiry submission
app.post('/api/enquiries', rateLimit(15, 60_000), (req, res) => {
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check the highlighted fields.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  // Silently accept honeypot traps without storing spam
  if (isHoneypotTriggered(parsed.data.website)) {
    res.status(201).json({
      ok: true,
      enquiry: { id: 'received', status: 'new' },
    });
    return;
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

// Admin auth status (never exposes secrets)
app.get('/api/admin/auth/status', (_req, res) => {
  res.json({
    setupRequired: isAdminSetupRequired(),
    envConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
  });
});

// One-time admin first-run claim (locks immediately once claimed or when ADMIN_PASSCODE is set)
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

  const token = signToken({ sub: 'admin', role: 'admin', exp: Date.now() + TOKEN_TTL_MS });
  res.status(201).json({ token, role: 'admin' });
});

app.post('/api/admin/auth/login', rateLimit(15, 60_000), (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Enter the admin password.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  let valid = false;
  if (envPasscode) {
    valid = safeEqualStrings(password, envPasscode);
  } else if (store.adminPasswordHash) {
    valid = verifyPassword(password, store.adminPasswordHash);
  } else {
    res.status(409).json({ error: 'Complete first-run admin setup first.' });
    return;
  }

  if (!valid) {
    res.status(401).json({ error: 'Incorrect admin password.' });
    return;
  }

  const token = signToken({ sub: 'admin', role: 'admin', exp: Date.now() + TOKEN_TTL_MS });
  res.json({ token, role: 'admin' });
});

// Protected Admin Overview
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  res.json({
    enquiries: store.enquiries,
    courses: store.courses,
    faculty: store.faculty,
    results: store.results,
    notices: store.notices,
    students: store.students.map((s) => s.student),
  });
});

// Admin Enquiry mutations
app.patch('/api/admin/enquiries/:id', requireAdmin, (req, res) => {
  const parsed = enquiryUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid enquiry update payload.' });
    return;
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
  res.json({ enquiry: target });
});

app.delete('/api/admin/enquiries/:id', requireAdmin, (req, res) => {
  const before = store.enquiries.length;
  store.enquiries = store.enquiries.filter((e) => e.id !== req.params.id);
  if (store.enquiries.length === before) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }
  saveStore(store);
  res.json({ ok: true });
});

// Admin Courses CRUD
app.post('/api/admin/courses', requireAdmin, (req, res) => {
  const parsed = courseCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check course details and try again.' });
    return;
  }
  const slug =
    parsed.data.program === 'NEET' ? 'neet' : parsed.data.program === 'JEE' ? 'jee' : 'foundation';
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

app.patch('/api/admin/courses/:id', requireAdmin, (req, res) => {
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
app.post('/api/admin/faculty', requireAdmin, (req, res) => {
  const parsed = facultyCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check faculty details and try again.' });
    return;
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

app.patch('/api/admin/faculty/:id', requireAdmin, (req, res) => {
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
app.post('/api/admin/results', requireAdmin, (req, res) => {
  const parsed = resultCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Check result details.',
    });
    return;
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

app.patch('/api/admin/results/:id', requireAdmin, (req, res) => {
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
app.post('/api/admin/notices', requireAdmin, (req, res) => {
  const parsed = noticeCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check notice title and body.' });
    return;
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

app.patch('/api/admin/notices/:id', requireAdmin, (req, res) => {
  const target = store.notices.find((n) => n.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Notice not found.' });
    return;
  }
  if (typeof req.body?.isPublished === 'boolean') target.isPublished = req.body.isPublished;
  saveStore(store);
  res.json({ notice: target });
});

// Admin Student Account Provisioning + Attendance + Test Scores
app.post('/api/admin/students', requireAdmin, (req, res) => {
  const parsed = studentCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Check student account fields.',
    });
    return;
  }
  const duplicate = store.students.find(
    (s) => s.student.admissionNumber === parsed.data.admissionNumber,
  );
  if (duplicate) {
    res.status(409).json({ error: 'That admission number is already registered.' });
    return;
  }

  const student: StudentRecord = {
    id: `stu-${crypto.randomUUID().slice(0, 8)}`,
    admissionNumber: parsed.data.admissionNumber,
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    program: parsed.data.program,
    batchName: parsed.data.batchName,
    currentClass: parsed.data.currentClass,
    guardianName: parsed.data.guardianName,
    enrollmentStatus: 'active',
    preferredCallbackTime: 'Evening (4 PM – 7 PM)',
    createdAt: new Date().toISOString(),
  };

  store.students.unshift({
    student,
    passwordHash: hashPassword(parsed.data.password),
  });
  saveStore(store);
  res.status(201).json({ student });
});

app.post('/api/admin/attendance', requireAdmin, (req, res) => {
  const parsed = attendanceCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check attendance fields.' });
    return;
  }
  const studentExists = store.students.some((s) => s.student.id === parsed.data.studentId);
  if (!studentExists) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const record: AttendanceRecord = {
    id: `att-${crypto.randomUUID().slice(0, 8)}`,
    studentId: parsed.data.studentId,
    classDate: parsed.data.classDate,
    subject: parsed.data.subject,
    status: parsed.data.status,
  };
  store.attendance.unshift(record);
  saveStore(store);
  res.status(201).json({ record });
});

app.post('/api/admin/test-scores', requireAdmin, (req, res) => {
  const parsed = testScoreCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check test result fields.' });
    return;
  }
  const studentExists = store.students.some((s) => s.student.id === parsed.data.studentId);
  if (!studentExists) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const score: TestScore = {
    id: `tst-${crypto.randomUUID().slice(0, 8)}`,
    studentId: parsed.data.studentId,
    title: parsed.data.title,
    testDate: parsed.data.testDate,
    marksObtained: parsed.data.marksObtained,
    maximumMarks: parsed.data.maximumMarks,
    breakdown: {},
    remarks: parsed.data.remarks,
  };
  store.testResults.unshift(score);
  saveStore(store);
  res.status(201).json({ score });
});

// Student Read-Only Illustrative Preview (no private student data exposed)
app.get('/api/student/demo', (_req, res) => {
  res.json({
    isDemo: true,
    student: DEMO_STUDENT,
    attendance: DEMO_ATTENDANCE,
    testResults: DEMO_TEST_RESULTS,
    assignments: DEMO_ASSIGNMENTS,
    notices: store.notices.filter((n) => n.isPublished && (n.audience === 'all' || n.audience === 'students')),
  });
});

// Student Login (verified with scrypt)
app.post('/api/student/auth/login', rateLimit(15, 60_000), (req, res) => {
  const admissionNumber =
    typeof req.body?.admissionNumber === 'string'
      ? req.body.admissionNumber.trim().toUpperCase()
      : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!admissionNumber || !password) {
    res.status(400).json({ error: 'Enter your admission number and password.' });
    return;
  }
  const account = store.students.find((s) => s.student.admissionNumber === admissionNumber);
  if (!account || !verifyPassword(password, account.passwordHash)) {
    res.status(401).json({ error: 'Invalid admission number or password.' });
    return;
  }
  const token = signToken({ sub: account.student.id, role: 'student', exp: Date.now() + TOKEN_TTL_MS });
  res.json({ token, role: 'student' });
});

// Protected Student Portal (strictly scoped to authenticated studentId)
app.get('/api/student/me', requireStudent, (req, res) => {
  const studentId = (req as Request & { studentId: string }).studentId;
  const account = store.students.find((s) => s.student.id === studentId);
  if (!account) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }
  res.json({
    isDemo: false,
    student: account.student,
    attendance: store.attendance.filter((a) => a.studentId === studentId),
    testResults: store.testResults.filter((t) => t.studentId === studentId),
    assignments: store.assignments.filter((a) => a.program === account.student.program),
    notices: store.notices.filter((n) => n.isPublished && (n.audience === 'all' || n.audience === 'students')),
  });
});

app.patch('/api/student/me', requireStudent, (req, res) => {
  const studentId = (req as Request & { studentId: string }).studentId;
  const parsed = studentProfileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check profile inputs.' });
    return;
  }
  const account = store.students.find((s) => s.student.id === studentId);
  if (!account) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }
  account.student.phone = parsed.data.phone;
  account.student.preferredCallbackTime = parsed.data.preferredCallbackTime;
  saveStore(store);
  res.json({ student: account.student });
});

// Mount Vite in dev or serve dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SAHAR INSTITUTE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
