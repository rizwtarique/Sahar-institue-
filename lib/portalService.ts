import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildPortalCookie,
  buildClearPortalCookie,
  createServiceSupabase,
  extractRoleAuthToken,
  isCsrfSafeForCookieMutation,
  isHttpsRequest,
  isSupabaseAuthConfigured,
  resolveActorProfileId,
  revokeSession,
  signPortalToken,
  verifyCurrentPasswordAndReset,
  verifyPortalToken,
  verifySupabasePortalCredentials,
  type AdminSessionPayload,
  type PortalSessionPayload,
} from './serverAuth.js';
import {
  checkRateLimit,
  createCaptchaChallenge,
  getClientIp,
  RATE_LIMITS,
  setRateLimitHeaders,
  verifyCaptchaChallenge,
} from './security.js';
import {
  adminUpdateUserSchema,
  changePasswordSchema,
  generateFacultyCode,
  generateStudentRegistrationCode,
  normalizeCodeIdentifier,
  portalLoginSchema,
  provisionUserSchema,
} from '../src/lib/portalValidation.js';
import type {
  ClassSessionRecord,
  FacultyBatchSummary,
  FacultyStudentRosterRow,
  ManagedUserRecord,
  PortalRole,
  ScopedNoticeRecord,
  StudentBatchSummary,
  StudentSubjectMentor,
} from '../src/lib/portalTypes.js';
import {
  getIsoWeekday,
  normalizeTimeHHMM,
  sortClassSessions,
} from '../src/lib/academicValidation.js';
import {
  getFacultyAttendanceSheet,
  getFacultyTodayMarkedSessionsCount,
  getStudentAttendanceHistory,
  getStudentAttendanceStatsQuick,
  saveFacultyAttendance,
} from './attendanceService.js';
import {
  createFacultyStudyMaterial,
  deleteFacultyStudyMaterial,
  getFacultyStudyMaterials,
  getStudentBatchMaterials,
  updateFacultyStudyMaterial,
} from './materialsService.js';
import {
  createFacultyAssignment,
  deleteFacultyAssignment,
  evaluateSubmissionRecord,
  getFacultyAssignmentsWorkspace,
  getSignedSubmissionFile,
  getStudentAssignments,
  submitStudentAssignment,
  updateFacultyAssignment,
} from './assignmentsService.js';
import {
  createExaminationRecord,
  deleteExamQuestionRecord,
  deleteExamTemplateRecord,
  deleteExaminationRecord,
  getFacultyExamsWorkspace,
  getFacultyMarksWorkspace,
  getStudentExamReview,
  getStudentResultsWorkspace,
  getStudentTestsWorkspace,
  saveExamQuestionsRecord,
  saveExamTemplateRecord,
  saveFacultyStudentMarks,
  saveStudentCbtAnswer,
  startOrResumeStudentCbt,
  submitStudentCbtAttempt,
  updateExaminationRecord,
} from './examsService.js';
import {
  downloadStudentReportCardPdf,
  getStudentReportCardsWorkspace,
} from './reportCardsService.js';
import { getStudentFeesWorkspace } from './feesService.js';

