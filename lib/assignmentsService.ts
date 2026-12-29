import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveActorProfileId, type AdminSessionPayload } from './serverAuth.js';
import {
  assignmentCreateSchema,
  assignmentUpdateSchema,
  computeSubmissionStatusOnSubmit,
  decodeAndValidateSubmissionFile,
  evaluateSubmissionSchema,
  isAssignmentOverdue,
  normalizeDueDateIso,
  studentSubmissionSchema,
} from '../src/lib/assignmentsValidation.js';
import { validateGoogleDriveUrl } from '../src/lib/materialsValidation.js';
import type {
  AdminAssignmentsOverview,
  AssignmentRecord,
  FacultyBatchSummary,
  StudentAssignmentItem,
  SubmissionRecord,
  SubmissionStatus,
} from '../src/lib/portalTypes.js';

export const SUBMISSIONS_BUCKET = 'sahar-submissions';

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

function isMissingAssignmentsSchema(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204';
}

function normalizeSubmissionStatus(value: unknown): SubmissionStatus {
  if (
    value === 'submitted' ||
    value === 'late' ||
    value === 'evaluated' ||
    value === 'returned'
  ) {
    return value;
  }
  return 'submitted';
}

async function writeAssignmentAudit(
  supabase: SupabaseClient,
  params: {
    actorId: string | null;
    actorRole: 'admin' | 'faculty' | 'student';
    action: string;
    entityType: string;
    entityId: string | null;
    summary: string;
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
      metadata: {},
    });
  } catch {
    // Non-fatal if audit_logs unavailable
  }
}

function mapAssignmentRow(
  row: Record<string, unknown>,
  batchMap: Map<string, string>,
  subjectMap: Map<string, string>,
  facultyMap: Map<string, string>,
  counts?: { total: number; evaluated: number },
): AssignmentRecord {
  const batchId = String(row.batch_id);
  const subjectId = String(row.subject_id);
  const facultyId = row.faculty_id ? String(row.faculty_id) : null;
  return {
    id: String(row.id),
    title: String(row.title || ''),
    description: String(row.description || ''),
    batchId,
    batchName: batchMap.get(batchId) || 'Batch',
    subjectId,
    subjectName: subjectMap.get(subjectId) || 'Subject',
    facultyId,
    facultyName: facultyId ? facultyMap.get(facultyId) || 'Faculty' : 'Administration',
    dueDate: String(row.due_date || ''),
    maxMarks: Number(row.max_marks ?? 20),
    referenceUrl: String(row.reference_url || ''),
    isPublished: row.is_published !== false,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || row.created_at || ''),
    submissionCount: counts?.total,
    evaluatedCount: counts?.evaluated,
  };
}

function mapEvaluationRow(
  row: Record<string, unknown> | undefined,
  facultyMap: Map<string, string>,
): SubmissionRecord['evaluation'] {
  if (!row) return null;
  const fId = row.faculty_id ? String(row.faculty_id) : '';
  return {
    id: String(row.id),
    marks: Number(row.marks ?? 0),
    maxMarks: Number(row.max_marks ?? 20),
    feedback: String(row.feedback || ''),
    evaluatedAt: String(row.evaluated_at || ''),
    evaluatorName: fId ? facultyMap.get(fId) || 'Faculty' : 'Administrator',
  };
}

export async function getStudentAssignments(params: {
  supabase: SupabaseClient;
  studentId: string;
  batchIds: string[];
}): Promise<{ assignments: StudentAssignmentItem[]; migrationPending: boolean }> {
  const { supabase, studentId, batchIds } = params;
  if (batchIds.length === 0) {
    return { assignments: [], migrationPending: false };
  }

  const [asgRes, subRes, batchesRes, subjectsRes, facultyRes] = await Promise.all([
    supabase
      .from('assignments')
      .select('*')
      .in('batch_id', batchIds)
      .eq('is_published', true)
      .order('due_date', { ascending: true })
      .limit(200),
    studentId
      ? supabase
          .from('submissions')
          .select('*')
          .eq('student_id', studentId)
          .limit(300)
      : Promise.resolve({ data: [], error: null }),
    supabase.from('batches').select('id, name').in('id', batchIds),
    supabase.from('subjects').select('id, name'),
    supabase.from('faculty').select('id, display_name'),
  ]);

  if (asgRes.error && isMissingAssignmentsSchema(asgRes.error)) {
    return { assignments: [], migrationPending: true };
  }

  const submissions = (subRes.error ? [] : (subRes.data as Array<Record<string, unknown>>) || []);
  const subIds = submissions.map((s) => String(s.id));
  const evalRes =
    subIds.length > 0
      ? await supabase.from('submission_evaluations').select('*').in('submission_id', subIds)
      : { data: [], error: null };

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

  const evalBySubmissionId = new Map<string, Record<string, unknown>>();
  for (const ev of ((evalRes.error ? [] : evalRes.data) || []) as Array<Record<string, unknown>>) {
    evalBySubmissionId.set(String(ev.submission_id), ev);
  }

  const subByAssignmentId = new Map<string, SubmissionRecord>();
  for (const s of submissions) {
    const id = String(s.id);
    const asgId = String(s.assignment_id);
    subByAssignmentId.set(asgId, {
      id,
      assignmentId: asgId,
      studentId,
      studentName: '',
      admissionNumber: '',
      submissionUrl: String(s.submission_url || ''),
      hasUploadedFile: Boolean(s.submission_path),
      submissionFilename: String(s.submission_filename || ''),
      submissionNotes: String(s.submission_notes || ''),
      status: normalizeSubmissionStatus(s.status),
      submittedAt: String(s.submitted_at || ''),
      updatedAt: String(s.updated_at || s.submitted_at || ''),
      evaluation: mapEvaluationRow(evalBySubmissionId.get(id), facultyMap),
    });
  }

  const now = new Date();
  const assignments: StudentAssignmentItem[] = (
    (asgRes.error ? [] : (asgRes.data as Array<Record<string, unknown>>) || [])
  ).map((row) => {
    const base = mapAssignmentRow(row, batchMap, subjectMap, facultyMap);
    return {
      ...base,
      mySubmission: subByAssignmentId.get(base.id) || null,
      isOverdue: isAssignmentOverdue(base.dueDate, now),
    };
  });

  return { assignments, migrationPending: false };
}

