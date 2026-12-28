import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminSessionPayload } from './serverAuth.js';
import {
  adminCorrectAttendanceSchema,
  computeDetailedAttendanceStats,
  facultyMarkAttendanceSchema,
  getTodayIsoDate,
  groupAttendanceByMonth,
  isValidIsoDateString,
} from '../src/lib/attendanceValidation.js';
import { normalizeTimeHHMM } from '../src/lib/academicValidation.js';
import type {
  AdminAttendanceOverview,
  AttendanceCorrectionRow,
  AttendanceRecordRow,
  AttendanceStatsSummary,
  AttendanceStatus,
  ClassSessionRecord,
  FacultyAttendanceRosterEntry,
  FacultyAttendanceSheetResponse,
  FacultyBatchSummary,
  FacultyStudentRosterRow,
  StudentAttendanceResponse,
} from '../src/lib/portalTypes.js';

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

function isMissingAttendanceSchema(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204' || err.code === '42P10';
}

function normalizeAttendanceStatus(value: unknown): AttendanceStatus {
  if (value === 'present' || value === 'absent' || value === 'late' || value === 'excused') {
    return value;
  }
  return 'present';
}

async function writeAttendanceAudit(
  supabase: SupabaseClient,
  params: {
    actorId: string | null;
    actorRole: 'admin' | 'faculty';
    action: string;
    entityType: string;
    entityId: string | null;
    summary: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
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
    // Non-fatal if audit_logs unavailable
  }
}

export async function getStudentAttendanceStatsQuick(
  supabase: SupabaseClient,
  studentId: string,
): Promise<AttendanceStatsSummary | undefined> {
  const { data, error } = await supabase
    .from('attendance')
    .select('status')
    .eq('student_id', studentId);

  if (error || !data) return undefined;
  return computeDetailedAttendanceStats(data as Array<{ status: string }>);
}