export interface PortalReqLike {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface PortalResLike {
  status: (code: number) => PortalResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
  send?: (body: unknown) => void;
  end?: (chunk?: unknown) => void;
  headersSent?: boolean;
}

function getBody(req: PortalReqLike): Record<string, unknown> {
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

function parsePortalRoute(req: PortalReqLike, expectedRole: 'student' | 'faculty'): string {
  const qRoute = req.query?.route;
  if (typeof qRoute === 'string' && qRoute.trim()) {
    return qRoute.replace(/^\/+|\/+$/g, '');
  }
  if (Array.isArray(qRoute) && qRoute.length > 0) {
    return qRoute.join('/').replace(/^\/+|\/+$/g, '');
  }
  const pathOnly = (req.url || '').split('?')[0];
  const prefix = new RegExp(`^/api/${expectedRole}/?`);
  return pathOnly.replace(prefix, '').replace(/\/+$/, '');
}

function getQueryParam(req: PortalReqLike, key: string): string {
  const qVal = req.query?.[key];
  if (typeof qVal === 'string') return qVal.trim();
  if (Array.isArray(qVal) && typeof qVal[0] === 'string') return qVal[0].trim();
  const queryPart = (req.url || '').split('?')[1] || '';
  return new URLSearchParams(queryPart).get(key)?.trim() || '';
}

function mapClassSessionsRows(params: {
  rows: Array<Record<string, unknown>>;
  batchMap: Map<string, { name: string; roomDefault: string }>;
  subjectMap: Map<string, string>;
  facultyMap: Map<string, { displayName: string; designation: string }>;
  roomMap: Map<string, string>;
}): ClassSessionRecord[] {
  return sortClassSessions(
    params.rows
      .filter((r) => r.is_active !== false)
      .map((r) => {
        const batchId = String(r.batch_id);
        const batch = params.batchMap.get(batchId);
        const subjectId = String(r.subject_id);
        const facultyId = String(r.faculty_id);
        const classroomId = r.classroom_id ? String(r.classroom_id) : null;
        return {
          id: String(r.id),
          batchId,
          batchName: batch?.name || 'Batch',
          subjectId,
          subjectName: params.subjectMap.get(subjectId) || 'Subject',
          facultyId,
          facultyName: params.facultyMap.get(facultyId)?.displayName || 'Faculty',
          classroomId,
          roomName:
            (classroomId ? params.roomMap.get(classroomId) : '') ||
            batch?.roomDefault ||
            'Classroom',
          dayOfWeek: Number(r.day_of_week || 1),
          startTime: normalizeTimeHHMM(String(r.start_time || '09:00')),
          endTime: normalizeTimeHHMM(String(r.end_time || '10:30')),
          topicNote: String(r.topic_note || ''),
          isActive: r.is_active !== false,
        };
      }),
  );
}

async function buildStudentAcademicContext(supabase: SupabaseClient, profileId: string) {
  const studentRes = await supabase
    .from('students')
    .select('id, admission_number, enrollment_status, created_at, batch_id, program, current_class, guardian_name, admission_date')
    .eq('profile_id', profileId)
    .maybeSingle();

  const st = (studentRes.data || {}) as Record<string, unknown>;
  const studentId = st.id ? String(st.id) : '';
  const legacyBatchId = st.batch_id ? String(st.batch_id) : null;

  const enrollRes = studentId
    ? await supabase
        .from('batch_students')
        .select('batch_id, joined_at, status')
        .eq('student_id', studentId)
        .eq('status', 'active')
    : { data: [], error: null };

  const migrationPending = Boolean(enrollRes.error && enrollRes.error.code === '42P01');
  const activeEnrollments = (enrollRes.error ? [] : (enrollRes.data as Array<Record<string, unknown>>) || []);
  const batchIds = Array.from(
    new Set([
      ...activeEnrollments.map((e) => String(e.batch_id)),
      ...(legacyBatchId ? [legacyBatchId] : []),
    ]),
  );

  const [batchesRes, coursesRes, sessionsRes, assignRes, subjectsRes, facultyRes, roomsRes, classSessionsRes, noticesRes] =
    await Promise.all([
      batchIds.length > 0
        ? supabase.from('batches').select('*').in('id', batchIds)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('courses').select('id, name, program'),
      supabase.from('academic_sessions').select('id, name'),
      batchIds.length > 0
        ? supabase.from('faculty_assignments').select('*').in('batch_id', batchIds)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('subjects').select('id, name, code, course_id'),
      supabase.from('faculty').select('id, display_name, designation'),
      supabase.from('classrooms').select('id, room_name'),
      batchIds.length > 0
        ? supabase.from('class_sessions').select('*').in('batch_id', batchIds).eq('is_active', true)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('notices')
        .select('*')
        .eq('is_published', true)
        .order('published_at', { ascending: false })
        .limit(40),
    ]);

  const timetablePending = Boolean(classSessionsRes.error && classSessionsRes.error.code === '42P01');
  const courseMap = new Map(
    ((coursesRes.error ? [] : coursesRes.data) || []).map((c: Record<string, unknown>) => [
      String(c.id),
      { name: String(c.name || ''), program: String(c.program || 'JEE') },
    ]),
  );
  const sessionMap = new Map(
    ((sessionsRes.error ? [] : sessionsRes.data) || []).map((s: Record<string, unknown>) => [
      String(s.id),
      String(s.name || ''),
    ]),
  );
  const subjectMap = new Map(
    ((subjectsRes.error ? [] : subjectsRes.data) || []).map((s: Record<string, unknown>) => [
      String(s.id),
      String(s.name || ''),
    ]),
  );
  const facultyMap = new Map(
    ((facultyRes.error ? [] : facultyRes.data) || []).map((f: Record<string, unknown>) => [
      String(f.id),
      { displayName: String(f.display_name || ''), designation: String(f.designation || '') },
    ]),
  );
  const roomMap = new Map(
    ((roomsRes.error ? [] : roomsRes.data) || []).map((r: Record<string, unknown>) => [
      String(r.id),
      String(r.room_name || ''),
    ]),
  );

  const joinedMap = new Map(
    activeEnrollments.map((e) => [String(e.batch_id), String(e.joined_at || '')]),
  );

  const batchMap = new Map<string, { name: string; roomDefault: string }>();
  const batches: StudentBatchSummary[] = (
    (batchesRes.error ? [] : batchesRes.data) || []
  ).map((b: Record<string, unknown>) => {
    const id = String(b.id);
    const name = String(b.name || 'Batch');
    const roomDefault = String(b.room_default || '');
    batchMap.set(id, { name, roomDefault });
    const course = courseMap.get(String(b.course_id));
    const sessId = b.session_id ? String(b.session_id) : null;
    return {
      id,
      name,
      batchCode: String(b.batch_code || ''),
      courseName: course?.name || 'Program',
      program: course?.program || String(st.program || 'JEE'),
      sessionName: sessId ? sessionMap.get(sessId) || null : null,
      schedule: String(b.schedule || ''),
      roomDefault,
      joinedAt: joinedMap.get(id) || String(st.admission_date || ''),
    };
  });

  const mentors: StudentSubjectMentor[] = (
    (assignRes.error ? [] : assignRes.data) || []
  ).map((a: Record<string, unknown>) => {
    const f = facultyMap.get(String(a.faculty_id));
    const b = batchMap.get(String(a.batch_id));
    return {
      subjectId: String(a.subject_id),
      subjectName: subjectMap.get(String(a.subject_id)) || 'Subject',
      facultyId: String(a.faculty_id),
      facultyName: f?.displayName || 'Faculty Mentor',
      designation: f?.designation || '',
      batchName: b?.name || 'Batch',
    };
  });

  const sessions = mapClassSessionsRows({
    rows: (classSessionsRes.error ? [] : (classSessionsRes.data as Array<Record<string, unknown>>) || []),
    batchMap,
    subjectMap,
    facultyMap,
    roomMap,
  });

  const batchIdSet = new Set(batchIds);
  const notices: ScopedNoticeRecord[] = (
    (noticesRes.error ? [] : (noticesRes.data as Array<Record<string, unknown>>) || [])
  )
    .filter((n) => {
      const bId = n.batch_id ? String(n.batch_id) : null;
      if (bId) return batchIdSet.has(bId);
      return n.audience === 'all' || n.audience === 'students';
    })
    .map((n) => {
      const bId = n.batch_id ? String(n.batch_id) : null;
      return {
        id: String(n.id),
        title: String(n.title ?? ''),
        body: String(n.body ?? ''),
        audience: (n.audience === 'students' ? 'students' : 'all'),
        batchId: bId,
        batchName: bId ? batchMap.get(bId)?.name || 'Batch Notice' : null,
        priority: (n.priority === 'important' || n.priority === 'urgent' ? n.priority : 'normal'),
        publishedAt: String(n.published_at ?? n.created_at ?? ''),
        isPublished: Boolean(n.is_published),
      };
    });

  const primaryBatch = batches[0] || null;
  const todayDow = getIsoWeekday();
  const todaySessions = sessions.filter((s) => s.dayOfWeek === todayDow);

  return {
    student: {
      id: studentId || profileId,
      admissionNumber: String(st.admission_number || 'PENDING'),
      program: (st.program === 'NEET' || st.program === 'FOUNDATION' ? st.program : 'JEE') as 'JEE' | 'NEET' | 'FOUNDATION',
      currentClass: String(st.current_class || ''),
      guardianName: String(st.guardian_name || ''),
      enrollmentStatus: (
        st.enrollment_status === 'paused' || st.enrollment_status === 'completed'
          ? st.enrollment_status
          : 'active'
      ) as 'active' | 'paused' | 'completed',
      admissionDate: String(st.admission_date || String(st.created_at || '').slice(0, 10)),
      batchName: primaryBatch?.name || null,
      courseName: primaryBatch?.courseName || null,
      sessionName: primaryBatch?.sessionName || null,
    },
    batches,
    mentors,
    sessions,
    todaySessions,
    notices,
    migrationPending: migrationPending || timetablePending,
  };
}

async function buildFacultyAcademicContext(supabase: SupabaseClient, profileId: string) {
  const facRes = await supabase
    .from('faculty')
    .select('id, display_name, faculty_code, subject, designation, is_portal_active')
    .eq('profile_id', profileId)
    .maybeSingle();

  const fac = facRes.data as Record<string, unknown> | null;
  const facultyId = fac?.id ? String(fac.id) : '';

  const assignRes = facultyId
    ? await supabase.from('faculty_assignments').select('*').eq('faculty_id', facultyId)
    : { data: [], error: null };

  const migrationPending = Boolean(assignRes.error && assignRes.error.code === '42P01');
  const assignments = (assignRes.error ? [] : (assignRes.data as Array<Record<string, unknown>>) || []);
  const assignedBatchIds = Array.from(new Set(assignments.map((a) => String(a.batch_id))));

  const [batchesRes, coursesRes, sessionsRes, subjectsRes, enrollRes, roomsRes, classSessionsRes, noticesRes] =
    await Promise.all([
      assignedBatchIds.length > 0
        ? supabase.from('batches').select('*').in('id', assignedBatchIds)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('courses').select('id, name, program'),
      supabase.from('academic_sessions').select('id, name'),
      supabase.from('subjects').select('id, name'),
      assignedBatchIds.length > 0
        ? supabase
            .from('batch_students')
            .select('student_id, batch_id, joined_at, status')
            .in('batch_id', assignedBatchIds)
            .eq('status', 'active')
        : Promise.resolve({ data: [], error: null }),
      supabase.from('classrooms').select('id, room_name'),
      facultyId
        ? supabase.from('class_sessions').select('*').eq('faculty_id', facultyId).eq('is_active', true)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('notices')
        .select('*')
        .eq('is_published', true)
        .order('published_at', { ascending: false })
        .limit(40),
    ]);

  const timetablePending = Boolean(classSessionsRes.error && classSessionsRes.error.code === '42P01');
  const courseMap = new Map(
    ((coursesRes.error ? [] : coursesRes.data) || []).map((c: Record<string, unknown>) => [
      String(c.id),
      { name: String(c.name || ''), program: String(c.program || 'JEE') },
    ]),
  );
  const sessionMap = new Map(
    ((sessionsRes.error ? [] : sessionsRes.data) || []).map((s: Record<string, unknown>) => [
      String(s.id),
      String(s.name || ''),
    ]),
  );
  const subjectMap = new Map(
    ((subjectsRes.error ? [] : subjectsRes.data) || []).map((s: Record<string, unknown>) => [
      String(s.id),
      String(s.name || ''),
    ]),
  );
  const roomMap = new Map(
    ((roomsRes.error ? [] : roomsRes.data) || []).map((r: Record<string, unknown>) => [
      String(r.id),
      String(r.room_name || ''),
    ]),
  );

  const activeEnrolls = (enrollRes.error ? [] : (enrollRes.data as Array<Record<string, unknown>>) || []);
  const studentIds = Array.from(new Set(activeEnrolls.map((e) => String(e.student_id))));

  const studentsRes =
    studentIds.length > 0
      ? await supabase
          .from('students')
          .select('id, admission_number, program, current_class, enrollment_status, profiles(full_name)')
          .in('id', studentIds)
      : { data: [], error: null };

  const studentMap = new Map(
    ((studentsRes.error ? [] : (studentsRes.data as Array<Record<string, unknown>>) || [])).map((st) => {
      const pRel = st.profiles as { full_name?: string } | null | undefined;
      return [
        String(st.id),
        {
          id: String(st.id),
          admissionNumber: String(st.admission_number || ''),
          fullName: String(pRel?.full_name || 'Student'),
          program: String(st.program || 'JEE'),
          currentClass: String(st.current_class || ''),
          enrollmentStatus: (
            st.enrollment_status === 'paused' || st.enrollment_status === 'completed'
              ? st.enrollment_status
              : 'active'
          ) as 'active' | 'paused' | 'completed',
        },
      ];
    }),
  );

  const batchMap = new Map<string, { name: string; roomDefault: string }>();
  const batchRawMap = new Map<string, Record<string, unknown>>();
  for (const b of ((batchesRes.error ? [] : batchesRes.data) || []) as Array<Record<string, unknown>>) {
    const id = String(b.id);
    batchRawMap.set(id, b);
    batchMap.set(id, { name: String(b.name || 'Batch'), roomDefault: String(b.room_default || '') });
  }

  const subjectsByBatch = new Map<string, Array<{ id: string; name: string }>>();
  for (const a of assignments) {
    const bId = String(a.batch_id);
    const sId = String(a.subject_id);
    const list = subjectsByBatch.get(bId) || [];
    if (!list.some((x) => x.id === sId)) {
      list.push({ id: sId, name: subjectMap.get(sId) || 'Subject' });
    }
    subjectsByBatch.set(bId, list);
  }

  const studentsByBatchCount = new Map<string, number>();
  const roster: FacultyStudentRosterRow[] = [];
  for (const e of activeEnrolls) {
    const bId = String(e.batch_id);
    const st = studentMap.get(String(e.student_id));
    studentsByBatchCount.set(bId, (studentsByBatchCount.get(bId) || 0) + 1);
    if (st) {
      roster.push({
        ...st,
        batchId: bId,
        batchName: batchMap.get(bId)?.name || 'Batch',
        joinedAt: String(e.joined_at || ''),
      });
    }
  }

  const assignedBatches: FacultyBatchSummary[] = assignedBatchIds.map((bId) => {
    const b = batchRawMap.get(bId) || {};
    const course = courseMap.get(String(b.course_id || ''));
    const sessId = b.session_id ? String(b.session_id) : null;
    return {
      batchId: bId,
      batchName: String(b.name || 'Batch'),
      batchCode: String(b.batch_code || ''),
      courseName: course?.name || 'Course',
      program: course?.program || 'JEE',
      sessionName: sessId ? sessionMap.get(sessId) || null : null,
      schedule: String(b.schedule || ''),
      roomDefault: String(b.room_default || ''),
      subjects: subjectsByBatch.get(bId) || [],
      studentCount: studentsByBatchCount.get(bId) || 0,
    };
  });

  const facultySelfMap = new Map<string, { displayName: string; designation: string }>();
  if (fac) {
    facultySelfMap.set(facultyId, {
      displayName: String(fac.display_name || ''),
      designation: String(fac.designation || ''),
    });
  }

  const sessions = mapClassSessionsRows({
    rows: (classSessionsRes.error ? [] : (classSessionsRes.data as Array<Record<string, unknown>>) || []),
    batchMap,
    subjectMap,
    facultyMap: facultySelfMap,
    roomMap,
  });

  const assignedBatchSet = new Set(assignedBatchIds);
  const notices: ScopedNoticeRecord[] = (
    (noticesRes.error ? [] : (noticesRes.data as Array<Record<string, unknown>>) || [])
  )
    .filter((n) => {
      const bId = n.batch_id ? String(n.batch_id) : null;
      if (bId) return assignedBatchSet.has(bId);
      return n.audience === 'all' || n.audience === 'faculty';
    })
    .map((n) => {
      const bId = n.batch_id ? String(n.batch_id) : null;
      return {
        id: String(n.id),
        title: String(n.title ?? ''),
        body: String(n.body ?? ''),
        audience: (n.audience === 'faculty' ? 'faculty' : 'all'),
        batchId: bId,
        batchName: bId ? batchMap.get(bId)?.name || 'Batch Notice' : null,
        priority: (n.priority === 'important' || n.priority === 'urgent' ? n.priority : 'normal'),
        publishedAt: String(n.published_at ?? n.created_at ?? ''),
        isPublished: Boolean(n.is_published),
      };
    });

  const todayDow = getIsoWeekday();
  const todaySessions = sessions.filter((s) => s.dayOfWeek === todayDow);

  return {
    faculty: fac
      ? {
          id: facultyId,
          displayName: String(fac.display_name || ''),
          facultyCode: String(fac.faculty_code || ''),
          subject: String(fac.subject || ''),
          designation: String(fac.designation || ''),
          isPortalActive: fac.is_portal_active !== false,
        }
      : null,
    assignedBatches,
    assignedBatchIds,
    roster,
    sessions,
    todaySessions,
    notices,
    migrationPending: migrationPending || timetablePending,
  };
}

async function writePortalAuditLog(
  supabase: SupabaseClient | null,
  params: {
    actorId: string | null;
    actorRole: PortalRole | 'system';
    action: string;
    entityType: string;
    entityId: string | null;
    summary: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('audit_logs').insert({
      actor_id: params.actorId,
      actor_role: params.actorRole,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId,
      summary: params.summary,
      metadata: params.metadata || {},
    });
  } catch {
    // Non-fatal if audit_logs schema does not yet support faculty/student actor_role
  }
}

/**
 * Handles Faculty sign-in submitted via /api/admin/auth/login (with loginAs: 'faculty')
 * or /api/faculty/auth/login. Enforces CAPTCHA + server-side role verification.
 */
export async function executePortalLogin(params: {
  body: Record<string, unknown>;
  expectedRole: 'student' | 'faculty';
  secureCookie: boolean;
  viaAdminPortal?: boolean;
}): Promise<
  | {
      ok: true;
      cookieHeader: string;
      payload: {
        token: string;
        role: 'student' | 'faculty';
        userId: string;
        email: string;
        fullName: string;
        mustChangePassword: boolean;
        provider: 'supabase';
      };
    }
  | { ok: false; status: number; body: { error: string; code?: string } }
> {
  const captchaCheck = verifyCaptchaChallenge(params.body.captchaToken, params.body.captchaAnswer);
  if (!captchaCheck.ok) {
    return { ok: false, status: 400, body: { error: captchaCheck.error, code: 'CAPTCHA_FAILED' } };
  }

  const parsed = portalLoginSchema.safeParse(params.body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Enter your email and password.' },
    };
  }

  const authCheck = await verifySupabasePortalCredentials(
    parsed.data.email,
    parsed.data.password,
    params.expectedRole,
  );
  if (!authCheck.ok) {
    return { ok: false, status: authCheck.status, body: { error: authCheck.error } };
  }

  const { token } = signPortalToken({
    sub: authCheck.userId,
    role: params.expectedRole,
    email: authCheck.email,
    fullName: authCheck.fullName,
    mustChangePassword: authCheck.mustChangePassword,
    provider: 'supabase',
  });

  const supabase = createServiceSupabase();
  await writePortalAuditLog(supabase, {
    actorId: authCheck.userId,
    actorRole: params.expectedRole,
    action: `${params.expectedRole}.login`,
    entityType: 'auth',
    entityId: authCheck.userId,
    summary: `${params.expectedRole} signed in${params.viaAdminPortal ? ' via /admin/login' : ''}`,
    metadata: { email: authCheck.email },
  });

  return {
    ok: true,
    cookieHeader: buildPortalCookie(params.expectedRole, token, params.secureCookie),
    payload: {
      token,
      role: params.expectedRole,
      userId: authCheck.userId,
      email: authCheck.email,
      fullName: authCheck.fullName,
      mustChangePassword: authCheck.mustChangePassword,
      provider: 'supabase',
    },
  };
}

/**
 * Shared handler for /api/student/* and /api/faculty/* (Express + Vercel Serverless parity).
 */
export async function handlePortalEndpoint(
  req: PortalReqLike,
  res: PortalResLike,
  expectedRole: 'student' | 'faculty',
): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  try {
    const headers = req.headers || {};
    const method = (req.method || 'GET').toUpperCase();
    const route = parsePortalRoute(req, expectedRole);
    const clientIp = getClientIp(headers);
    const secureCookie = isHttpsRequest(headers);

    const ratePolicy =
      route === 'auth/captcha'
        ? RATE_LIMITS.portalCaptcha
        : route === 'auth/login' && method === 'POST'
          ? RATE_LIMITS.portalLogin
          : route.startsWith('auth/')
            ? RATE_LIMITS.portalAuthMeta
            : method === 'GET' || method === 'HEAD'
              ? RATE_LIMITS.portalRead
              : RATE_LIMITS.portalWrite;

    const rl = checkRateLimit(ratePolicy, clientIp);
    setRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({
        error: ratePolicy.message || 'Too many requests. Please try again later.',
      });
      return;
    }