export async function submitStudentAssignment(params: {
  supabase: SupabaseClient;
  profileId: string;
  studentId: string;
  batchIds: string[];
  body: Record<string, unknown>;
}): Promise<{ ok: true; submissionId: string; status: SubmissionStatus } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, studentId, batchIds, body } = params;

  const parsed = studentSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Check your submission details and try again.',
    };
  }
  const input = parsed.data;

  const { data: asgRow, error: asgErr } = await supabase
    .from('assignments')
    .select('id, title, batch_id, due_date, is_published')
    .eq('id', input.assignmentId)
    .maybeSingle();

  if (asgErr) {
    return {
      ok: false,
      status: isMissingAssignmentsSchema(asgErr) ? 503 : 500,
      error: isMissingAssignmentsSchema(asgErr)
        ? 'Apply supabase/migrations/0011_assignments_system.sql first.'
        : asgErr.message || 'Unable to load assignment.',
    };
  }
  if (!asgRow || asgRow.is_published === false) {
    return { ok: false, status: 404, error: 'Assignment not found or unpublished.' };
  }
  if (!batchIds.includes(String(asgRow.batch_id))) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: this assignment does not belong to your enrolled batch.',
    };
  }

  const { data: existingSub } = await supabase
    .from('submissions')
    .select('id, status, submission_path, submission_filename, submission_url')
    .eq('assignment_id', input.assignmentId)
    .eq('student_id', studentId)
    .maybeSingle();

  if (existingSub && existingSub.status === 'evaluated') {
    return {
      ok: false,
      status: 409,
      error: 'This assignment has already been evaluated. Ask your faculty to return it for revision before resubmitting.',
    };
  }

  let normalizedUrl = '';
  if (input.submissionUrl) {
    const check = validateGoogleDriveUrl(input.submissionUrl);
    if (!check.valid || !check.normalizedUrl) {
      return { ok: false, status: 400, error: check.error || 'Enter a valid Google Drive URL.' };
    }
    normalizedUrl = check.normalizedUrl;
  }

  let nextPath = existingSub?.submission_path ? String(existingSub.submission_path) : '';
  let nextFilename = existingSub?.submission_filename ? String(existingSub.submission_filename) : '';
  let oldPathToDelete = '';

  if (input.fileDataUrl) {
    const fileCheck = decodeAndValidateSubmissionFile(input.fileDataUrl);
    if (!fileCheck.ok) {
      return { ok: false, status: 400, error: fileCheck.error };
    }

    const safeFileName = (input.fileName || `homework.${fileCheck.extension}`)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);
    const storagePath = `assignments/${input.assignmentId}/${studentId}-${Date.now()}.${fileCheck.extension}`;

    const uploadRes = await supabase.storage
      .from(SUBMISSIONS_BUCKET)
      .upload(storagePath, fileCheck.bytes, {
        contentType: fileCheck.mimeType,
        upsert: false,
      });

    if (uploadRes.error) {
      return {
        ok: false,
        status: 500,
        error:
          uploadRes.error.message ||
          'Unable to store homework file. Verify migration 0011 bucket setup or submit a Google Drive link.',
      };
    }

    if (nextPath && nextPath !== storagePath) {
      oldPathToDelete = nextPath;
    }
    nextPath = storagePath;
    nextFilename = safeFileName;
  }

  const nextStatus = computeSubmissionStatusOnSubmit(String(asgRow.due_date || ''));
  const nowIso = new Date().toISOString();

  const { data: savedSub, error: saveErr } = await supabase
    .from('submissions')
    .upsert(
      {
        assignment_id: input.assignmentId,
        student_id: studentId,
        submission_url: normalizedUrl,
        submission_path: nextPath,
        submission_filename: nextFilename,
        submission_notes: input.submissionNotes,
        status: nextStatus,
        submitted_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'assignment_id,student_id' },
    )
    .select('id, status')
    .single();

  if (saveErr || !savedSub) {
    return {
      ok: false,
      status: 500,
      error: saveErr?.message || 'Unable to save assignment submission.',
    };
  }

  if (oldPathToDelete) {
    await supabase.storage.from(SUBMISSIONS_BUCKET).remove([oldPathToDelete]).catch(() => undefined);
  }

  await writeAssignmentAudit(supabase, {
    actorId: profileId,
    actorRole: 'student',
    action: 'assignment.submitted',
    entityType: 'submission',
    entityId: String(savedSub.id),
    summary: `Student submitted "${String(asgRow.title || input.assignmentId)}" (${nextStatus})`,
  });

  return {
    ok: true,
    submissionId: String(savedSub.id),
    status: normalizeSubmissionStatus(savedSub.status),
  };
}

