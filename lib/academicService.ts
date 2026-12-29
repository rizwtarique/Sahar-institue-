import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveActorProfileId, type AdminSessionPayload } from './serverAuth.js';
import type { PortalResLike } from './portalService.js';
import {
  academicSessionSchema,
  batchEnrollmentSchema,
  batchSchema,
  classroomSchema,
  classSessionSchema,
  detectTimetableConflict,
  facultyAssignmentSchema,
  normalizeTimeHHMM,
  portalNoticeSchema,
  sortClassSessions,
  subjectSchema,
} from '../src/lib/academicValidation.js';
import { normalizeCodeIdentifier } from '../src/lib/portalValidation.js';
import type {
  AcademicSessionRecord,
  BatchEnrollmentRecord,
  ClassroomRecord,
  ClassSessionRecord,
  FacultyAssignmentRecord,
  ManagedBatchRecord,
  ScopedNoticeRecord,
  SubjectRecord,
} from '../src/lib/portalTypes.js';
import type { Course, ProgramType } from '../src/lib/types.js';

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204';
}

async function writeAcademicAudit(
  supabase: SupabaseClient,
  session: AdminSessionPayload,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string,
): Promise<void> {
  try {
    const actorId = await resolveActorProfileId(supabase, session);
    await supabase.from('audit_logs').insert({
      actor_id: actorId,
      actor_role: 'admin',
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      metadata: session.email ? { email: session.email } : {},
    });
  } catch {
    // Non-fatal if audit_logs unavailable
  }
}