    if (method === 'GET' && route === 'auth/captcha') {
      res.status(200).json(createCaptchaChallenge());
      return;
    }

    if (method === 'GET' && route === 'auth/status') {
      const { token: probeToken } = extractRoleAuthToken(headers, expectedRole);
      const probeSession: PortalSessionPayload | null = verifyPortalToken(probeToken, [expectedRole]);
      res.status(200).json({
        supabaseAuthEnabled: isSupabaseAuthConfigured(),
        role: expectedRole,
        authenticated: Boolean(probeSession),
      });
      return;
    }

    if (method === 'POST' && route === 'auth/login') {
      const result = await executePortalLogin({
        body: getBody(req),
        expectedRole,
        secureCookie,
      });
      if (!result.ok) {
        res.status(result.status).json(result.body);
        return;
      }
      res.setHeader('Set-Cookie', result.cookieHeader);
      res.status(200).json(result.payload);
      return;
    }

    const { token, source } = extractRoleAuthToken(headers, expectedRole);
    const session: PortalSessionPayload | null = verifyPortalToken(token, [expectedRole]);

    if (method === 'POST' && route === 'auth/logout') {
      if (session && source === 'cookie' && !isCsrfSafeForCookieMutation(method, headers)) {
        res.status(403).json({ error: 'Cross-origin request blocked.' });
        return;
      }
      if (session) {
        revokeSession(session.jti, session.exp);
        const sb = createServiceSupabase();
        await writePortalAuditLog(sb, {
          actorId: session.sub,
          actorRole: expectedRole,
          action: `${expectedRole}.logout`,
          entityType: 'auth',
          entityId: session.sub,
          summary: `${expectedRole} signed out`,
        });
      }
      res.setHeader('Set-Cookie', buildClearPortalCookie(expectedRole, secureCookie));
      res.status(200).json({ ok: true });
      return;
    }