export async function getSignedSubmissionFile(params: {
  supabase: SupabaseClient;
  submissionId: string;
  actorRole: 'admin' | 'faculty' | 'student';
  studentId?: string;
  facultyId?: string;
  assignedBatchIds?: string[];
}): Promise<{ ok: true; signedUrl: string; filename: string } | { ok: false; status: number; error: string }> {
  const { supabase, submissionId, actorRole, studentId, facultyId, assignedBatchIds = [] } = params;

  const { data: sub, error: subErr } = await supabase
    .from('submissions')
    .select('id, assignment_id, student_id, submission_path, submission_filename')
    .eq('id', submissionId)
    .maybeSingle();

  if (subErr || !sub) {
    return { ok: false, status: 404, error: 'Submission not found.' };
  }

  if (actorRole === 'student') {
    if (!studentId || String(sub.student_id) !== studentId) {
      return { ok: false, status: 403, error: 'Access denied: you can only download your own submission.' };
    }
  } else if (actorRole === 'faculty') {
    const { data: asg } = await supabase
      .from('assignments')
      .select('id, batch_id, faculty_id')
      .eq('id', String(sub.assignment_id))
      .maybeSingle();
    if (
      !asg ||
      (!assignedBatchIds.includes(String(asg.batch_id)) &&
        String(asg.faculty_id || '') !== (facultyId || ''))
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied: this submission belongs to a batch not assigned to you.',
      };
    }
  }

  const filePath = String(sub.submission_path || '');
  if (!filePath) {
    return { ok: false, status: 404, error: 'No uploaded file attached to this submission.' };
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from(SUBMISSIONS_BUCKET)
    .createSignedUrl(filePath, 120);

  if (signErr || !signed?.signedUrl) {
    return {
      ok: false,
      status: 500,
      error: signErr?.message || 'Unable to generate expiring download link.',
    };
  }

  return {
    ok: true,
    signedUrl: signed.signedUrl,
    filename: String(sub.submission_filename || 'submission'),
  };
}