export async function getStudentAttendanceHistory(params: {
  supabase: SupabaseClient;
  studentId: string;
  monthFilter?: string;
}): Promise<StudentAttendanceResponse> {
  const { supabase, studentId, monthFilter } = params;

  const [attRes, batchesRes, subjectsRes, facultyRes, sessionsRes] = await Promise.all([
    supabase
      .from('attendance')
      .select('*')
      .eq('student_id', studentId)
      .order('class_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('batches').select('id, name'),
    supabase.from('subjects').select('id, name'),
    supabase.from('faculty').select('id, display_name'),
    supabase.from('class_sessions').select('id, start_time, end_time'),
  ]);

  if (attRes.error && isMissingAttendanceSchema(attRes.error)) {
    return {
      summary: computeDetailedAttendanceStats([]),
      monthly: [],
      records: [],
      migrationPending: true,
    };
  }

  const batchMap = new Map(
    ((batchesRes.error ? [] : batchesRes.data) || []).map((b: Record<string, unknown>) => [
      String(b.id),
      String(b.name || 'Batch'),
    ]),
  );
  const subjectMap = new Map(
    ((subjectsRes.error ? [] : subjectsRes.data) || []).map((s: Record<string, unknown>) => [
      String(s.id),
      String(s.name || 'Subject'),
    ]),
  );
  const facultyMap = new Map(
    ((facultyRes.error ? [] : facultyRes.data) || []).map((f: Record<string, unknown>) => [
      String(f.id),
      String(f.display_name || 'Faculty'),
    ]),
  );
  const sessionMap = new Map(
    ((sessionsRes.error ? [] : sessionsRes.data) || []).map((cs: Record<string, unknown>) => [
      String(cs.id),
      {
        startTime: normalizeTimeHHMM(String(cs.start_time || '')),
        endTime: normalizeTimeHHMM(String(cs.end_time || '')),
      },
    ]),
  );

  const allRecords: AttendanceRecordRow[] = ((attRes.error ? [] : attRes.data) || []).map(
    (r: Record<string, unknown>) => {
      const batchId = r.batch_id ? String(r.batch_id) : null;
      const subjectId = r.subject_id ? String(r.subject_id) : null;
      const facultyId = r.faculty_id ? String(r.faculty_id) : null;
      const classSessionId = r.class_session_id ? String(r.class_session_id) : null;
      const slot = classSessionId ? sessionMap.get(classSessionId) : undefined;
      return {
        id: String(r.id),
        studentId,
        studentName: '',
        admissionNumber: '',
        batchId,
        batchName: batchId ? batchMap.get(batchId) || 'Batch' : 'Classroom',
        classSessionId,
        subjectId,
        subjectName:
          (subjectId ? subjectMap.get(subjectId) : '') || String(r.subject || 'Classroom Session'),
        facultyId,
        facultyName: facultyId ? facultyMap.get(facultyId) || 'Faculty' : 'Faculty',
        classDate: String(r.class_date || '').slice(0, 10),
        startTime: slot?.startTime || '',
        endTime: slot?.endTime || '',
        status: normalizeAttendanceStatus(r.status),
        remarks: String(r.remarks || ''),
        markedAt: String(r.marked_at || r.created_at || ''),
        updatedAt: String(r.updated_at || r.created_at || ''),
      };
    },
  );

  const summary = computeDetailedAttendanceStats(allRecords);
  const monthly = groupAttendanceByMonth(allRecords);
  const normalizedMonth =
    monthFilter && /^\d{4}-\d{2}$/.test(monthFilter) ? monthFilter : '';
  const filteredRecords = normalizedMonth
    ? allRecords.filter((rec) => rec.classDate.startsWith(normalizedMonth))
    : allRecords;

  return {
    summary,
    monthly,
    records: filteredRecords,
    migrationPending: false,
  };
}

export async function getFacultyTodayMarkedSessionsCount(params: {
  supabase: SupabaseClient;
  todaySessions: ClassSessionRecord[];
}): Promise<number> {
  const { supabase, todaySessions } = params;
  if (todaySessions.length === 0) return 0;
  const sessionIds = todaySessions.map((s) => s.id);
  const today = getTodayIsoDate();
  const { data, error } = await supabase
    .from('attendance')
    .select('class_session_id')
    .in('class_session_id', sessionIds)
    .eq('class_date', today);

  if (error || !data) return 0;
  return new Set(
    (data as Array<Record<string, unknown>>)
      .map((r) => (r.class_session_id ? String(r.class_session_id) : ''))
      .filter(Boolean),
  ).size;
}

export async function getFacultyAttendanceSheet(params: {
  supabase: SupabaseClient;
  assignedBatches: FacultyBatchSummary[];
  assignedBatchIds: string[];
  sessions: ClassSessionRecord[];
  roster: FacultyStudentRosterRow[];
  requestedBatchId?: string;
  requestedSessionId?: string;
  requestedDate?: string;
}): Promise<
  | { ok: true; data: FacultyAttendanceSheetResponse }
  | { ok: false; status: number; error: string }
> {
  const {
    supabase,
    assignedBatches,
    assignedBatchIds,
    sessions,
    roster,
    requestedBatchId,
    requestedSessionId,
    requestedDate,
  } = params;

  if (requestedBatchId && !assignedBatchIds.includes(requestedBatchId)) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: this batch is not assigned to your faculty profile.',
    };
  }

  const batchSessions = requestedBatchId
    ? sessions.filter((s) => s.batchId === requestedBatchId)
    : sessions;

  const selectedDate =
    requestedDate && isValidIsoDateString(requestedDate) ? requestedDate : getTodayIsoDate();

  let selectedSession: ClassSessionRecord | null = null;
  if (requestedSessionId) {
    selectedSession = sessions.find((s) => s.id === requestedSessionId) || null;
    if (!selectedSession) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied: you can only view or mark attendance for your assigned class sessions.',
      };
    }
  } else if (batchSessions.length > 0) {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const isoDay = utcDay === 0 ? 7 : utcDay;
    selectedSession =
      batchSessions.find((s) => s.dayOfWeek === isoDay) || batchSessions[0];
  }

  const today = getTodayIsoDate();
  const [yToday, mToday, dToday] = today.split('-').map(Number);
  const utcToday = new Date(Date.UTC(yToday, mToday - 1, dToday)).getUTCDay();
  const todayIsoDow = utcToday === 0 ? 7 : utcToday;
  const todaySessions = sessions.filter((s) => s.dayOfWeek === todayIsoDow);

  let migrationPending = false;
  const existingMap = new Map<
    string,
    { id: string; status: AttendanceStatus; remarks: string; markedAt: string }
  >();

  if (selectedSession) {
    const attRes = await supabase
      .from('attendance')
      .select('id, student_id, status, remarks, marked_at, created_at')
      .eq('class_session_id', selectedSession.id)
      .eq('class_date', selectedDate);

    if (attRes.error && isMissingAttendanceSchema(attRes.error)) {
      migrationPending = true;
    } else if (!attRes.error && attRes.data) {
      for (const row of attRes.data as Array<Record<string, unknown>>) {
        existingMap.set(String(row.student_id), {
          id: String(row.id),
          status: normalizeAttendanceStatus(row.status),
          remarks: String(row.remarks || ''),
          markedAt: String(row.marked_at || row.created_at || ''),
        });
      }
    }
  }

  const batchRoster = selectedSession
    ? roster
        .filter((stu) => stu.batchId === selectedSession.batchId && stu.enrollmentStatus === 'active')
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
    : [];

  const entries: FacultyAttendanceRosterEntry[] = batchRoster.map((stu) => {
    const existing = existingMap.get(stu.id);
    return {
      studentId: stu.id,
      admissionNumber: stu.admissionNumber,
      fullName: stu.fullName,
      program: stu.program,
      currentClass: stu.currentClass,
      status: existing?.status ?? null,
      remarks: existing?.remarks ?? '',
      attendanceId: existing?.id ?? null,
      markedAt: existing?.markedAt ?? null,
    };
  });

  // Compute completion counts for today's sessions
  const todaySessionCompletion: Array<{
    sessionId: string;
    markedCount: number;
    enrolledCount: number;
  }> = [];

  if (todaySessions.length > 0 && !migrationPending) {
    const todayIds = todaySessions.map((s) => s.id);
    const todayRes = await supabase
      .from('attendance')
      .select('class_session_id')
      .in('class_session_id', todayIds)
      .eq('class_date', today);

    const markedCounts = new Map<string, number>();
    if (!todayRes.error && todayRes.data) {
      for (const r of todayRes.data as Array<Record<string, unknown>>) {
        const sid = r.class_session_id ? String(r.class_session_id) : '';
        if (sid) markedCounts.set(sid, (markedCounts.get(sid) || 0) + 1);
      }
    }

    for (const s of todaySessions) {
      const enrolledCount = roster.filter(
        (stu) => stu.batchId === s.batchId && stu.enrollmentStatus === 'active',
      ).length;
      todaySessionCompletion.push({
        sessionId: s.id,
        markedCount: markedCounts.get(s.id) || 0,
        enrolledCount,
      });
    }
  }

  return {
    ok: true,
    data: {
      batches: assignedBatches,
      sessions: batchSessions,
      selectedSessionId: selectedSession?.id || null,
      selectedDate,
      entries,
      todaySessionCompletion,
      migrationPending,
    },
  };
}