    if (!session) {
      res.status(401).json({ error: `${expectedRole === 'faculty' ? 'Faculty' : 'Student'} authentication required.` });
      return;
    }

    if (source === 'cookie' && !isCsrfSafeForCookieMutation(method, headers)) {
      res.status(403).json({ error: 'Cross-origin state-changing request blocked.' });
      return;
    }

    const supabase = createServiceSupabase();
    if (!supabase) {
      res.status(503).json({ error: 'Database storage is not configured on this server.' });
      return;
    }

    // Read fresh authoritative profile state so deactivations and password resets apply immediately
    let profileRes = await supabase
      .from('profiles')
      .select('id, full_name, email, phone, role, is_active, must_change_password')
      .eq('id', session.sub)
      .maybeSingle();

    if (profileRes.error?.code === '42703') {
      profileRes = await supabase
        .from('profiles')
        .select('id, full_name, phone, role')
        .eq('id', session.sub)
        .maybeSingle() as typeof profileRes;
    }

    const profileRow = profileRes.data as Record<string, unknown> | null;
    if (!profileRow || String(profileRow.role) !== expectedRole) {
      res.status(403).json({ error: 'Your account does not have permission for this portal.' });
      return;
    }
    if (profileRow.is_active === false) {
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }

    const mustChangePassword = Boolean(profileRow.must_change_password);
    const fullName = String(profileRow.full_name || session.fullName || session.email);
    const email = String(profileRow.email || session.email);
    const phone = String(profileRow.phone || '');

    if (method === 'GET' && route === 'auth/me') {
      res.status(200).json({
        authenticated: true,
        role: expectedRole,
        userId: session.sub,
        email,
        fullName,
        mustChangePassword,
        provider: session.provider,
      });
      return;
    }