export async function getFacultyAssignmentsWorkspace(params: {
  supabase: SupabaseClient;
  facultyId: string;
  assignedBatchIds: string[];
  assignedBatches: FacultyBatchSummary[];
}): Promise<{
  batches: FacultyBatchSummary[];
  assignments: AssignmentRecord[];
  submissions: SubmissionRecord[];
  migrationPending: boolean;
}> {
  const { supabase, facultyId, assignedBatchIds, assignedBatches } = params;
  const [asgRes, batchesRes, subjectsRes, facultyRes] = await Promise.all([
    supabase
      .from('assignments')
      .select('*')
      .order('due_date', { ascending: false })
      .limit(250),
    supabase.from('batches').select('id, name'),
    supabase.from('subjects').select('id, name'),
    supabase.from('faculty').select('id, display_name'),
  ]);

  if (asgRes.error && isMissingAssignmentsSchema(asgRes.error)) {
    return {
      batches: assignedBatches,
      assignments: [],
      submissions: [],
      migrationPending: true,
    };
  }

  const assignedSet = new Set(assignedBatchIds);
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

  const scopedAsgRows = ((asgRes.error ? [] : asgRes.data) || []).filter(
    (r: Record<string, unknown>) => {
      const fId = r.faculty_id ? String(r.faculty_id) : '';
      const bId = String(r.batch_id || '');
      return fId === facultyId || assignedSet.has(bId);
    },
  ) as Array<Record<string, unknown>>;

  const asgIds = scopedAsgRows.map((a) => String(a.id));
  const subRes =
    asgIds.length > 0
      ? await supabase
          .from('submissions')
          .select('*')
          .in('assignment_id', asgIds)
          .order('submitted_at', { ascending: false })
          .limit(500)
      : { data: [], error: null };

  const subRows = ((subRes.error ? [] : subRes.data) || []) as Array<Record<string, unknown>>;
  const subIds = subRows.map((s) => String(s.id));
  const studentIds = Array.from(new Set(subRows.map((s) => String(s.student_id))));

  const [evalRes, studentsRes] = await Promise.all([
    subIds.length > 0
      ? supabase.from('submission_evaluations').select('*').in('submission_id', subIds)
      : Promise.resolve({ data: [], error: null }),
    studentIds.length > 0
      ? supabase
          .from('students')
          .select('id, admission_number, profiles(full_name)')
          .in('id', studentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const studentMap = new Map(
    ((studentsRes.error ? [] : studentsRes.data) || []).map((st: Record<string, unknown>) => {
      const pRel = st.profiles as { full_name?: string } | null | undefined;
      return [
        String(st.id),
        {
          fullName: String(pRel?.full_name || 'Student'),
          admissionNumber: String(st.admission_number || ''),
        },
      ];
    }),
  );

  const evalMap = new Map<string, Record<string, unknown>>();
  for (const ev of ((evalRes.error ? [] : evalRes.data) || []) as Array<Record<string, unknown>>) {
    evalMap.set(String(ev.submission_id), ev);
  }

  const countsByAsg = new Map<string, { total: number; evaluated: number }>();
  for (const s of subRows) {
    const asgId = String(s.assignment_id);
    const cur = countsByAsg.get(asgId) || { total: 0, evaluated: 0 };
    cur.total += 1;
    if (s.status === 'evaluated' || evalMap.has(String(s.id))) cur.evaluated += 1;
    countsByAsg.set(asgId, cur);
  }

  const assignments = scopedAsgRows.map((row) =>
    mapAssignmentRow(row, batchMap, subjectMap, facultyMap, countsByAsg.get(String(row.id)) || { total: 0, evaluated: 0 }),
  );
  const asgMetaMap = new Map(assignments.map((a) => [a.id, a]));

  const submissions: SubmissionRecord[] = subRows.map((s) => {
    const id = String(s.id);
    const asgId = String(s.assignment_id);
    const asg = asgMetaMap.get(asgId);
    const stu = studentMap.get(String(s.student_id));
    return {
      id,
      assignmentId: asgId,
      assignmentTitle: asg?.title || 'Assignment',
      batchName: asg?.batchName || 'Batch',
      subjectName: asg?.subjectName || 'Subject',
      dueDate: asg?.dueDate || '',
      maxMarks: asg?.maxMarks || 20,
      studentId: String(s.student_id),
      studentName: stu?.fullName || 'Student',
      admissionNumber: stu?.admissionNumber || '',
      submissionUrl: String(s.submission_url || ''),
      hasUploadedFile: Boolean(s.submission_path),
      submissionFilename: String(s.submission_filename || ''),
      submissionNotes: String(s.submission_notes || ''),
      status: normalizeSubmissionStatus(s.status),
      submittedAt: String(s.submitted_at || ''),
      updatedAt: String(s.updated_at || s.submitted_at || ''),
      evaluation: mapEvaluationRow(evalMap.get(id), facultyMap),
    };
  });

  return {
    batches: assignedBatches,
    assignments,
    submissions,
    migrationPending: false,
  };
}

export async function createFacultyAssignment(params: {
  supabase: SupabaseClient;
  profileId: string;
  facultyId: string;
  assignedBatches: FacultyBatchSummary[];
  body: Record<string, unknown>;
}): Promise<{ ok: true; id: string } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, facultyId, assignedBatches, body } = params;
  const parsed = assignmentCreateSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Check assignment fields and try again.',
    };
  }
  const input = parsed.data;
  const targetBatch = assignedBatches.find((b) => b.batchId === input.batchId);
  if (!facultyId || !targetBatch) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: you can only assign homework to your assigned batches.',
    };
  }
  if (!targetBatch.subjects.some((s) => s.id === input.subjectId)) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: you are not assigned to teach this subject in the selected batch.',
    };
  }

  let refUrl = '';
  if (input.referenceUrl) {
    const check = validateGoogleDriveUrl(input.referenceUrl);
    if (!check.valid || !check.normalizedUrl) {
      return { ok: false, status: 400, error: check.error || 'Invalid Google Drive reference URL.' };
    }
    refUrl = check.normalizedUrl;
  }

  const { data, error } = await supabase
    .from('assignments')
    .insert({
      title: input.title,
      description: input.description,
      batch_id: input.batchId,
      subject_id: input.subjectId,
      faculty_id: facultyId,
      created_by: profileId,
      due_date: normalizeDueDateIso(input.dueDate),
      max_marks: input.maxMarks,
      reference_url: refUrl,
      is_published: input.isPublished,
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      ok: false,
      status: isMissingAssignmentsSchema(error) ? 503 : 500,
      error: isMissingAssignmentsSchema(error)
        ? 'Apply supabase/migrations/0011_assignments_system.sql first.'
        : error?.message || 'Unable to create assignment.',
    };
  }

  await writeAssignmentAudit(supabase, {
    actorId: profileId,
    actorRole: 'faculty',
    action: 'assignment.created',
    entityType: 'assignment',
    entityId: String(data.id),
    summary: `Created assignment "${input.title}" for ${targetBatch.batchName}`,
  });

  return { ok: true, id: String(data.id) };
}