export async function saveFacultyAttendance(params: {
  supabase: SupabaseClient;
  profileId: string;
  facultyId: string;
  sessions: ClassSessionRecord[];
  roster: FacultyStudentRosterRow[];
  body: Record<string, unknown>;
}): Promise<
  | { ok: true; savedCount: number; classDate: string; sessionId: string }
  | { ok: false; status: number; error: string }
> {
  const { supabase, profileId, facultyId, sessions, roster, body } = params;

  const parsed = facultyMarkAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Check attendance entries and try again.',
    };
  }

  const { classSessionId, classDate, entries } = parsed.data;
  const targetSession = sessions.find((s) => s.id === classSessionId);
  if (!targetSession || !facultyId) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: you are not assigned to mark attendance for this class session.',
    };
  }

  const enrolledIds = new Set(
    roster
      .filter((r) => r.batchId === targetSession.batchId && r.enrollmentStatus === 'active')
      .map((r) => r.id),
  );

  for (const entry of entries) {
    if (!enrolledIds.has(entry.studentId)) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied: one or more students are not actively enrolled in this batch.',
      };
    }
  }

  const nowIso = new Date().toISOString();
  const rows = entries.map((entry) => ({
    student_id: entry.studentId,
    batch_id: targetSession.batchId,
    class_session_id: targetSession.id,
    subject_id: targetSession.subjectId,
    faculty_id: facultyId,
    subject: targetSession.subjectName,
    class_date: classDate,
    status: entry.status,
    remarks: entry.remarks || '',
    marked_by: profileId,
    marked_at: nowIso,
    updated_at: nowIso,
  }));

  const { error } = await supabase
    .from('attendance')
    .upsert(rows, { onConflict: 'student_id,class_session_id,class_date' });

  if (error) {
    if (isMissingAttendanceSchema(error)) {
      return {
        ok: false,
        status: 503,
        error: 'Apply supabase/migrations/0009_attendance_system.sql in Supabase SQL Editor first.',
      };
    }
    return {
      ok: false,
      status: 500,
      error: error.message || 'Unable to save attendance records.',
    };
  }

  await writeAttendanceAudit(supabase, {
    actorId: profileId,
    actorRole: 'faculty',
    action: 'attendance.marked',
    entityType: 'class_session',
    entityId: targetSession.id,
    summary: `Marked ${rows.length} attendance records for ${targetSession.batchName} · ${targetSession.subjectName} (${classDate})`,
    metadata: {
      batchId: targetSession.batchId,
      classDate,
      count: rows.length,
    },
  });

  return {
    ok: true,
    savedCount: rows.length,
    classDate,
    sessionId: targetSession.id,
  };
}