    if (method === 'POST' && route === 'auth/change-password') {
      const parsed = changePasswordSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Check password requirements and try again.',
        });
        return;
      }

      const resetRes = await verifyCurrentPasswordAndReset({
        userId: session.sub,
        email,
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      });
      if (!resetRes.ok) {
        res.status(resetRes.status).json({ error: resetRes.error });
        return;
      }

      revokeSession(session.jti, session.exp);
      const { token: freshToken } = signPortalToken({
        sub: session.sub,
        role: expectedRole,
        email,
        fullName,
        mustChangePassword: false,
        provider: 'supabase',
      });

      await writePortalAuditLog(supabase, {
        actorId: session.sub,
        actorRole: expectedRole,
        action: `${expectedRole}.password_changed`,
        entityType: 'profile',
        entityId: session.sub,
        summary: `${expectedRole} updated portal password`,
      });

      res.setHeader('Set-Cookie', buildPortalCookie(expectedRole, freshToken, secureCookie));
      res.status(200).json({
        ok: true,
        token: freshToken,
        mustChangePassword: false,
      });
      return;
    }

    if (mustChangePassword) {
      res.status(403).json({
        error: 'You must change your temporary password before accessing the portal.',
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
      return;
    }

    // Student Portal Phase 2–6 Endpoints
    if (expectedRole === 'student') {
      if (
        method === 'GET' &&
        (route === 'overview' ||
          route === 'classes' ||
          route === 'notices' ||
          route === 'attendance' ||
          route === 'materials' ||
          route === 'assignments')
      ) {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        if (route === 'overview') {
          const attStats = await getStudentAttendanceStatsQuick(supabase, ctx.student.id);
          res.status(200).json({
            profile: {
              id: session.sub,
              fullName,
              email,
              phone,
              mustChangePassword,
            },
            student: ctx.student,
            batches: ctx.batches,
            mentors: ctx.mentors,
            todaySessions: ctx.todaySessions,
            weeklyClassesCount: ctx.sessions.length,
            attendanceSummary: attStats
              ? {
                  total: attStats.total,
                  present: attStats.present,
                  absent: attStats.absent,
                  late: attStats.late,
                  excused: attStats.excused,
                  percentage: attStats.percentage,
                }
              : undefined,
            notices: ctx.notices,
            migrationPending: ctx.migrationPending,
          });
          return;
        }
        if (route === 'classes') {
          res.status(200).json({
            batches: ctx.batches,
            mentors: ctx.mentors,
            sessions: ctx.sessions,
            todayWeekday: getIsoWeekday(),
            migrationPending: ctx.migrationPending,
          });
          return;
        }
        if (route === 'attendance') {
          const monthFilter = getQueryParam(req, 'month');
          const result = await getStudentAttendanceHistory({
            supabase,
            studentId: ctx.student.id,
            monthFilter: monthFilter || undefined,
          });
          res.status(200).json({
            ...result,
            migrationPending: Boolean(ctx.migrationPending || result.migrationPending),
          });
          return;
        }
        if (route === 'materials') {
          const result = await getStudentBatchMaterials({
            supabase,
            batchIds: ctx.batches.map((b) => b.id),
          });
          res.status(200).json({
            batches: ctx.batches,
            materials: result.materials,
            migrationPending: Boolean(ctx.migrationPending || result.migrationPending),
          });
          return;
        }
        if (route === 'assignments') {
          const result = await getStudentAssignments({
            supabase,
            studentId: ctx.student.id,
            batchIds: ctx.batches.map((b) => b.id),
          });
          res.status(200).json({
            batches: ctx.batches,
            assignments: result.assignments,
            migrationPending: Boolean(ctx.migrationPending || result.migrationPending),
          });
          return;
        }
        res.status(200).json({ notices: ctx.notices });
        return;
      }

      const subFileMatch = method === 'GET' ? /^assignments\/submissions\/([^/]+)\/file$/.exec(route) : null;
      if (subFileMatch) {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const signed = await getSignedSubmissionFile({
          supabase,
          submissionId: subFileMatch[1],
          actorRole: 'student',
          studentId: ctx.student.id,
        });
        if (!signed.ok) {
          res.status(signed.status).json({ error: signed.error });
          return;
        }
        res.status(200).json({ signedUrl: signed.signedUrl, filename: signed.filename });
        return;
      }

      if (method === 'POST' && route === 'assignments/submit') {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const submitted = await submitStudentAssignment({
          supabase,
          profileId: session.sub,
          studentId: ctx.student.id,
          batchIds: ctx.batches.map((b) => b.id),
          body: getBody(req),
        });
        if (!submitted.ok) {
          res.status(submitted.status).json({ error: submitted.error });
          return;
        }
        res.status(200).json({
          ok: true,
          submissionId: submitted.submissionId,
          status: submitted.status,
        });
        return;
      }

      // Phase 7: Student Online CBT Tests & Results
      if (method === 'GET' && route === 'tests') {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const ws = await getStudentTestsWorkspace({
          supabase,
          studentId: ctx.student.id,
          batches: ctx.batches,
        });
        res.status(200).json({
          ...ws,
          migrationPending: Boolean(ctx.migrationPending || ws.migrationPending),
        });
        return;
      }

      if (method === 'GET' && route === 'results') {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const ws = await getStudentResultsWorkspace({
          supabase,
          studentId: ctx.student.id,
          batchIds: ctx.batches.map((b) => b.id),
        });
        res.status(200).json({
          ...ws,
          migrationPending: Boolean(ctx.migrationPending || ws.migrationPending),
        });
        return;
      }

      const startTestMatch = method === 'POST' ? /^tests\/([^/]+)\/start$/.exec(route) : null;
      if (startTestMatch) {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const started = await startOrResumeStudentCbt({
          supabase,
          profileId: session.sub,
          studentId: ctx.student.id,
          batchIds: ctx.batches.map((b) => b.id),
          examId: startTestMatch[1],
        });
        if (!started.ok) {
          res.status(started.status).json({ error: started.error });
          return;
        }
        res.status(200).json(started.data);
        return;
      }

      const answerTestMatch = method === 'POST' ? /^tests\/([^/]+)\/answer$/.exec(route) : null;
      if (answerTestMatch) {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const saved = await saveStudentCbtAnswer({
          supabase,
          profileId: session.sub,
          studentId: ctx.student.id,
          examId: answerTestMatch[1],
          body: getBody(req),
        });
        if (!saved.ok) {
          res.status(saved.status).json({ error: saved.error, expired: saved.expired });
          return;
        }
        res.status(200).json({ ok: true, remainingSeconds: saved.remainingSeconds });
        return;
      }

      const submitTestMatch = method === 'POST' ? /^tests\/([^/]+)\/submit$/.exec(route) : null;
      if (submitTestMatch) {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const submitted = await submitStudentCbtAttempt({
          supabase,
          profileId: session.sub,
          studentId: ctx.student.id,
          examId: submitTestMatch[1],
        });
        if (!submitted.ok) {
          res.status(submitted.status).json({ error: submitted.error });
          return;
        }
        res.status(200).json(submitted.review);
        return;
      }

      const reviewTestMatch = method === 'GET' ? /^tests\/([^/]+)\/review$/.exec(route) : null;
      if (reviewTestMatch) {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const review = await getStudentExamReview({
          supabase,
          studentId: ctx.student.id,
          examId: reviewTestMatch[1],
        });
        if (!review.ok) {
          res.status(review.status).json({ error: review.error });
          return;
        }
        res.status(200).json(review.review);
        return;
      }

      // Phase 8: Student Official QR Report Cards (read & download own active only)
      if (method === 'GET' && route === 'report-cards') {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const ws = await getStudentReportCardsWorkspace({
          supabase,
          studentId: ctx.student.id,
        });
        res.status(200).json({
          ...ws,
          migrationPending: Boolean(ctx.migrationPending || ws.migrationPending),
        });
        return;
      }

      const cardDownloadMatch = method === 'GET' ? /^report-cards\/([^/]+)\/download$/.exec(route) : null;
      if (cardDownloadMatch) {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const dl = await downloadStudentReportCardPdf({
          supabase,
          studentId: ctx.student.id,
          reportCardId: cardDownloadMatch[1],
        });
        if (!dl.ok) {
          res.status(dl.status).json({ error: dl.error });
          return;
        }
        res.status(200);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${dl.filename}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (res.send) {
          res.send(dl.buffer);
        } else if (res.end) {
          res.end(dl.buffer);
        }
        return;
      }

      // Phase 9: Student Fee Ledger (strict read-own isolation)
      if (method === 'GET' && route === 'fees') {
        const ctx = await buildStudentAcademicContext(supabase, session.sub);
        const ws = await getStudentFeesWorkspace({
          supabase,
          studentId: ctx.student.id,
        });
        res.status(200).json({
          ...ws,
          migrationPending: Boolean(ctx.migrationPending || ws.migrationPending),
        });
        return;
      }
    }

    // Faculty Portal Phase 2–6 Endpoints
    if (expectedRole === 'faculty') {
      if (
        method === 'GET' &&
        (route === 'overview' ||
          route === 'batches' ||
          route === 'students' ||
          route === 'timetable' ||
          route === 'notices' ||
          route === 'attendance' ||
          route === 'materials' ||
          route === 'assignments' ||
          route === 'evaluation')
      ) {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        if (route === 'overview') {
          const uniqueStudentIds = new Set(ctx.roster.map((r) => r.id));
          const todayMarkedCount = await getFacultyTodayMarkedSessionsCount({
            supabase,
            todaySessions: ctx.todaySessions,
          });
          res.status(200).json({
            profile: {
              id: session.sub,
              fullName,
              email,
              phone,
              mustChangePassword,
            },
            faculty: ctx.faculty
              ? {
                  ...ctx.faculty,
                  displayName: ctx.faculty.displayName || fullName,
                }
              : null,
            assignedBatches: ctx.assignedBatches,
            assignedStudentsCount: uniqueStudentIds.size,
            todaySessions: ctx.todaySessions,
            weeklyClassesCount: ctx.sessions.length,
            todayAttendanceMarkedSessions: todayMarkedCount,
            notices: ctx.notices,
            migrationPending: ctx.migrationPending,
          });
          return;
        }
        if (route === 'batches') {
          res.status(200).json({
            batches: ctx.assignedBatches,
            migrationPending: ctx.migrationPending,
          });
          return;
        }
        if (route === 'students') {
          const filterBatchId = getQueryParam(req, 'batchId');
          if (filterBatchId && !ctx.assignedBatchIds.includes(filterBatchId)) {
            res.status(403).json({
              error: 'Access denied: this batch is not assigned to your faculty profile.',
            });
            return;
          }
          const filteredRoster = filterBatchId
            ? ctx.roster.filter((r) => r.batchId === filterBatchId)
            : ctx.roster;
          res.status(200).json({
            batches: ctx.assignedBatches,
            students: filteredRoster,
            migrationPending: ctx.migrationPending,
          });
          return;
        }
        if (route === 'timetable') {
          res.status(200).json({
            sessions: ctx.sessions,
            todayWeekday: getIsoWeekday(),
            migrationPending: ctx.migrationPending,
          });
          return;
        }
        if (route === 'attendance') {
          const sheet = await getFacultyAttendanceSheet({
            supabase,
            assignedBatches: ctx.assignedBatches,
            assignedBatchIds: ctx.assignedBatchIds,
            sessions: ctx.sessions,
            roster: ctx.roster,
            requestedBatchId: getQueryParam(req, 'batchId') || undefined,
            requestedSessionId: getQueryParam(req, 'sessionId') || undefined,
            requestedDate: getQueryParam(req, 'date') || undefined,
          });
          if (!sheet.ok) {
            res.status(sheet.status).json({ error: sheet.error });
            return;
          }
          res.status(200).json({
            ...sheet.data,
            migrationPending: Boolean(ctx.migrationPending || sheet.data.migrationPending),
          });
          return;
        }
        if (route === 'materials') {
          const result = await getFacultyStudyMaterials({
            supabase,
            facultyId: ctx.faculty?.id || '',
            assignedBatchIds: ctx.assignedBatchIds,
            assignedBatches: ctx.assignedBatches,
          });
          res.status(200).json({
            ...result,
            migrationPending: Boolean(ctx.migrationPending || result.migrationPending),
          });
          return;
        }
        if (route === 'assignments' || route === 'evaluation') {
          const ws = await getFacultyAssignmentsWorkspace({
            supabase,
            facultyId: ctx.faculty?.id || '',
            assignedBatchIds: ctx.assignedBatchIds,
            assignedBatches: ctx.assignedBatches,
          });
          res.status(200).json({
            ...ws,
            migrationPending: Boolean(ctx.migrationPending || ws.migrationPending),
          });
          return;
        }
        res.status(200).json({ notices: ctx.notices });
        return;
      }

      const facSubFileMatch = method === 'GET' ? /^assignments\/submissions\/([^/]+)\/file$/.exec(route) : null;
      if (facSubFileMatch) {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const signed = await getSignedSubmissionFile({
          supabase,
          submissionId: facSubFileMatch[1],
          actorRole: 'faculty',
          facultyId: ctx.faculty?.id || '',
          assignedBatchIds: ctx.assignedBatchIds,
        });
        if (!signed.ok) {
          res.status(signed.status).json({ error: signed.error });
          return;
        }
        res.status(200).json({ signedUrl: signed.signedUrl, filename: signed.filename });
        return;
      }

      if (method === 'POST' && route === 'attendance') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const saved = await saveFacultyAttendance({
          supabase,
          profileId: session.sub,
          facultyId: ctx.faculty?.id || '',
          sessions: ctx.sessions,
          roster: ctx.roster,
          body: getBody(req),
        });
        if (!saved.ok) {
          res.status(saved.status).json({ error: saved.error });
          return;
        }
        res.status(200).json({
          ok: true,
          savedCount: saved.savedCount,
          classDate: saved.classDate,
          sessionId: saved.sessionId,
        });
        return;
      }

      if (route === 'materials' && method === 'POST') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const created = await createFacultyStudyMaterial({
          supabase,
          profileId: session.sub,
          facultyId: ctx.faculty?.id || '',
          assignedBatches: ctx.assignedBatches,
          body: getBody(req),
        });
        if (!created.ok) {
          res.status(created.status).json({ error: created.error });
          return;
        }
        res.status(201).json({ ok: true, id: created.id });
        return;
      }

      if (route.startsWith('materials/')) {
        const materialId = route.slice('materials/'.length).trim();
        if (materialId && method === 'PATCH') {
          const ctx = await buildFacultyAcademicContext(supabase, session.sub);
          const updated = await updateFacultyStudyMaterial({
            supabase,
            profileId: session.sub,
            facultyId: ctx.faculty?.id || '',
            assignedBatches: ctx.assignedBatches,
            materialId,
            body: getBody(req),
          });
          if (!updated.ok) {
            res.status(updated.status).json({ error: updated.error });
            return;
          }
          res.status(200).json({ ok: true });
          return;
        }
        if (materialId && method === 'DELETE') {
          const ctx = await buildFacultyAcademicContext(supabase, session.sub);
          const deleted = await deleteFacultyStudyMaterial({
            supabase,
            profileId: session.sub,
            facultyId: ctx.faculty?.id || '',
            materialId,
          });
          if (!deleted.ok) {
            res.status(deleted.status).json({ error: deleted.error });
            return;
          }
          res.status(200).json({ ok: true });
          return;
        }
      }

      if (route === 'assignments' && method === 'POST') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const created = await createFacultyAssignment({
          supabase,
          profileId: session.sub,
          facultyId: ctx.faculty?.id || '',
          assignedBatches: ctx.assignedBatches,
          body: getBody(req),
        });
        if (!created.ok) {
          res.status(created.status).json({ error: created.error });
          return;
        }
        res.status(201).json({ ok: true, id: created.id });
        return;
      }

      if (route.startsWith('assignments/') && !route.startsWith('assignments/submissions/')) {
        const assignmentId = route.slice('assignments/'.length).trim();
        if (assignmentId && !assignmentId.includes('/')) {
          if (method === 'PATCH') {
            const ctx = await buildFacultyAcademicContext(supabase, session.sub);
            const updated = await updateFacultyAssignment({
              supabase,
              profileId: session.sub,
              facultyId: ctx.faculty?.id || '',
              assignedBatches: ctx.assignedBatches,
              assignmentId,
              body: getBody(req),
            });
            if (!updated.ok) {
              res.status(updated.status).json({ error: updated.error });
              return;
            }
            res.status(200).json({ ok: true });
            return;
          }
          if (method === 'DELETE') {
            const ctx = await buildFacultyAcademicContext(supabase, session.sub);
            const deleted = await deleteFacultyAssignment({
              supabase,
              profileId: session.sub,
              facultyId: ctx.faculty?.id || '',
              assignmentId,
            });
            if (!deleted.ok) {
              res.status(deleted.status).json({ error: deleted.error });
              return;
            }
            res.status(200).json({ ok: true });
            return;
          }
        }
      }

      if (route === 'evaluation' && method === 'POST') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const evaluated = await evaluateSubmissionRecord({
          supabase,
          profileId: session.sub,
          actorRole: 'faculty',
          facultyId: ctx.faculty?.id || null,
          assignedBatchIds: ctx.assignedBatchIds,
          body: getBody(req),
        });
        if (!evaluated.ok) {
          res.status(evaluated.status).json({ error: evaluated.error });
          return;
        }
        res.status(200).json({ ok: true });
        return;
      }

      // Phase 7: Faculty Batch Templates, Exams, Questions & Marks Entry
      if (method === 'GET' && route === 'tests') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const ws = await getFacultyExamsWorkspace({
          supabase,
          facultyId: ctx.faculty?.id || '',
          assignedBatchIds: ctx.assignedBatchIds,
          assignedBatches: ctx.assignedBatches,
        });
        res.status(200).json({
          ...ws,
          migrationPending: Boolean(ctx.migrationPending || ws.migrationPending),
        });
        return;
      }

      if (route === 'tests/templates' && method === 'POST') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const created = await saveExamTemplateRecord({
          supabase,
          profileId: session.sub,
          actorRole: 'faculty',
          facultyId: ctx.faculty?.id || null,
          assignedBatches: ctx.assignedBatches,
          body: getBody(req),
        });
        if (!created.ok) {
          res.status(created.status).json({ error: created.error });
          return;
        }
        res.status(201).json({ ok: true, id: created.id });
        return;
      }

      const tplMatch = /^tests\/templates\/([^/]+)$/.exec(route);
      if (tplMatch) {
        const tplId = tplMatch[1];
        if (method === 'PATCH') {
          const ctx = await buildFacultyAcademicContext(supabase, session.sub);
          const updated = await saveExamTemplateRecord({
            supabase,
            profileId: session.sub,
            actorRole: 'faculty',
            facultyId: ctx.faculty?.id || null,
            assignedBatches: ctx.assignedBatches,
            templateId: tplId,
            body: getBody(req),
          });
          if (!updated.ok) {
            res.status(updated.status).json({ error: updated.error });
            return;
          }
          res.status(200).json({ ok: true });
          return;
        }
        if (method === 'DELETE') {
          const ctx = await buildFacultyAcademicContext(supabase, session.sub);
          const deleted = await deleteExamTemplateRecord({
            supabase,
            profileId: session.sub,
            actorRole: 'faculty',
            assignedBatches: ctx.assignedBatches,
            templateId: tplId,
          });
          if (!deleted.ok) {
            res.status(deleted.status).json({ error: deleted.error });
            return;
          }
          res.status(200).json({ ok: true });
          return;
        }
      }

      if (route === 'tests' && method === 'POST') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const created = await createExaminationRecord({
          supabase,
          profileId: session.sub,
          actorRole: 'faculty',
          facultyId: ctx.faculty?.id || null,
          assignedBatches: ctx.assignedBatches,
          body: getBody(req),
        });
        if (!created.ok) {
          res.status(created.status).json({ error: created.error });
          return;
        }
        res.status(201).json({ ok: true, id: created.id });
        return;
      }

      const qItemMatch = /^tests\/([^/]+)\/questions\/([^/]+)$/.exec(route);
      if (qItemMatch) {
        const [, examId, questionId] = qItemMatch;
        if (method === 'PATCH') {
          const ctx = await buildFacultyAcademicContext(supabase, session.sub);
          const saved = await saveExamQuestionsRecord({
            supabase,
            profileId: session.sub,
            actorRole: 'faculty',
            facultyId: ctx.faculty?.id || null,
            assignedBatchIds: ctx.assignedBatchIds,
            examId,
            questionId,
            body: getBody(req),
          });
          if (!saved.ok) {
            res.status(saved.status).json({ error: saved.error });
            return;
          }
          res.status(200).json({ ok: true, ids: saved.ids });
          return;
        }
        if (method === 'DELETE') {
          const ctx = await buildFacultyAcademicContext(supabase, session.sub);
          const deleted = await deleteExamQuestionRecord({
            supabase,
            profileId: session.sub,
            actorRole: 'faculty',
            facultyId: ctx.faculty?.id || null,
            assignedBatchIds: ctx.assignedBatchIds,
            examId,
            questionId,
          });
          if (!deleted.ok) {
            res.status(deleted.status).json({ error: deleted.error });
            return;
          }
          res.status(200).json({ ok: true });
          return;
        }
      }

      const qColMatch = /^tests\/([^/]+)\/questions$/.exec(route);
      if (qColMatch && method === 'POST') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const saved = await saveExamQuestionsRecord({
          supabase,
          profileId: session.sub,
          actorRole: 'faculty',
          facultyId: ctx.faculty?.id || null,
          assignedBatchIds: ctx.assignedBatchIds,
          examId: qColMatch[1],
          body: getBody(req),
        });
        if (!saved.ok) {
          res.status(saved.status).json({ error: saved.error });
          return;
        }
        res.status(201).json({ ok: true, ids: saved.ids });
        return;
      }

      const examItemMatch = /^tests\/([^/]+)$/.exec(route);
      if (examItemMatch && examItemMatch[1] !== 'templates') {
        const examId = examItemMatch[1];
        if (method === 'PATCH') {
          const ctx = await buildFacultyAcademicContext(supabase, session.sub);
          const updated = await updateExaminationRecord({
            supabase,
            profileId: session.sub,
            actorRole: 'faculty',
            facultyId: ctx.faculty?.id || null,
            assignedBatchIds: ctx.assignedBatchIds,
            examId,
            body: getBody(req),
          });
          if (!updated.ok) {
            res.status(updated.status).json({ error: updated.error });
            return;
          }
          res.status(200).json({ ok: true });
          return;
        }
        if (method === 'DELETE') {
          const ctx = await buildFacultyAcademicContext(supabase, session.sub);
          const deleted = await deleteExaminationRecord({
            supabase,
            profileId: session.sub,
            actorRole: 'faculty',
            facultyId: ctx.faculty?.id || null,
            assignedBatchIds: ctx.assignedBatchIds,
            examId,
          });
          if (!deleted.ok) {
            res.status(deleted.status).json({ error: deleted.error });
            return;
          }
          res.status(200).json({ ok: true });
          return;
        }
      }

      if (route === 'results' && method === 'GET') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const ws = await getFacultyMarksWorkspace({
          supabase,
          facultyId: ctx.faculty?.id || '',
          assignedBatchIds: ctx.assignedBatchIds,
          assignedBatches: ctx.assignedBatches,
          roster: ctx.roster,
          requestedExamId: getQueryParam(req, 'examId') || undefined,
        });
        res.status(200).json({
          ...ws,
          migrationPending: Boolean(ctx.migrationPending || ws.migrationPending),
        });
        return;
      }

      if (route === 'results' && method === 'POST') {
        const ctx = await buildFacultyAcademicContext(supabase, session.sub);
        const saved = await saveFacultyStudentMarks({
          supabase,
          profileId: session.sub,
          facultyId: ctx.faculty?.id || '',
          assignedBatchIds: ctx.assignedBatchIds,
          body: getBody(req),
        });
        if (!saved.ok) {
          res.status(saved.status).json({ error: saved.error });
          return;
        }
        res.status(200).json({ ok: true, savedCount: saved.savedCount });
        return;
      }
    }

    res.status(404).json({ error: `Portal endpoint not found: /api/${expectedRole}/${route}` });
  } catch (err) {
    console.error(`${expectedRole} portal error:`, (err as Error)?.message || 'Unknown error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error while processing portal request.' });
    }
  }
}