export async function updateFacultyAssignment(params: {
  supabase: SupabaseClient;
  profileId: string;
  facultyId: string;
  assignedBatches: FacultyBatchSummary[];
  assignmentId: string;
  body: Record<string, unknown>;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, facultyId, assignedBatches, assignmentId, body } = params;

  const { data: existing, error: fetchErr } = await supabase
    .from('assignments')
    .select('*')
    .eq('id', assignmentId)
    .maybeSingle();

  if (fetchErr) {
    return {
      ok: false,
      status: isMissingAssignmentsSchema(fetchErr) ? 503 : 500,
      error: fetchErr.message || 'Unable to load assignment.',
    };
  }
  if (!existing) {
    return { ok: false, status: 404, error: 'Assignment not found.' };
  }
  if (!facultyId || String(existing.faculty_id || '') !== facultyId) {
    return { ok: false, status: 403, error: 'Access denied: you can only modify your own assignments.' };
  }

  const parsed = assignmentUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Invalid assignment update.',
    };
  }
  const patchInput = parsed.data;
  const nextBatchId = patchInput.batchId || String(existing.batch_id);
  const nextSubjectId = patchInput.subjectId || String(existing.subject_id);
  const targetBatch = assignedBatches.find((b) => b.batchId === nextBatchId);
  if (!targetBatch || !targetBatch.subjects.some((s) => s.id === nextSubjectId)) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: batch and subject must belong to your faculty assignments.',
    };
  }

  const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patchInput.title !== undefined) dbPatch.title = patchInput.title;
  if (patchInput.description !== undefined) dbPatch.description = patchInput.description;
  if (patchInput.batchId !== undefined) dbPatch.batch_id = patchInput.batchId;
  if (patchInput.subjectId !== undefined) dbPatch.subject_id = patchInput.subjectId;
  if (patchInput.dueDate !== undefined) dbPatch.due_date = normalizeDueDateIso(patchInput.dueDate);
  if (patchInput.maxMarks !== undefined) dbPatch.max_marks = patchInput.maxMarks;
  if (patchInput.isPublished !== undefined) dbPatch.is_published = patchInput.isPublished;
  if (patchInput.referenceUrl !== undefined) {
    if (!patchInput.referenceUrl) {
      dbPatch.reference_url = '';
    } else {
      const check = validateGoogleDriveUrl(patchInput.referenceUrl);
      if (!check.valid || !check.normalizedUrl) {
        return { ok: false, status: 400, error: check.error || 'Invalid Google Drive URL.' };
      }
      dbPatch.reference_url = check.normalizedUrl;
    }
  }

  const { error: updErr } = await supabase.from('assignments').update(dbPatch).eq('id', assignmentId);
  if (updErr) {
    return { ok: false, status: 500, error: updErr.message || 'Unable to update assignment.' };
  }

  await writeAssignmentAudit(supabase, {
    actorId: profileId,
    actorRole: 'faculty',
    action: 'assignment.updated',
    entityType: 'assignment',
    entityId: assignmentId,
    summary: `Updated assignment "${String(patchInput.title || existing.title)}"`,
  });

  return { ok: true };
}

export async function deleteFacultyAssignment(params: {
  supabase: SupabaseClient;
  profileId: string;
  facultyId: string;
  assignmentId: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, facultyId, assignmentId } = params;

  const { data: existing, error: fetchErr } = await supabase
    .from('assignments')
    .select('id, title, faculty_id')
    .eq('id', assignmentId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { ok: false, status: 404, error: 'Assignment not found.' };
  }
  if (!facultyId || String(existing.faculty_id || '') !== facultyId) {
    return { ok: false, status: 403, error: 'Access denied: you can only delete your own assignments.' };
  }

  const { error: delErr } = await supabase.from('assignments').delete().eq('id', assignmentId);
  if (delErr) {
    return { ok: false, status: 500, error: delErr.message || 'Unable to delete assignment.' };
  }

  await writeAssignmentAudit(supabase, {
    actorId: profileId,
    actorRole: 'faculty',
    action: 'assignment.deleted',
    entityType: 'assignment',
    entityId: assignmentId,
    summary: `Deleted assignment "${String(existing.title || assignmentId)}"`,
  });

  return { ok: true };
}