export async function handleAdminAcademicsRoute(params: {
  method: string;
  subRoute: string; // e.g. 'bootstrap', 'sessions', 'sessions/<id>', 'timetable/<id>'
  body: Record<string, unknown>;
  supabase: SupabaseClient | null;
  session: AdminSessionPayload;
  res: PortalResLike;
}): Promise<void> {
  const { method, subRoute, body, supabase, session, res } = params;

  if (!supabase) {
    res.status(503).json({
      error: 'Academic management & timetables require Supabase PostgreSQL credentials on the server.',
    });
    return;
  }

  const parts = subRoute.split('/').filter(Boolean);
  const entity = parts[0] || '';
  const itemId = parts[1];

  // GET /api/admin/academics/bootstrap
  if (method === 'GET' && entity === 'bootstrap') {
    const [
      sessionsRes,
      coursesRes,
      subjectsRes,
      classroomsRes,
      batchesRes,
      facultyRes,
      studentsRes,
      enrollmentsRes,
      assignmentsRes,
      classSessionsRes,
      noticesRes,
    ] = await Promise.all([
      supabase.from('academic_sessions').select('*').order('start_date', { ascending: false }),
      supabase.from('courses').select('*').order('created_at', { ascending: false }),
      supabase.from('subjects').select('*').order('name', { ascending: true }),
      supabase.from('classrooms').select('*').order('room_name', { ascending: true }),
      supabase.from('batches').select('*').order('created_at', { ascending: false }),
      supabase.from('faculty').select('id, display_name, faculty_code, subject, is_portal_active, is_archived').order('display_name', { ascending: true }),
      supabase.from('students').select('id, admission_number, program, current_class, batch_id, profile_id, profiles(full_name)'),
      supabase.from('batch_students').select('*').order('created_at', { ascending: false }),
      supabase.from('faculty_assignments').select('*').order('assigned_at', { ascending: false }),
      supabase.from('class_sessions').select('*').order('day_of_week', { ascending: true }),
      supabase.from('notices').select('*').order('created_at', { ascending: false }).limit(80),
    ]);

    const missingAcademicTables =
      isMissingSchemaError(sessionsRes.error) ||
      isMissingSchemaError(subjectsRes.error) ||
      isMissingSchemaError(classroomsRes.error) ||
      isMissingSchemaError(enrollmentsRes.error) ||
      isMissingSchemaError(assignmentsRes.error);

    const missingTimetableTables = isMissingSchemaError(classSessionsRes.error);

    const courses: Course[] = ((coursesRes.error ? [] : coursesRes.data) || []).map((c: Record<string, unknown>) => ({
      id: String(c.id),
      slug: String(c.slug || 'jee'),
      name: String(c.name || ''),
      program: (c.program === 'NEET' ? 'NEET' : 'JEE') as ProgramType,
      targetClass: String(c.target_class || ''),
      duration: String(c.duration || ''),
      subjects: Array.isArray(c.subjects) ? c.subjects.map(String) : [],
      weeklyHours: '18 hrs / week',
      mode: 'Offline Classroom · Batla House',
      description: String(c.description || ''),
      highlights: [],
      batches: [],
      isPublished: Boolean(c.is_published),
      isSample: false,
    }));
    const courseMap = new Map(courses.map((c) => [c.id, c]));

    const sessions: AcademicSessionRecord[] = (
      sessionsRes.error ? [] : (sessionsRes.data as Array<Record<string, unknown>>) || []
    ).map((s) => ({
      id: String(s.id),
      name: String(s.name || ''),
      startDate: String(s.start_date || ''),
      endDate: String(s.end_date || ''),
      status: (s.status === 'planned' || s.status === 'completed' ? s.status : 'active'),
      isCurrent: Boolean(s.is_current),
      createdAt: String(s.created_at || ''),
    }));
    const sessionMap = new Map(sessions.map((s) => [s.id, s]));

    const subjects: SubjectRecord[] = (
      subjectsRes.error ? [] : (subjectsRes.data as Array<Record<string, unknown>>) || []
    ).map((sub) => {
      const courseId = String(sub.course_id);
      return {
        id: String(sub.id),
        courseId,
        courseName: courseMap.get(courseId)?.name || 'Course',
        name: String(sub.name || ''),
        code: String(sub.code || ''),
        description: String(sub.description || ''),
        isActive: sub.is_active !== false,
        createdAt: String(sub.created_at || ''),
      };
    });
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));

    const classrooms: ClassroomRecord[] = (
      classroomsRes.error ? [] : (classroomsRes.data as Array<Record<string, unknown>>) || []
    ).map((r) => ({
      id: String(r.id),
      roomName: String(r.room_name || ''),
      building: String(r.building || 'Batla House Campus'),
      capacity: Number(r.capacity || 40),
      isActive: r.is_active !== false,
      createdAt: String(r.created_at || ''),
    }));
    const roomMap = new Map(classrooms.map((r) => [r.id, r]));

    const facultyRows = (
      facultyRes.error ? [] : (facultyRes.data as Array<Record<string, unknown>>) || []
    )
      .filter((f) => !f.is_archived)
      .map((f) => ({
        id: String(f.id),
        displayName: String(f.display_name || ''),
        facultyCode: String(f.faculty_code || ''),
        subject: String(f.subject || ''),
        isPortalActive: Boolean(f.is_portal_active),
      }));
    const facultyMap = new Map(facultyRows.map((f) => [f.id, f]));

    const studentRows = (
      studentsRes.error ? [] : (studentsRes.data as Array<Record<string, unknown>>) || []
    ).map((st) => {
      const pRel = st.profiles as { full_name?: string } | null | undefined;
      return {
        id: String(st.id),
        fullName: String(pRel?.full_name || st.admission_number || 'Student'),
        admissionNumber: String(st.admission_number || ''),
        program: String(st.program || 'JEE'),
        currentClass: String(st.current_class || ''),
        batchId: st.batch_id ? String(st.batch_id) : null,
      };
    });
    const studentMap = new Map(studentRows.map((s) => [s.id, s]));

    const rawEnrollments = enrollmentsRes.error
      ? []
      : (enrollmentsRes.data as Array<Record<string, unknown>>) || [];
    const activeCountByBatch = new Map<string, number>();
    for (const en of rawEnrollments) {
      if (en.status === 'active') {
        const bId = String(en.batch_id);
        activeCountByBatch.set(bId, (activeCountByBatch.get(bId) || 0) + 1);
      }
    }

    const batches: ManagedBatchRecord[] = (
      batchesRes.error ? [] : (batchesRes.data as Array<Record<string, unknown>>) || []
    ).map((b) => {
      const id = String(b.id);
      const courseId = String(b.course_id);
      const course = courseMap.get(courseId);
      const sessionId = b.session_id ? String(b.session_id) : null;
      return {
        id,
        courseId,
        courseName: course?.name || 'Course',
        program: course?.program || 'JEE',
        sessionId,
        sessionName: sessionId ? sessionMap.get(sessionId)?.name || null : null,
        name: String(b.name || ''),
        batchCode: String(b.batch_code || ''),
        schedule: String(b.schedule || ''),
        startDate: b.start_date ? String(b.start_date) : null,
        status: (
          b.status === 'planned' || b.status === 'completed' || b.status === 'archived'
            ? b.status
            : 'active'
        ),
        capacity: Number(b.capacity || 60),
        roomDefault: String(b.room_default || ''),
        isActive: b.is_active !== false,
        enrolledCount: activeCountByBatch.get(id) || 0,
        createdAt: String(b.created_at || ''),
      };
    });
    const batchMap = new Map(batches.map((b) => [b.id, b]));

    const enrollments: BatchEnrollmentRecord[] = rawEnrollments.map((e) => {
      const st = studentMap.get(String(e.student_id));
      const b = batchMap.get(String(e.batch_id));
      return {
        id: String(e.id),
        studentId: String(e.student_id),
        studentName: st?.fullName || 'Student',
        admissionNumber: st?.admissionNumber || '',
        batchId: String(e.batch_id),
        batchName: b?.name || 'Batch',
        joinedAt: String(e.joined_at || ''),
        status: (
          e.status === 'transferred' || e.status === 'completed' || e.status === 'dropped'
            ? e.status
            : 'active'
        ),
        notes: String(e.notes || ''),
      };
    });

    const assignments: FacultyAssignmentRecord[] = (
      assignmentsRes.error ? [] : (assignmentsRes.data as Array<Record<string, unknown>>) || []
    ).map((a) => {
      const fac = facultyMap.get(String(a.faculty_id));
      const batch = batchMap.get(String(a.batch_id));
      const sub = subjectMap.get(String(a.subject_id));
      return {
        id: String(a.id),
        facultyId: String(a.faculty_id),
        facultyName: fac?.displayName || 'Faculty',
        facultyCode: fac?.facultyCode || '',
        batchId: String(a.batch_id),
        batchName: batch?.name || 'Batch',
        subjectId: String(a.subject_id),
        subjectName: sub?.name || 'Subject',
        isPrimary: a.is_primary !== false,
        assignedAt: String(a.assigned_at || ''),
      };
    });

    const classSessions: ClassSessionRecord[] = sortClassSessions(
      (classSessionsRes.error ? [] : (classSessionsRes.data as Array<Record<string, unknown>>) || []).map(
        (cs) => {
          const batch = batchMap.get(String(cs.batch_id));
          const sub = subjectMap.get(String(cs.subject_id));
          const fac = facultyMap.get(String(cs.faculty_id));
          const roomId = cs.classroom_id ? String(cs.classroom_id) : null;
          const room = roomId ? roomMap.get(roomId) : undefined;
          return {
            id: String(cs.id),
            batchId: String(cs.batch_id),
            batchName: batch?.name || 'Batch',
            subjectId: String(cs.subject_id),
            subjectName: sub?.name || 'Subject',
            facultyId: String(cs.faculty_id),
            facultyName: fac?.displayName || 'Faculty',
            classroomId: roomId,
            roomName: room?.roomName || batch?.roomDefault || 'Classroom',
            dayOfWeek: Number(cs.day_of_week || 1),
            startTime: normalizeTimeHHMM(String(cs.start_time || '09:00')),
            endTime: normalizeTimeHHMM(String(cs.end_time || '10:30')),
            topicNote: String(cs.topic_note || ''),
            isActive: cs.is_active !== false,
          };
        },
      ),
    );

    const notices: ScopedNoticeRecord[] = (
      noticesRes.error ? [] : (noticesRes.data as Array<Record<string, unknown>>) || []
    ).map((n) => {
      const bId = n.batch_id ? String(n.batch_id) : null;
      return {
        id: String(n.id),
        title: String(n.title || ''),
        body: String(n.body || ''),
        audience: (
          n.audience === 'students' || n.audience === 'faculty' ? n.audience : 'all'
        ),
        batchId: bId,
        batchName: bId ? batchMap.get(bId)?.name || 'Batch' : null,
        priority: (
          n.priority === 'important' || n.priority === 'urgent' ? n.priority : 'normal'
        ),
        publishedAt: String(n.published_at || n.created_at || ''),
        isPublished: Boolean(n.is_published),
      };
    });

    const missingList: string[] = [];
    if (missingAcademicTables) missingList.push('0007_academics_core.sql');
    if (missingTimetableTables) missingList.push('0008_timetables_and_portals.sql');

    res.status(200).json({
      sessions,
      courses,
      subjects,
      classrooms,
      batches,
      faculty: facultyRows,
      students: studentRows,
      enrollments,
      assignments,
      classSessions,
      notices,
      migrationRequired: missingList.length > 0,
      migrationNote:
        missingList.length > 0
          ? `Apply ${missingList.join(' and ')} in Supabase SQL Editor to enable full Academic Core & Timetable persistence.`
          : undefined,
    });
    return;
  }

  // ACADEMIC SESSIONS CRUD
  if (entity === 'sessions') {
    if (method === 'POST' && !itemId) {
      const parsed = academicSessionSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid session payload.' });
        return;
      }
      if (parsed.data.isCurrent) {
        await supabase.from('academic_sessions').update({ is_current: false }).eq('is_current', true);
      }
      const { data, error } = await supabase
        .from('academic_sessions')
        .insert({
          name: parsed.data.name,
          start_date: parsed.data.startDate,
          end_date: parsed.data.endDate,
          status: parsed.data.status,
          is_current: parsed.data.isCurrent,
        })
        .select('*')
        .single();
      if (error) {
        res.status(error.code === '23505' ? 409 : 500).json({
          error:
            error.code === '23505'
              ? 'An academic session with this name already exists.'
              : isMissingSchemaError(error)
                ? 'Apply 0007_academics_core.sql first.'
                : error.message || 'Failed to create academic session.',
        });
        return;
      }
      await writeAcademicAudit(supabase, session, 'session.created', 'academic_session', String(data.id), `Created academic session: ${parsed.data.name}`);
      res.status(201).json({ session: data });
      return;
    }
    if (method === 'PATCH' && itemId) {
      if (body.isCurrent === true) {
        await supabase.from('academic_sessions').update({ is_current: false }).neq('id', itemId);
      }
      const patch: Record<string, unknown> = {};
      if (typeof body.status === 'string' && ['planned', 'active', 'completed'].includes(body.status)) {
        patch.status = body.status;
      }
      if (typeof body.isCurrent === 'boolean') patch.is_current = body.isCurrent;
      if (typeof body.name === 'string' && body.name.trim().length >= 3) patch.name = body.name.trim();
      const { data, error } = await supabase
        .from('academic_sessions')
        .update(patch)
        .eq('id', itemId)
        .select('*')
        .single();
      if (error || !data) {
        res.status(500).json({ error: error?.message || 'Failed to update academic session.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'session.updated', 'academic_session', itemId, `Updated academic session ${itemId}`);
      res.status(200).json({ session: data });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { error } = await supabase.from('academic_sessions').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: error.message || 'Failed to delete session.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'session.deleted', 'academic_session', itemId, `Deleted academic session ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // SUBJECTS CRUD
  if (entity === 'subjects') {
    if (method === 'POST' && !itemId) {
      const parsed = subjectSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subject payload.' });
        return;
      }
      const normalizedCode = normalizeCodeIdentifier(parsed.data.code);
      const { data, error } = await supabase
        .from('subjects')
        .insert({
          course_id: parsed.data.courseId,
          name: parsed.data.name,
          code: normalizedCode || null,
          description: parsed.data.description || '',
          is_active: parsed.data.isActive,
        })
        .select('*')
        .single();
      if (error) {
        res.status(error.code === '23505' ? 409 : 500).json({
          error:
            error.code === '23505'
              ? 'This subject already exists for the selected course.'
              : error.message || 'Failed to create subject.',
        });
        return;
      }
      await writeAcademicAudit(supabase, session, 'subject.created', 'subject', String(data.id), `Created subject: ${parsed.data.name}`);
      res.status(201).json({ subject: data });
      return;
    }
    if (method === 'PATCH' && itemId) {
      const patch: Record<string, unknown> = {};
      if (typeof body.isActive === 'boolean') patch.is_active = body.isActive;
      if (typeof body.name === 'string' && body.name.trim().length >= 2) patch.name = body.name.trim();
      if (typeof body.code === 'string') patch.code = normalizeCodeIdentifier(body.code) || null;
      const { data, error } = await supabase.from('subjects').update(patch).eq('id', itemId).select('*').single();
      if (error || !data) {
        res.status(500).json({ error: error?.message || 'Failed to update subject.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'subject.updated', 'subject', itemId, `Updated subject ${itemId}`);
      res.status(200).json({ subject: data });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { error } = await supabase.from('subjects').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: error.message || 'Failed to delete subject.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'subject.deleted', 'subject', itemId, `Deleted subject ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // CLASSROOMS CRUD
  if (entity === 'classrooms') {
    if (method === 'POST' && !itemId) {
      const parsed = classroomSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid classroom payload.' });
        return;
      }
      const { data, error } = await supabase
        .from('classrooms')
        .insert({
          room_name: parsed.data.roomName,
          building: parsed.data.building,
          capacity: parsed.data.capacity,
          is_active: parsed.data.isActive,
        })
        .select('*')
        .single();
      if (error) {
        res.status(error.code === '23505' ? 409 : 500).json({
          error: error.code === '23505' ? 'Classroom name already exists.' : error.message || 'Failed to add classroom.',
        });
        return;
      }
      await writeAcademicAudit(supabase, session, 'classroom.created', 'classroom', String(data.id), `Added classroom: ${parsed.data.roomName}`);
      res.status(201).json({ classroom: data });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { error } = await supabase.from('classrooms').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: error.message || 'Failed to delete classroom.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'classroom.deleted', 'classroom', itemId, `Deleted classroom ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // BATCHES CRUD
  if (entity === 'batches') {
    if (method === 'POST' && !itemId) {
      const parsed = batchSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid batch payload.' });
        return;
      }
      const code = normalizeCodeIdentifier(parsed.data.batchCode);
      const { data, error } = await supabase
        .from('batches')
        .insert({
          course_id: parsed.data.courseId,
          session_id: parsed.data.sessionId || null,
          name: parsed.data.name,
          batch_code: code || null,
          schedule: parsed.data.schedule || '',
          start_date: parsed.data.startDate || null,
          status: parsed.data.status,
          capacity: parsed.data.capacity,
          room_default: parsed.data.roomDefault || '',
          is_active: parsed.data.isActive,
        })
        .select('*')
        .single();
      if (error) {
        res.status(error.code === '23505' ? 409 : 500).json({
          error: error.code === '23505' ? 'Batch code already in use.' : error.message || 'Failed to create batch.',
        });
        return;
      }
      await writeAcademicAudit(supabase, session, 'batch.created', 'batch', String(data.id), `Created batch: ${parsed.data.name}`);
      res.status(201).json({ batch: data });
      return;
    }
    if (method === 'PATCH' && itemId) {
      const patch: Record<string, unknown> = {};
      if (typeof body.isActive === 'boolean') patch.is_active = body.isActive;
      if (typeof body.status === 'string' && ['planned', 'active', 'completed', 'archived'].includes(body.status)) {
        patch.status = body.status;
      }
      if (typeof body.name === 'string' && body.name.trim().length >= 2) patch.name = body.name.trim();
      if (typeof body.schedule === 'string') patch.schedule = body.schedule.trim();
      if (typeof body.roomDefault === 'string') patch.room_default = body.roomDefault.trim();
      const { data, error } = await supabase.from('batches').update(patch).eq('id', itemId).select('*').single();
      if (error || !data) {
        res.status(500).json({ error: error?.message || 'Failed to update batch.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'batch.updated', 'batch', itemId, `Updated batch ${itemId}`);
      res.status(200).json({ batch: data });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { error } = await supabase.from('batches').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: error.message || 'Failed to delete batch.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'batch.deleted', 'batch', itemId, `Deleted batch ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // STUDENT ENROLLMENTS (batch_students)
  if (entity === 'enrollments') {
    if (method === 'POST' && !itemId) {
      const parsed = batchEnrollmentSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid enrollment payload.' });
        return;
      }
      const { data, error } = await supabase
        .from('batch_students')
        .upsert(
          {
            student_id: parsed.data.studentId,
            batch_id: parsed.data.batchId,
            joined_at: parsed.data.joinedAt || new Date().toISOString().slice(0, 10),
            status: parsed.data.status,
            notes: parsed.data.notes || '',
          },
          { onConflict: 'student_id,batch_id' },
        )
        .select('*')
        .single();
      if (error) {
        res.status(500).json({ error: error.message || 'Failed to enroll student.' });
        return;
      }
      // Keep legacy primary students.batch_id synced for backward compatibility
      if (parsed.data.status === 'active') {
        await supabase.from('students').update({ batch_id: parsed.data.batchId }).eq('id', parsed.data.studentId);
      }
      await writeAcademicAudit(
        supabase,
        session,
        'enrollment.saved',
        'batch_student',
        String(data.id),
        `Enrolled student ${parsed.data.studentId} into batch ${parsed.data.batchId}`,
      );
      res.status(201).json({ enrollment: data });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { data: existing } = await supabase
        .from('batch_students')
        .select('student_id, batch_id')
        .eq('id', itemId)
        .maybeSingle();
      const { error } = await supabase.from('batch_students').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: error.message || 'Failed to remove enrollment.' });
        return;
      }
      if (existing) {
        await supabase
          .from('students')
          .update({ batch_id: null })
          .eq('id', existing.student_id)
          .eq('batch_id', existing.batch_id);
      }
      await writeAcademicAudit(supabase, session, 'enrollment.deleted', 'batch_student', itemId, `Removed enrollment ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // FACULTY ASSIGNMENTS (faculty_assignments)
  if (entity === 'assignments') {
    if (method === 'POST' && !itemId) {
      const parsed = facultyAssignmentSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid assignment payload.' });
        return;
      }
      const { data, error } = await supabase
        .from('faculty_assignments')
        .insert({
          faculty_id: parsed.data.facultyId,
          batch_id: parsed.data.batchId,
          subject_id: parsed.data.subjectId,
          is_primary: parsed.data.isPrimary,
        })
        .select('*')
        .single();
      if (error) {
        res.status(error.code === '23505' ? 409 : 500).json({
          error:
            error.code === '23505'
              ? 'This faculty member is already assigned to that batch and subject.'
              : error.message || 'Failed to assign faculty.',
        });
        return;
      }
      await writeAcademicAudit(
        supabase,
        session,
        'faculty_assignment.created',
        'faculty_assignment',
        String(data.id),
        `Assigned faculty ${parsed.data.facultyId} to batch ${parsed.data.batchId}`,
      );
      res.status(201).json({ assignment: data });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { error } = await supabase.from('faculty_assignments').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: error.message || 'Failed to remove faculty assignment.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'faculty_assignment.deleted', 'faculty_assignment', itemId, `Removed assignment ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // TIMETABLE / CLASS SESSIONS CRUD WITH CONFLICT DETECTION
  if (entity === 'timetable') {
    if ((method === 'POST' && !itemId) || (method === 'PATCH' && itemId)) {
      const parsed = classSessionSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid timetable session.' });
        return;
      }

      const [existingRes, batchesRes, subjectsRes, facultyRes, roomsRes] = await Promise.all([
        supabase.from('class_sessions').select('*'),
        supabase.from('batches').select('id, name'),
        supabase.from('subjects').select('id, name'),
        supabase.from('faculty').select('id, display_name'),
        supabase.from('classrooms').select('id, room_name'),
      ]);

      if (existingRes.error) {
        res.status(500).json({
          error: isMissingSchemaError(existingRes.error)
            ? 'Apply 0008_timetables_and_portals.sql in Supabase first.'
            : existingRes.error.message || 'Failed to verify schedule conflicts.',
        });
        return;
      }

      const bMap = new Map(((batchesRes.data || []) as Array<Record<string, unknown>>).map((r) => [String(r.id), String(r.name)]));
      const sMap = new Map(((subjectsRes.data || []) as Array<Record<string, unknown>>).map((r) => [String(r.id), String(r.name)]));
      const fMap = new Map(((facultyRes.data || []) as Array<Record<string, unknown>>).map((r) => [String(r.id), String(r.display_name)]));
      const rMap = new Map(((roomsRes.data || []) as Array<Record<string, unknown>>).map((r) => [String(r.id), String(r.room_name)]));

      const existingMapped: ClassSessionRecord[] = ((existingRes.data || []) as Array<Record<string, unknown>>).map(
        (cs) => ({
          id: String(cs.id),
          batchId: String(cs.batch_id),
          batchName: bMap.get(String(cs.batch_id)) || 'Batch',
          subjectId: String(cs.subject_id),
          subjectName: sMap.get(String(cs.subject_id)) || 'Subject',
          facultyId: String(cs.faculty_id),
          facultyName: fMap.get(String(cs.faculty_id)) || 'Faculty',
          classroomId: cs.classroom_id ? String(cs.classroom_id) : null,
          roomName: cs.classroom_id ? rMap.get(String(cs.classroom_id)) || 'Room' : 'Room',
          dayOfWeek: Number(cs.day_of_week),
          startTime: normalizeTimeHHMM(String(cs.start_time)),
          endTime: normalizeTimeHHMM(String(cs.end_time)),
          topicNote: String(cs.topic_note || ''),
          isActive: cs.is_active !== false,
        }),
      );

      const conflictCheck = detectTimetableConflict(
        {
          id: itemId,
          batchId: parsed.data.batchId,
          facultyId: parsed.data.facultyId,
          classroomId: parsed.data.classroomId || null,
          dayOfWeek: parsed.data.dayOfWeek,
          startTime: parsed.data.startTime,
          endTime: parsed.data.endTime,
          isActive: parsed.data.isActive,
        },
        existingMapped,
      );

      if (conflictCheck.conflict) {
        res.status(409).json({ error: conflictCheck.reason, code: 'TIMETABLE_CONFLICT' });
        return;
      }

      const actorId = method === 'POST' ? await resolveActorProfileId(supabase, session) : null;
      const dbPayload = {
        batch_id: parsed.data.batchId,
        subject_id: parsed.data.subjectId,
        faculty_id: parsed.data.facultyId,
        classroom_id: parsed.data.classroomId || null,
        day_of_week: parsed.data.dayOfWeek,
        start_time: normalizeTimeHHMM(parsed.data.startTime),
        end_time: normalizeTimeHHMM(parsed.data.endTime),
        topic_note: parsed.data.topicNote || '',
        is_active: parsed.data.isActive,
        ...(method === 'POST' && actorId ? { created_by: actorId } : {}),
      };

      const op =
        method === 'POST'
          ? supabase.from('class_sessions').insert(dbPayload).select('*').single()
          : supabase.from('class_sessions').update(dbPayload).eq('id', itemId!).select('*').single();

      const { data, error } = await op;
      if (error || !data) {
        res.status(500).json({ error: error?.message || 'Failed to save timetable slot.' });
        return;
      }
      await writeAcademicAudit(
        supabase,
        session,
        method === 'POST' ? 'timetable.created' : 'timetable.updated',
        'class_session',
        String(data.id),
        `${method === 'POST' ? 'Scheduled' : 'Updated'} class session (${parsed.data.startTime}–${parsed.data.endTime})`,
      );
      res.status(method === 'POST' ? 201 : 200).json({ classSession: data });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { error } = await supabase.from('class_sessions').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: error.message || 'Failed to delete timetable slot.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'timetable.deleted', 'class_session', itemId, `Deleted timetable session ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // BATCH & PORTAL NOTICES
  if (entity === 'notices') {
    if (method === 'POST' && !itemId) {
      const parsed = portalNoticeSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid notice payload.' });
        return;
      }
      const insertRow: Record<string, unknown> = {
        title: parsed.data.title,
        body: parsed.data.body,
        audience: parsed.data.batchId ? 'students' : parsed.data.audience,
        is_published: parsed.data.isPublished,
        published_at: parsed.data.isPublished ? new Date().toISOString() : null,
        batch_id: parsed.data.batchId || null,
        priority: parsed.data.priority,
      };
      const actorId = await resolveActorProfileId(supabase, session);
      if (actorId) insertRow.created_by = actorId;
      const { data, error } = await supabase.from('notices').insert(insertRow).select('*').single();
      if (error) {
        res.status(500).json({
          error: isMissingSchemaError(error)
            ? 'Apply 0008_timetables_and_portals.sql in Supabase for batch-scoped notices.'
            : error.message || 'Failed to publish notice.',
        });
        return;
      }
      await writeAcademicAudit(supabase, session, 'notice.created', 'notice', String(data.id), `Created notice: ${parsed.data.title}`);
      res.status(201).json({ notice: data });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { error } = await supabase.from('notices').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: error.message || 'Failed to delete notice.' });
        return;
      }
      await writeAcademicAudit(supabase, session, 'notice.deleted', 'notice', itemId, `Deleted notice ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  res.status(404).json({ error: `Academic endpoint not found: /api/admin/academics/${subRoute}` });
}