/**
 * Shared Admin User & Account Provisioning handler (/api/admin/users/*)
 */
export async function handleAdminUsersRoute(params: {
  method: string;
  itemId?: string;
  body: Record<string, unknown>;
  supabase: SupabaseClient | null;
  session: AdminSessionPayload;
  res: PortalResLike;
}): Promise<void> {
  const { method, itemId, body, supabase, session, res } = params;

  if (!supabase) {
    res.status(503).json({
      error: 'User & portal account management requires Supabase PostgreSQL + Auth credentials.',
    });
    return;
  }

  // GET /api/admin/users
  if (method === 'GET' && !itemId) {
    const [profilesRes, studentsRes, facultyRes, adminsRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('students').select('*'),
      supabase.from('faculty').select('*'),
      supabase.from('admin_users').select('*'),
    ]);

    if (profilesRes.error) {
      res.status(500).json({
        error:
          profilesRes.error.code === '42703' || profilesRes.error.code === '42P01'
            ? 'Apply supabase/migrations/0006_auth_profiles_rbac.sql in Supabase SQL Editor first.'
            : profilesRes.error.message || 'Failed to load portal accounts.',
      });
      return;
    }

    const studentsByProfile = new Map<string, Record<string, unknown>>();
    for (const s of (studentsRes.data || []) as Array<Record<string, unknown>>) {
      if (s.profile_id) studentsByProfile.set(String(s.profile_id), s);
    }

    const facultyByProfile = new Map<string, Record<string, unknown>>();
    const unlinkedFaculty: Array<{ id: string; displayName: string; subject: string }> = [];
    for (const f of (facultyRes.data || []) as Array<Record<string, unknown>>) {
      if (f.profile_id) {
        facultyByProfile.set(String(f.profile_id), f);
      } else if (!f.is_archived) {
        unlinkedFaculty.push({
          id: String(f.id),
          displayName: String(f.display_name || ''),
          subject: String(f.subject || ''),
        });
      }
    }

    const adminByProfile = new Map<string, Record<string, unknown>>();
    for (const a of (adminsRes.error ? [] : adminsRes.data || []) as Array<Record<string, unknown>>) {
      if (a.profile_id) adminByProfile.set(String(a.profile_id), a);
    }

    const users: ManagedUserRecord[] = ((profilesRes.data || []) as Array<Record<string, unknown>>).map((p) => {
      const id = String(p.id);
      const role = (
        p.role === 'admin' || p.role === 'faculty' || p.role === 'student' ? p.role : 'student'
      ) as PortalRole;
      const st = studentsByProfile.get(id);
      const fac = facultyByProfile.get(id);
      const adm = adminByProfile.get(id);
      return {
        id,
        fullName: String(p.full_name || ''),
        email: String(p.email || ''),
        phone: String(p.phone || ''),
        role,
        isActive: p.is_active !== false,
        mustChangePassword: Boolean(p.must_change_password),
        lastLoginAt: p.last_login_at ? String(p.last_login_at) : null,
        createdAt: String(p.created_at || ''),
        studentId: st ? String(st.id) : null,
        admissionNumber: st?.admission_number ? String(st.admission_number) : null,
        program: st?.program ? (String(st.program) as 'JEE' | 'NEET' | 'FOUNDATION') : null,
        currentClass: st?.current_class ? String(st.current_class) : null,
        guardianName: st?.guardian_name ? String(st.guardian_name) : null,
        enrollmentStatus: st?.enrollment_status
          ? (String(st.enrollment_status) as 'active' | 'paused' | 'completed')
          : null,
        facultyId: fac ? String(fac.id) : null,
        facultyCode: fac?.faculty_code ? String(fac.faculty_code) : null,
        subject: fac?.subject ? String(fac.subject) : null,
        designation: fac?.designation ? String(fac.designation) : null,
        isPortalActive: Boolean(fac?.is_portal_active),
        adminRole: adm?.admin_role ? (String(adm.admin_role) as 'super_admin' | 'staff_admin') : null,
      };
    });

    res.status(200).json({
      users,
      unlinkedFaculty,
      migrationRequired: Boolean(adminsRes.error),
    });
    return;
  }

  // POST /api/admin/users (Admin provisions new Auth + Profile + Role record)
  if (method === 'POST' && !itemId) {
    const parsed = provisionUserSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Check account details and try again.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const input = parsed.data;
    const normalizedEmail = input.email.trim().toLowerCase();

    const { data: createdAuth, error: createErr } = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      password: input.temporaryPassword,
      email_confirm: true,
      app_metadata: {
        role: input.role,
        must_change_password: input.mustChangePassword,
      },
      user_metadata: {
        full_name: input.fullName,
        phone: input.phone || '',
      },
    });

    if (createErr || !createdAuth.user) {
      const msg = createErr?.message || 'Unable to create authentication user.';
      const status = /already registered|already exists|duplicate/i.test(msg) ? 409 : 400;
      res.status(status).json({ error: msg });
      return;
    }

    const userId = createdAuth.user.id;

    // Ensure profile reflects exact server-enforced flags
    const profilePayload = {
      id: userId,
      full_name: input.fullName,
      email: normalizedEmail,
      phone: input.phone || null,
      role: input.role,
      is_active: true,
      must_change_password: input.mustChangePassword,
      updated_at: new Date().toISOString(),
    };
    const { error: profErr } = await supabase.from('profiles').upsert(profilePayload);
    if (profErr) {
      await supabase.auth.admin.deleteUser(userId);
      res.status(500).json({
        error:
          profErr.code === '42703'
            ? 'Apply supabase/migrations/0006_auth_profiles_rbac.sql in Supabase SQL Editor before provisioning accounts.'
            : profErr.message || 'Failed to save user profile.',
      });
      return;
    }

    // Create role-specific entity record
    if (input.role === 'student') {
      const admissionNo =
        normalizeCodeIdentifier(input.admissionNumber) ||
        generateStudentRegistrationCode(crypto.randomBytes(4).toString('hex'));

      const { error: stuErr } = await supabase.from('students').insert({
        profile_id: userId,
        admission_number: admissionNo,
        program: input.program,
        current_class: input.currentClass || '',
        guardian_name: input.guardianName || '',
        enrollment_status: 'active',
      });
      if (stuErr) {
        await supabase.auth.admin.deleteUser(userId);
        res.status(stuErr.code === '23505' ? 409 : 500).json({
          error:
            stuErr.code === '23505'
              ? `Registration / admission number "${admissionNo}" is already in use.`
              : stuErr.message || 'Failed to create student record.',
        });
        return;
      }
    } else if (input.role === 'faculty') {
      const facultyCode =
        normalizeCodeIdentifier(input.facultyCode) ||
        generateFacultyCode(crypto.randomBytes(3).toString('hex'));

      if (input.existingFacultyId) {
        const { data: existingFac, error: linkErr } = await supabase
          .from('faculty')
          .update({
            profile_id: userId,
            faculty_code: facultyCode,
            is_portal_active: true,
          })
          .eq('id', input.existingFacultyId)
          .is('profile_id', null)
          .select('id')
          .maybeSingle();

        if (linkErr || !existingFac) {
          await supabase.auth.admin.deleteUser(userId);
          res.status(linkErr ? 500 : 409).json({
            error: linkErr?.message || 'Selected faculty profile is unavailable or already linked to an account.',
          });
          return;
        }
      } else {
        const { error: facErr } = await supabase.from('faculty').insert({
          profile_id: userId,
          display_name: input.fullName,
          subject: input.subject || 'General',
          designation: input.designation || 'Faculty',
          faculty_code: facultyCode,
          is_portal_active: true,
          is_published: false,
        });
        if (facErr) {
          await supabase.auth.admin.deleteUser(userId);
          res.status(facErr.code === '23505' ? 409 : 500).json({
            error:
              facErr.code === '23505'
                ? `Faculty code "${facultyCode}" is already assigned.`
                : facErr.message || 'Failed to create faculty record.',
          });
          return;
        }
      }
    } else if (input.role === 'admin') {
      await supabase.from('admin_users').upsert({
        profile_id: userId,
        admin_role: input.adminRole || 'staff_admin',
      });
    }

    const actorId = await resolveActorProfileId(supabase, session);
    await writePortalAuditLog(supabase, {
      actorId,
      actorRole: 'admin',
      action: 'user.provisioned',
      entityType: input.role,
      entityId: userId,
      summary: `Created ${input.role} account for ${input.fullName} (${normalizedEmail})`,
    });

    res.status(201).json({
      ok: true,
      userId,
      role: input.role,
      email: normalizedEmail,
    });
    return;
  }

  // PATCH /api/admin/users/:id
  if (method === 'PATCH' && itemId) {
    const parsed = adminUpdateUserSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid user update payload.',
      });
      return;
    }

    const input = parsed.data;

    if (input.isActive === false && session.sub === itemId) {
      res.status(400).json({ error: 'You cannot deactivate your own active administrator account.' });
      return;
    }

    const profilePatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.fullName !== undefined) profilePatch.full_name = input.fullName;
    if (input.phone !== undefined) profilePatch.phone = input.phone || null;
    if (input.isActive !== undefined) profilePatch.is_active = input.isActive;
    if (input.mustChangePassword !== undefined) profilePatch.must_change_password = input.mustChangePassword;

    if (input.newTemporaryPassword) {
      const { data: targetUser } = await supabase.auth.admin.getUserById(itemId);
      const existingAppMeta = (targetUser?.user?.app_metadata || {}) as Record<string, unknown>;
      const { error: resetErr } = await supabase.auth.admin.updateUserById(itemId, {
        password: input.newTemporaryPassword,
        app_metadata: {
          ...existingAppMeta,
          must_change_password: true,
        },
      });
      if (resetErr) {
        res.status(500).json({ error: resetErr.message || 'Failed to reset temporary password.' });
        return;
      }
      profilePatch.must_change_password = true;
    }

    const { data: updatedProfile, error: profErr } = await supabase
      .from('profiles')
      .update(profilePatch)
      .eq('id', itemId)
      .select('id, full_name, role, is_active, must_change_password')
      .maybeSingle();

    if (profErr || !updatedProfile) {
      res.status(profErr ? 500 : 404).json({ error: profErr?.message || 'Account not found.' });
      return;
    }

    if (input.enrollmentStatus) {
      await supabase
        .from('students')
        .update({ enrollment_status: input.enrollmentStatus })
        .eq('profile_id', itemId);
    }

    if (input.isPortalActive !== undefined || input.facultyCode !== undefined) {
      const facPatch: Record<string, unknown> = {};
      if (input.isPortalActive !== undefined) facPatch.is_portal_active = input.isPortalActive;
      if (input.facultyCode !== undefined) facPatch.faculty_code = normalizeCodeIdentifier(input.facultyCode) || null;
      await supabase.from('faculty').update(facPatch).eq('profile_id', itemId);
    }

    const actorId = await resolveActorProfileId(supabase, session);
    await writePortalAuditLog(supabase, {
      actorId,
      actorRole: 'admin',
      action: 'user.updated',
      entityType: String(updatedProfile.role),
      entityId: itemId,
      summary: `Updated ${String(updatedProfile.full_name)} (${String(updatedProfile.role)})`,
    });

    res.status(200).json({ ok: true });
    return;
  }

  res.status(405).json({ error: 'Method not allowed on /api/admin/users.' });
}