export async function handleAdminAttendanceRoute(params: {
  method: string;
  subRoute: string;
  query: Record<string, string | string[] | undefined>;
  body: Record<string, unknown>;
  supabase: SupabaseClient | null;
  session: AdminSessionPayload;
  res: ResLike;
}): Promise<void> {
  const { method, subRoute, query, body, supabase, session, res } = params;

  if (!supabase) {
    res.status(503).json({
      error: 'Attendance oversight requires Supabase PostgreSQL credentials on the server.',
    });
    return;
  }

  const readParam = (key: string): string => {
    const v = query[key];
    if (typeof v === 'string') return v.trim();
    if (Array.isArray(v) && typeof v[0] === 'string') return v[0].trim();
    return '';
  };

  // GET /api/admin/attendance/overview
  if (method === 'GET' && (subRoute === '' || subRoute === 'overview')) {
    const batchFilter = readParam('batchId');
    const dateFilter = readParam('date');
    const statusFilter = readParam('status');

    let attQuery = supabase
      .from('attendance')
      .select('*')
      .order('class_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(400);

    if (batchFilter) attQuery = attQuery.eq('batch_id', batchFilter);
    if (dateFilter && isValidIsoDateString(dateFilter)) attQuery = attQuery.eq('class_date', dateFilter);
    if (
      statusFilter === 'present' ||
      statusFilter === 'absent' ||
      statusFilter === 'late' ||
      statusFilter === 'excused'
    ) {
      attQuery = attQuery.eq('status', statusFilter);
    }

    const [attRes, correctionsRes, batchesRes, subjectsRes, facultyRes, sessionsRes, studentsRes, profilesRes] =
      await Promise.all([
        attQuery,
        supabase
          .from('attendance_corrections')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase.from('batches').select('id, name, batch_code').order('name', { ascending: true }),
        supabase.from('subjects').select('id, name'),
        supabase.from('faculty').select('id, display_name'),
        supabase.from('class_sessions').select('id, start_time, end_time'),
        supabase.from('students').select('id, admission_number, profiles(full_name)'),
        supabase.from('profiles').select('id, full_name'),
      ]);

    const migrationRequired =
      isMissingAttendanceSchema(attRes.error) ||
      isMissingAttendanceSchema(correctionsRes.error);

    const batchMap = new Map<string, { name: string; batchCode: string }>();
    const batches = ((batchesRes.error ? [] : batchesRes.data) || []).map(
      (b: Record<string, unknown>) => {
        const id = String(b.id);
        const name = String(b.name || 'Batch');
        const batchCode = String(b.batch_code || '');
        batchMap.set(id, { name, batchCode });
        return { id, name, batchCode };
      },
    );

    const subjectMap = new Map(
      ((subjectsRes.error ? [] : subjectsRes.data) || []).map((s: Record<string, unknown>) => [
        String(s.id),
        String(s.name || 'Subject'),
      ]),
    );
    const facultyMap = new Map(
      ((facultyRes.error ? [] : facultyRes.data) || []).map((f: Record<string, unknown>) => [
        String(f.id),
        String(f.display_name || 'Faculty'),
      ]),
    );
    const sessionMap = new Map(
      ((sessionsRes.error ? [] : sessionsRes.data) || []).map((cs: Record<string, unknown>) => [
        String(cs.id),
        {
          startTime: normalizeTimeHHMM(String(cs.start_time || '')),
          endTime: normalizeTimeHHMM(String(cs.end_time || '')),
        },
      ]),
    );
    const studentMap = new Map(
      ((studentsRes.error ? [] : studentsRes.data) || []).map((st: Record<string, unknown>) => {
        const prof = st.profiles as { full_name?: string } | null | undefined;
        return [
          String(st.id),
          {
            fullName: String(prof?.full_name || 'Student'),
            admissionNumber: String(st.admission_number || ''),
          },
        ];
      }),
    );
    const profileMap = new Map(
      ((profilesRes.error ? [] : profilesRes.data) || []).map((p: Record<string, unknown>) => [
        String(p.id),
        String(p.full_name || 'Admin'),
      ]),
    );

    const recordMap = new Map<string, AttendanceRecordRow>();
    const records: AttendanceRecordRow[] = ((attRes.error ? [] : attRes.data) || []).map(
      (r: Record<string, unknown>) => {
        const studentId = String(r.student_id);
        const stu = studentMap.get(studentId);
        const batchId = r.batch_id ? String(r.batch_id) : null;
        const subjectId = r.subject_id ? String(r.subject_id) : null;
        const facultyId = r.faculty_id ? String(r.faculty_id) : null;
        const classSessionId = r.class_session_id ? String(r.class_session_id) : null;
        const slot = classSessionId ? sessionMap.get(classSessionId) : undefined;
        const row: AttendanceRecordRow = {
          id: String(r.id),
          studentId,
          studentName: stu?.fullName || 'Student',
          admissionNumber: stu?.admissionNumber || '',
          batchId,
          batchName: batchId ? batchMap.get(batchId)?.name || 'Batch' : 'Classroom',
          classSessionId,
          subjectId,
          subjectName:
            (subjectId ? subjectMap.get(subjectId) : '') || String(r.subject || 'Classroom Session'),
          facultyId,
          facultyName: facultyId ? facultyMap.get(facultyId) || 'Faculty' : 'Faculty',
          classDate: String(r.class_date || '').slice(0, 10),
          startTime: slot?.startTime || '',
          endTime: slot?.endTime || '',
          status: normalizeAttendanceStatus(r.status),
          remarks: String(r.remarks || ''),
          markedAt: String(r.marked_at || r.created_at || ''),
          updatedAt: String(r.updated_at || r.created_at || ''),
        };
        recordMap.set(row.id, row);
        return row;
      },
    );

    const rawCorrections = (correctionsRes.error ? [] : correctionsRes.data) || [];
    const missingAttIds = Array.from(
      new Set(
        rawCorrections
          .map((c: Record<string, unknown>) => String(c.attendance_id))
          .filter((id) => !recordMap.has(id)),
      ),
    );
    if (missingAttIds.length > 0) {
      const { data: extraAtt } = await supabase
        .from('attendance')
        .select('id, student_id, batch_id, subject_id, subject, class_date')
        .in('id', missingAttIds);
      for (const r of (extraAtt || []) as Array<Record<string, unknown>>) {
        const stu = studentMap.get(String(r.student_id));
        const bId = r.batch_id ? String(r.batch_id) : null;
        const sId = r.subject_id ? String(r.subject_id) : null;
        recordMap.set(String(r.id), {
          id: String(r.id),
          studentId: String(r.student_id),
          studentName: stu?.fullName || 'Student',
          admissionNumber: stu?.admissionNumber || '',
          batchId: bId,
          batchName: bId ? batchMap.get(bId)?.name || 'Batch' : 'Classroom',
          classSessionId: null,
          subjectId: sId,
          subjectName: (sId ? subjectMap.get(sId) : '') || String(r.subject || 'Session'),
          facultyId: null,
          facultyName: '',
          classDate: String(r.class_date || '').slice(0, 10),
          startTime: '',
          endTime: '',
          status: 'present',
          remarks: '',
          markedAt: '',
          updatedAt: '',
        });
      }
    }

    const corrections: AttendanceCorrectionRow[] = rawCorrections.map(
      (c: Record<string, unknown>) => {
        const att = recordMap.get(String(c.attendance_id));
        const changedById = c.changed_by ? String(c.changed_by) : null;
        return {
          id: String(c.id),
          attendanceId: String(c.attendance_id),
          studentName: att?.studentName || 'Student',
          admissionNumber: att?.admissionNumber || '',
          batchName: att?.batchName || 'Classroom',
          subjectName: att?.subjectName || 'Session',
          classDate: att?.classDate || '',
          oldStatus: normalizeAttendanceStatus(c.old_status),
          newStatus: normalizeAttendanceStatus(c.new_status),
          reason: String(c.reason || ''),
          changedByName: changedById ? profileMap.get(changedById) || 'Administrator' : 'Administrator',
          createdAt: String(c.created_at || ''),
        };
      },
    );

    const payload: AdminAttendanceOverview = {
      batches,
      summary: computeDetailedAttendanceStats(records),
      records,
      corrections,
      migrationRequired,
      migrationNote: migrationRequired
        ? 'Apply supabase/migrations/0009_attendance_system.sql in Supabase SQL Editor to enable session-level attendance and audited corrections.'
        : undefined,
    };

    res.status(200).json(payload);
    return;
  }

  // POST /api/admin/attendance/correct
  if (method === 'POST' && subRoute === 'correct') {
    const parsed = adminCorrectAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Provide a valid status and correction reason.',
      });
      return;
    }

    const { attendanceId, newStatus, reason } = parsed.data;
    const { data: currentRow, error: fetchErr } = await supabase
      .from('attendance')
      .select('id, student_id, class_date, status, subject')
      .eq('id', attendanceId)
      .maybeSingle();

    if (fetchErr) {
      res.status(isMissingAttendanceSchema(fetchErr) ? 503 : 500).json({
        error: isMissingAttendanceSchema(fetchErr)
          ? 'Apply supabase/migrations/0009_attendance_system.sql first.'
          : fetchErr.message || 'Unable to inspect attendance record.',
      });
      return;
    }

    if (!currentRow) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }

    const oldStatus = normalizeAttendanceStatus(currentRow.status);
    if (oldStatus === newStatus) {
      res.status(400).json({ error: 'Selected status matches the current attendance record.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const { error: updateErr } = await supabase
      .from('attendance')
      .update({ status: newStatus, updated_at: nowIso })
      .eq('id', attendanceId);

    if (updateErr) {
      res.status(isMissingAttendanceSchema(updateErr) ? 503 : 500).json({
        error: isMissingAttendanceSchema(updateErr)
          ? 'Apply supabase/migrations/0009_attendance_system.sql first.'
          : updateErr.message || 'Failed to update attendance record.',
      });
      return;
    }

    const { error: corrErr } = await supabase.from('attendance_corrections').insert({
      attendance_id: attendanceId,
      old_status: oldStatus,
      new_status: newStatus,
      reason,
      changed_by: session.provider === 'supabase' ? session.sub : null,
    });

    if (corrErr) {
      // Revert attendance change if audit correction insert failed
      await supabase.from('attendance').update({ status: oldStatus }).eq('id', attendanceId);
      res.status(isMissingAttendanceSchema(corrErr) ? 503 : 500).json({
        error: isMissingAttendanceSchema(corrErr)
          ? 'Apply supabase/migrations/0009_attendance_system.sql first.'
          : corrErr.message || 'Unable to record audited attendance correction.',
      });
      return;
    }

    await writeAttendanceAudit(supabase, {
      actorId: session.provider === 'supabase' ? session.sub : null,
      actorRole: 'admin',
      action: 'attendance.corrected',
      entityType: 'attendance',
      entityId: attendanceId,
      summary: `Corrected attendance (${String(currentRow.class_date || '').slice(0, 10)}) from ${oldStatus} to ${newStatus}: ${reason}`,
      metadata: {
        oldStatus,
        newStatus,
        reason,
      },
    });

    res.status(200).json({ ok: true, attendanceId, oldStatus, newStatus });
    return;
  }

  res.status(404).json({ error: `Attendance endpoint not found: /api/admin/attendance/${subRoute}` });
}