export async function evaluateSubmissionRecord(params: {
  supabase: SupabaseClient;
  profileId: string | null;
  actorRole: 'admin' | 'faculty';
  facultyId: string | null;
  assignedBatchIds: string[];
  body: Record<string, unknown>;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, actorRole, facultyId, assignedBatchIds, body } = params;

  const parsed = evaluateSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Check evaluation marks and feedback.',
    };
  }
  const input = parsed.data;

  const { data: subRow, error: subErr } = await supabase
    .from('submissions')
    .select('id, assignment_id, student_id')
    .eq('id', input.submissionId)
    .maybeSingle();

  if (subErr || !subRow) {
    return { ok: false, status: 404, error: 'Submission not found.' };
  }

  const { data: asgRow } = await supabase
    .from('assignments')
    .select('id, title, batch_id, faculty_id, max_marks')
    .eq('id', String(subRow.assignment_id))
    .maybeSingle();

  if (!asgRow) {
    return { ok: false, status: 404, error: 'Parent assignment not found.' };
  }

  if (actorRole === 'faculty') {
    const allowed =
      assignedBatchIds.includes(String(asgRow.batch_id)) ||
      (facultyId && String(asgRow.faculty_id || '') === facultyId);
    if (!allowed) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied: you cannot evaluate submissions outside your assigned batches.',
      };
    }
  }

  const maxMarks = Number(asgRow.max_marks ?? 20);
  if (input.marks > maxMarks) {
    return {
      ok: false,
      status: 400,
      error: `Awarded marks (${input.marks}) cannot exceed assignment maximum marks (${maxMarks}).`,
    };
  }

  const nowIso = new Date().toISOString();
  const { error: evalErr } = await supabase.from('submission_evaluations').upsert(
    {
      submission_id: input.submissionId,
      marks: input.marks,
      max_marks: maxMarks,
      feedback: input.feedback,
      faculty_id: facultyId,
      evaluated_by: profileId,
      evaluated_at: nowIso,
      updated_at: nowIso,
    },
    { onConflict: 'submission_id' },
  );

  if (evalErr) {
    return {
      ok: false,
      status: 500,
      error: evalErr.message || 'Unable to save submission evaluation.',
    };
  }

  const { error: stErr } = await supabase
    .from('submissions')
    .update({ status: input.status, updated_at: nowIso })
    .eq('id', input.submissionId);

  if (stErr) {
    return {
      ok: false,
      status: 500,
      error: stErr.message || 'Saved evaluation but failed to update submission status.',
    };
  }

  await writeAssignmentAudit(supabase, {
    actorId: profileId,
    actorRole,
    action: 'submission.evaluated',
    entityType: 'submission',
    entityId: input.submissionId,
    summary: `Evaluated submission for "${String(asgRow.title)}" (${input.marks}/${maxMarks}, status: ${input.status})`,
  });

  return { ok: true };
}

export async function handleAdminAssignmentsRoute(params: {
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
      error: 'Assignments oversight requires Supabase PostgreSQL credentials on the server.',
    });
    return;
  }

  const parts = subRoute.split('/').filter(Boolean);
  const head = parts[0] || '';
  const itemId = head && head !== 'overview' && head !== 'evaluate' && head !== 'submissions' ? head : parts[1];

  const readParam = (key: string): string => {
    const v = query[key];
    if (typeof v === 'string') return v.trim();
    if (Array.isArray(v) && typeof v[0] === 'string') return v[0].trim();
    return '';
  };

  // GET /api/admin/assignments or /api/admin/assignments/overview
  if (method === 'GET' && (subRoute === '' || head === 'overview')) {
    const batchFilter = readParam('batchId');

    let asgQuery = supabase
      .from('assignments')
      .select('*')
      .order('due_date', { ascending: false })
      .limit(250);
    if (batchFilter) asgQuery = asgQuery.eq('batch_id', batchFilter);

    const [asgRes, batchesRes, subjectsRes, facultyRes] = await Promise.all([
      asgQuery,
      supabase.from('batches').select('id, name, batch_code').order('name', { ascending: true }),
      supabase.from('subjects').select('id, name, course_id').order('name', { ascending: true }),
      supabase.from('faculty').select('id, display_name, subject').order('display_name', { ascending: true }),
    ]);

    const migrationRequired = isMissingAssignmentsSchema(asgRes.error);
    const batchMap = new Map<string, string>();
    const batches = ((batchesRes.error ? [] : batchesRes.data) || []).map((b: Record<string, unknown>) => {
      const id = String(b.id);
      const name = String(b.name || 'Batch');
      batchMap.set(id, name);
      return { id, name, batchCode: String(b.batch_code || '') };
    });
    const subjectMap = new Map<string, string>();
    const subjects = ((subjectsRes.error ? [] : subjectsRes.data) || []).map((s: Record<string, unknown>) => {
      const id = String(s.id);
      const name = String(s.name || 'Subject');
      subjectMap.set(id, name);
      return { id, name, courseId: String(s.course_id || '') };
    });
    const facultyMap = new Map<string, string>();
    const faculty = ((facultyRes.error ? [] : facultyRes.data) || []).map((f: Record<string, unknown>) => {
      const id = String(f.id);
      const displayName = String(f.display_name || 'Faculty');
      facultyMap.set(id, displayName);
      return { id, displayName, subject: String(f.subject || '') };
    });

    const asgRows = ((asgRes.error ? [] : asgRes.data) || []) as Array<Record<string, unknown>>;
    const asgIds = asgRows.map((a) => String(a.id));

    const subRes =
      !migrationRequired && asgIds.length > 0
        ? await supabase
            .from('submissions')
            .select('*')
            .in('assignment_id', asgIds)
            .order('submitted_at', { ascending: false })
            .limit(400)
        : { data: [], error: null };

    const subRows = ((subRes.error ? [] : subRes.data) || []) as Array<Record<string, unknown>>;
    const subIds = subRows.map((s) => String(s.id));
    const studentIds = Array.from(new Set(subRows.map((s) => String(s.student_id))));

    const [evalRes, studentsRes] = await Promise.all([
      subIds.length > 0
        ? supabase.from('submission_evaluations').select('*').in('submission_id', subIds)
        : Promise.resolve({ data: [], error: null }),
      studentIds.length > 0
        ? supabase.from('students').select('id, admission_number, profiles(full_name)').in('id', studentIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const studentMap = new Map(
      ((studentsRes.error ? [] : studentsRes.data) || []).map((st: Record<string, unknown>) => {
        const pRel = st.profiles as { full_name?: string } | null | undefined;
        return [
          String(st.id),
          {
            fullName: String(pRel?.full_name || 'Student'),
            admissionNumber: String(st.admission_number || ''),
          },
        ];
      }),
    );

    const evalMap = new Map<string, Record<string, unknown>>();
    for (const ev of ((evalRes.error ? [] : evalRes.data) || []) as Array<Record<string, unknown>>) {
      evalMap.set(String(ev.submission_id), ev);
    }

    const countsByAsg = new Map<string, { total: number; evaluated: number }>();
    for (const s of subRows) {
      const asgId = String(s.assignment_id);
      const cur = countsByAsg.get(asgId) || { total: 0, evaluated: 0 };
      cur.total += 1;
      if (s.status === 'evaluated' || evalMap.has(String(s.id))) cur.evaluated += 1;
      countsByAsg.set(asgId, cur);
    }

    const assignments = asgRows.map((r) =>
      mapAssignmentRow(r, batchMap, subjectMap, facultyMap, countsByAsg.get(String(r.id)) || { total: 0, evaluated: 0 }),
    );
    const asgMetaMap = new Map(assignments.map((a) => [a.id, a]));

    const submissions: SubmissionRecord[] = subRows.map((s) => {
      const id = String(s.id);
      const asgId = String(s.assignment_id);
      const asg = asgMetaMap.get(asgId);
      const stu = studentMap.get(String(s.student_id));
      return {
        id,
        assignmentId: asgId,
        assignmentTitle: asg?.title || 'Assignment',
        batchName: asg?.batchName || 'Batch',
        subjectName: asg?.subjectName || 'Subject',
        dueDate: asg?.dueDate || '',
        maxMarks: asg?.maxMarks || 20,
        studentId: String(s.student_id),
        studentName: stu?.fullName || 'Student',
        admissionNumber: stu?.admissionNumber || '',
        submissionUrl: String(s.submission_url || ''),
        hasUploadedFile: Boolean(s.submission_path),
        submissionFilename: String(s.submission_filename || ''),
        submissionNotes: String(s.submission_notes || ''),
        status: normalizeSubmissionStatus(s.status),
        submittedAt: String(s.submitted_at || ''),
        updatedAt: String(s.updated_at || s.submitted_at || ''),
        evaluation: mapEvaluationRow(evalMap.get(id), facultyMap),
      };
    });

    const payload: AdminAssignmentsOverview = {
      batches,
      subjects,
      faculty,
      assignments,
      submissions,
      migrationRequired,
      migrationNote: migrationRequired
        ? 'Apply supabase/migrations/0011_assignments_system.sql in Supabase SQL Editor to enable assignments and submissions.'
        : undefined,
    };
    res.status(200).json(payload);
    return;
  }

  // GET /api/admin/assignments/submissions/:id/file
  if (method === 'GET' && head === 'submissions' && parts[1] && parts[2] === 'file') {
    const fileRes = await getSignedSubmissionFile({
      supabase,
      submissionId: parts[1],
      actorRole: 'admin',
    });
    if (!fileRes.ok) {
      res.status(fileRes.status).json({ error: fileRes.error });
      return;
    }
    res.status(200).json({ signedUrl: fileRes.signedUrl, filename: fileRes.filename });
    return;
  }

  // POST /api/admin/assignments/evaluate
  if (method === 'POST' && head === 'evaluate') {
    const actorId = await resolveActorProfileId(supabase, session);
    const evalRes = await evaluateSubmissionRecord({
      supabase,
      profileId: actorId,
      actorRole: 'admin',
      facultyId: null,
      assignedBatchIds: [],
      body,
    });
    if (!evalRes.ok) {
      res.status(evalRes.status).json({ error: evalRes.error });
      return;
    }
    res.status(200).json({ ok: true });
    return;
  }

  // POST /api/admin/assignments
  if (method === 'POST' && subRoute === '') {
    const parsed = assignmentCreateSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Check assignment fields.',
      });
      return;
    }
    const input = parsed.data;
    let refUrl = '';
    if (input.referenceUrl) {
      const check = validateGoogleDriveUrl(input.referenceUrl);
      if (!check.valid || !check.normalizedUrl) {
        res.status(400).json({ error: check.error || 'Invalid Google Drive URL.' });
        return;
      }
      refUrl = check.normalizedUrl;
    }

    const actorId = await resolveActorProfileId(supabase, session);
    const { data, error } = await supabase
      .from('assignments')
      .insert({
        title: input.title,
        description: input.description,
        batch_id: input.batchId,
        subject_id: input.subjectId,
        faculty_id: input.facultyId || null,
        created_by: actorId,
        due_date: normalizeDueDateIso(input.dueDate),
        max_marks: input.maxMarks,
        reference_url: refUrl,
        is_published: input.isPublished,
      })
      .select('id')
      .single();

    if (error || !data) {
      res.status(isMissingAssignmentsSchema(error) ? 503 : 500).json({
        error: isMissingAssignmentsSchema(error)
          ? 'Apply supabase/migrations/0011_assignments_system.sql first.'
          : error?.message || 'Unable to create assignment.',
      });
      return;
    }

    await writeAssignmentAudit(supabase, {
      actorId,
      actorRole: 'admin',
      action: 'assignment.created',
      entityType: 'assignment',
      entityId: String(data.id),
      summary: `Admin created assignment "${input.title}"`,
    });

    res.status(201).json({ ok: true, id: String(data.id) });
    return;
  }

  // PATCH /api/admin/assignments/:id
  if (method === 'PATCH' && itemId) {
    const parsed = assignmentUpdateSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
      return;
    }
    const patchInput = parsed.data;
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patchInput.title !== undefined) dbPatch.title = patchInput.title;
    if (patchInput.description !== undefined) dbPatch.description = patchInput.description;
    if (patchInput.batchId !== undefined) dbPatch.batch_id = patchInput.batchId;
    if (patchInput.subjectId !== undefined) dbPatch.subject_id = patchInput.subjectId;
    if (patchInput.dueDate !== undefined) dbPatch.due_date = normalizeDueDateIso(patchInput.dueDate);
    if (patchInput.maxMarks !== undefined) dbPatch.max_marks = patchInput.maxMarks;
    if (patchInput.isPublished !== undefined) dbPatch.is_published = patchInput.isPublished;
    if (patchInput.referenceUrl !== undefined) {
      if (!patchInput.referenceUrl) {
        dbPatch.reference_url = '';
      } else {
        const check = validateGoogleDriveUrl(patchInput.referenceUrl);
        if (!check.valid || !check.normalizedUrl) {
          res.status(400).json({ error: check.error || 'Invalid Google Drive URL.' });
          return;
        }
        dbPatch.reference_url = check.normalizedUrl;
      }
    }

    const { error } = await supabase.from('assignments').update(dbPatch).eq('id', itemId);
    if (error) {
      res.status(500).json({ error: error.message || 'Unable to update assignment.' });
      return;
    }

    const actorId = await resolveActorProfileId(supabase, session);
    await writeAssignmentAudit(supabase, {
      actorId,
      actorRole: 'admin',
      action: 'assignment.updated',
      entityType: 'assignment',
      entityId: itemId,
      summary: `Admin updated assignment (${itemId})`,
    });

    res.status(200).json({ ok: true });
    return;
  }

  // DELETE /api/admin/assignments/:id
  if (method === 'DELETE' && itemId) {
    const { data: existing } = await supabase
      .from('assignments')
      .select('id, title')
      .eq('id', itemId)
      .maybeSingle();
    if (!existing) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }

    const { error } = await supabase.from('assignments').delete().eq('id', itemId);
    if (error) {
      res.status(500).json({ error: error.message || 'Unable to delete assignment.' });
      return;
    }

    const actorId = await resolveActorProfileId(supabase, session);
    await writeAssignmentAudit(supabase, {
      actorId,
      actorRole: 'admin',
      action: 'assignment.deleted',
      entityType: 'assignment',
      entityId: itemId,
      summary: `Admin deleted assignment "${String(existing.title || itemId)}"`,
    });

    res.status(200).json({ ok: true });
    return;
  }

  res.status(404).json({ error: `Assignments endpoint not found: /api/admin/assignments/${subRoute}` });
}
