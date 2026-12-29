import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveActorProfileId, type AdminSessionPayload } from './serverAuth.js';
import {
  adminExamReviewSchema,
  computeAttemptExpiresAt,
  computeRemainingSeconds,
  examCreateSchema,
  examQuestionSchema,
  examTemplateSchema,
  examTemplateUpdateSchema,
  examUpdateSchema,
  gradeExamAttempt,
  isAttemptExpired,
  normalizeOptionIdList,
  offlineMarksEntrySchema,
  saveExamAnswerSchema,
  stripQuestionAnswerKey,
} from '../src/lib/examsValidation.js';
import type {
  AdminExamsOverview,
  ExamAnswerReviewItem,
  ExamAttemptSummary,
  ExamOption,
  ExamRecord,
  ExamStatus,
  ExamSubjectConfig,
  ExamTemplateRecord,
  ExamTemplateSection,
  ExamType,
  FacultyBatchSummary,
  FacultyExamQuestion,
  FacultyExamsWorkspace,
  FacultyMarksWorkspace,
  QuestionType,
  StudentBatchSummary,
  StudentCbtSessionPayload,
  StudentExamItem,
  StudentExamReviewPayload,
  StudentMarkRow,
  StudentMarkStatus,
  StudentResultsWorkspace,
  StudentTestsWorkspace,
} from '../src/lib/portalTypes.js';

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

function isMissingExamsSchema(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204';
}

function normalizeExamType(val: unknown): ExamType {
  return val === 'offline' ? 'offline' : 'online';
}

function normalizeExamStatus(val: unknown): ExamStatus {
  if (
    val === 'draft' ||
    val === 'scheduled' ||
    val === 'live' ||
    val === 'completed' ||
    val === 'submitted_for_approval' ||
    val === 'approved' ||
    val === 'returned'
  ) {
    return val;
  }
  return 'draft';
}

function normalizeMarkStatus(val: unknown): StudentMarkStatus {
  if (val === 'submitted' || val === 'approved' || val === 'returned') {
    return val;
  }
  return 'draft';
}

function normalizeQuestionType(val: unknown): QuestionType {
  return val === 'multiple_choice' ? 'multiple_choice' : 'single_choice';
}

function parseOptionsJson(raw: unknown): ExamOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const id = String(obj.id || `opt-${idx + 1}`).trim();
      const label = String(obj.label || String.fromCharCode(65 + idx)).trim();
      const text = String(obj.text || '').trim();
      return { id, label, text };
    })
    .filter((o) => o.id && o.text);
}

function parseSectionsJson(raw: unknown, subjectMap: Map<string, string>): ExamTemplateSection[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const subjectId = obj.subjectId ? String(obj.subjectId) : null;
    return {
      title: String(obj.title || 'Section'),
      subjectId,
      subjectName: subjectId ? subjectMap.get(subjectId) || 'Subject' : undefined,
      questionCount: Number(obj.questionCount ?? 10),
      marksPerQuestion: Number(obj.marksPerQuestion ?? 4),
      negativeMarks: Number(obj.negativeMarks ?? 0),
    };
  });
}

async function writeExamAudit(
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

function mapTemplateRow(
  row: Record<string, unknown>,
  batchMap: Map<string, string>,
  subjectMap: Map<string, string>,
): ExamTemplateRecord {
  const batchId = String(row.batch_id);
  const subjectId = row.subject_id ? String(row.subject_id) : null;
  return {
    id: String(row.id),
    batchId,
    batchName: batchMap.get(batchId) || 'Batch',
    courseId: row.course_id ? String(row.course_id) : null,
    subjectId,
    subjectName: subjectId ? subjectMap.get(subjectId) || 'All Subjects' : 'All Subjects',
    name: String(row.name || 'Exam Template'),
    description: String(row.description || ''),
    examType: normalizeExamType(row.exam_type),
    defaultDurationMinutes: Number(row.default_duration_minutes ?? 60),
    defaultMarksPerQuestion: Number(row.default_marks_per_question ?? 4),
    defaultNegativeMarks: Number(row.default_negative_marks ?? 1),
    sections: parseSectionsJson(row.sections, subjectMap),
    instructions: String(row.instructions || ''),
    isDefault: Boolean(row.is_default),
    facultyId: row.faculty_id ? String(row.faculty_id) : null,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || row.created_at || ''),
  };
}

function mapExamRow(params: {
  row: Record<string, unknown>;
  batchMap: Map<string, string>;
  templateMap: Map<string, string>;
  facultyMap: Map<string, string>;
  subjectsByExam: Map<string, ExamSubjectConfig[]>;
  questionCountMap: Map<string, number>;
  attemptStatsMap: Map<string, { total: number; submitted: number }>;
}): ExamRecord {
  const id = String(params.row.id);
  const batchId = String(params.row.batch_id);
  const templateId = params.row.template_id ? String(params.row.template_id) : null;
  const facultyId = params.row.faculty_id ? String(params.row.faculty_id) : null;
  const stats = params.attemptStatsMap.get(id) || { total: 0, submitted: 0 };
  return {
    id,
    title: String(params.row.title || 'Examination'),
    description: String(params.row.description || ''),
    examType: normalizeExamType(params.row.exam_type),
    templateId,
    templateName: templateId ? params.templateMap.get(templateId) || null : null,
    batchId,
    batchName: params.batchMap.get(batchId) || 'Batch',
    sessionId: params.row.session_id ? String(params.row.session_id) : null,
    examDate: String(params.row.exam_date || ''),
    startsAt: params.row.starts_at ? String(params.row.starts_at) : null,
    endsAt: params.row.ends_at ? String(params.row.ends_at) : null,
    durationMinutes: Number(params.row.duration_minutes ?? 60),
    totalMarks: Number(params.row.total_marks ?? 100),
    passingMarks: Number(params.row.passing_marks ?? 0),
    instructions: String(params.row.instructions || ''),
    status: normalizeExamStatus(params.row.status),
    showResultsImmediately: params.row.show_results_immediately !== false,
    facultyId,
    facultyName: facultyId ? params.facultyMap.get(facultyId) || 'Faculty' : 'Administration',
    subjects: params.subjectsByExam.get(id) || [],
    questionCount: params.questionCountMap.get(id) || 0,
    attemptCount: stats.total,
    submittedCount: stats.submitted,
    createdAt: String(params.row.created_at || ''),
    updatedAt: String(params.row.updated_at || params.row.created_at || ''),
  };
}

function mapQuestionRow(
  row: Record<string, unknown>,
  subjectMap: Map<string, string>,
): FacultyExamQuestion {
  const subjectId = row.subject_id ? String(row.subject_id) : null;
  return {
    id: String(row.id),
    examinationId: String(row.examination_id),
    subjectId,
    subjectName: subjectId ? subjectMap.get(subjectId) || 'General' : 'General',
    questionOrder: Number(row.question_order ?? 1),
    questionType: normalizeQuestionType(row.question_type),
    questionText: String(row.question_text || ''),
    options: parseOptionsJson(row.options),
    correctOptionIds: normalizeOptionIdList(row.correct_option_ids),
    marks: Number(row.marks ?? 4),
    negativeMarks: Number(row.negative_marks ?? 0),
    explanation: String(row.explanation || ''),
    createdAt: String(row.created_at || ''),
  };
}

function mapAttemptRow(
  row: Record<string, unknown>,
  studentMeta?: { fullName: string; admissionNumber: string },
): ExamAttemptSummary {
  const rawStatus = String(row.status || 'in_progress');
  const status =
    rawStatus === 'submitted' || rawStatus === 'expired' ? rawStatus : 'in_progress';
  return {
    id: String(row.id),
    examinationId: String(row.examination_id),
    studentId: String(row.student_id),
    studentName: studentMeta?.fullName,
    admissionNumber: studentMeta?.admissionNumber,
    startedAt: String(row.started_at || ''),
    expiresAt: String(row.expires_at || ''),
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    status,
    autoScore: Number(row.auto_score ?? 0),
    correctCount: Number(row.correct_count ?? 0),
    wrongCount: Number(row.wrong_count ?? 0),
    unansweredCount: Number(row.unanswered_count ?? 0),
  };
}

async function fetchLookupMaps(supabase: SupabaseClient) {
  const [batchesRes, subjectsRes, facultyRes] = await Promise.all([
    supabase.from('batches').select('id, name, batch_code, course_id, session_id').order('name'),
    supabase.from('subjects').select('id, name, course_id').order('name'),
    supabase.from('faculty').select('id, display_name, subject').order('display_name'),
  ]);

  const batchMap = new Map<string, string>();
  const batchCourseMap = new Map<string, { courseId: string | null; sessionId: string | null }>();
  const batches = ((batchesRes.error ? [] : batchesRes.data) || []).map((b: Record<string, unknown>) => {
    const id = String(b.id);
    const name = String(b.name || 'Batch');
    batchMap.set(id, name);
    batchCourseMap.set(id, {
      courseId: b.course_id ? String(b.course_id) : null,
      sessionId: b.session_id ? String(b.session_id) : null,
    });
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

  return { batches, batchMap, batchCourseMap, subjects, subjectMap, faculty, facultyMap };
}

async function hydrateExamCollections(params: {
  supabase: SupabaseClient;
  examRows: Array<Record<string, unknown>>;
  batchMap: Map<string, string>;
  templateMap: Map<string, string>;
  subjectMap: Map<string, string>;
  facultyMap: Map<string, string>;
}) {
  const { supabase, examRows, batchMap, templateMap, subjectMap, facultyMap } = params;
  const examIds = examRows.map((e) => String(e.id));

  if (examIds.length === 0) {
    return {
      examinations: [] as ExamRecord[],
      questionsByExam: {} as Record<string, FacultyExamQuestion[]>,
      attemptsByExam: {} as Record<string, ExamAttemptSummary[]>,
    };
  }

  const [esRes, qRes, attRes] = await Promise.all([
    supabase.from('exam_subjects').select('*').in('examination_id', examIds),
    supabase
      .from('exam_questions')
      .select('*')
      .in('examination_id', examIds)
      .order('question_order', { ascending: true }),
    supabase
      .from('exam_attempts')
      .select('*')
      .in('examination_id', examIds)
      .order('started_at', { ascending: false }),
  ]);

  const subjectsByExam = new Map<string, ExamSubjectConfig[]>();
  for (const row of ((esRes.error ? [] : esRes.data) || []) as Array<Record<string, unknown>>) {
    const examId = String(row.examination_id);
    const subId = String(row.subject_id);
    const arr = subjectsByExam.get(examId) || [];
    arr.push({
      id: String(row.id),
      examinationId: examId,
      subjectId: subId,
      subjectName: subjectMap.get(subId) || 'Subject',
      maxMarks: Number(row.max_marks ?? 100),
    });
    subjectsByExam.set(examId, arr);
  }

  const questionCountMap = new Map<string, number>();
  const questionsByExam: Record<string, FacultyExamQuestion[]> = {};
  for (const qRow of ((qRes.error ? [] : qRes.data) || []) as Array<Record<string, unknown>>) {
    const examId = String(qRow.examination_id);
    questionCountMap.set(examId, (questionCountMap.get(examId) || 0) + 1);
    const mapped = mapQuestionRow(qRow, subjectMap);
    questionsByExam[examId] = questionsByExam[examId] || [];
    questionsByExam[examId].push(mapped);
  }

  const attemptRows = ((attRes.error ? [] : attRes.data) || []) as Array<Record<string, unknown>>;
  const studentIds = Array.from(new Set(attemptRows.map((a) => String(a.student_id))));
  const studentsRes =
    studentIds.length > 0
      ? await supabase
          .from('students')
          .select('id, admission_number, profiles(full_name)')
          .in('id', studentIds)
      : { data: [], error: null };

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

  const attemptStatsMap = new Map<string, { total: number; submitted: number }>();
  const attemptsByExam: Record<string, ExamAttemptSummary[]> = {};
  for (const aRow of attemptRows) {
    const examId = String(aRow.examination_id);
    const cur = attemptStatsMap.get(examId) || { total: 0, submitted: 0 };
    cur.total += 1;
    if (aRow.status === 'submitted' || aRow.status === 'expired') cur.submitted += 1;
    attemptStatsMap.set(examId, cur);

    const mapped = mapAttemptRow(aRow, studentMap.get(String(aRow.student_id)));
    attemptsByExam[examId] = attemptsByExam[examId] || [];
    attemptsByExam[examId].push(mapped);
  }

  const examinations = examRows.map((row) =>
    mapExamRow({
      row,
      batchMap,
      templateMap,
      facultyMap,
      subjectsByExam,
      questionCountMap,
      attemptStatsMap,
    }),
  );

  return { examinations, questionsByExam, attemptsByExam };
}

/**
 * Authoritatively finalizes & grades an online CBT attempt and syncs student_marks.
 */
async function finalizeExamAttempt(params: {
  supabase: SupabaseClient;
  examRow: Record<string, unknown>;
  attemptRow: Record<string, unknown>;
  studentId: string;
  profileId: string | null;
  markExpired: boolean;
}): Promise<{
  attempt: ExamAttemptSummary;
  grade: ReturnType<typeof gradeExamAttempt>;
  questions: Array<Record<string, unknown>>;
  answerMap: Map<string, { selectedOptionIds: string[]; isMarkedForReview: boolean }>;
}> {
  const { supabase, examRow, attemptRow, studentId, profileId, markExpired } = params;
  const examId = String(examRow.id);
  const attemptId = String(attemptRow.id);

  const [qRes, ansRes, esRes] = await Promise.all([
    supabase
      .from('exam_questions')
      .select('*')
      .eq('examination_id', examId)
      .order('question_order', { ascending: true }),
    supabase.from('exam_answers').select('*').eq('attempt_id', attemptId),
    supabase.from('exam_subjects').select('*').eq('examination_id', examId),
  ]);

  const qRows = ((qRes.error ? [] : qRes.data) || []) as Array<Record<string, unknown>>;
  const ansRows = ((ansRes.error ? [] : ansRes.data) || []) as Array<Record<string, unknown>>;
  const esRows = ((esRes.error ? [] : esRes.data) || []) as Array<Record<string, unknown>>;

  const selectedByQ = new Map<string, string[]>();
  const answerMetaMap = new Map<string, { selectedOptionIds: string[]; isMarkedForReview: boolean }>();
  for (const a of ansRows) {
    const qId = String(a.question_id);
    const sel = normalizeOptionIdList(a.selected_option_ids);
    selectedByQ.set(qId, sel);
    answerMetaMap.set(qId, {
      selectedOptionIds: sel,
      isMarkedForReview: Boolean(a.is_marked_for_review),
    });
  }

  const scoreable = qRows.map((q) => ({
    id: String(q.id),
    subjectId: q.subject_id ? String(q.subject_id) : null,
    questionType: normalizeQuestionType(q.question_type),
    correctOptionIds: normalizeOptionIdList(q.correct_option_ids),
    marks: Number(q.marks ?? 4),
    negativeMarks: Number(q.negative_marks ?? 0),
  }));

  const grade = gradeExamAttempt(scoreable, selectedByQ);
  const nowIso = new Date().toISOString();
  const nextStatus = markExpired ? 'expired' : 'submitted';

  // Persist graded per-question marks back onto exam_answers
  for (const pq of grade.perQuestion) {
    const existing = answerMetaMap.get(pq.questionId);
    await supabase.from('exam_answers').upsert(
      {
        attempt_id: attemptId,
        question_id: pq.questionId,
        selected_option_ids: existing?.selectedOptionIds || [],
        is_marked_for_review: Boolean(existing?.isMarkedForReview),
        is_correct: pq.isCorrect,
        marks_awarded: pq.marksAwarded,
        updated_at: nowIso,
      },
      { onConflict: 'attempt_id,question_id' },
    );
  }

  const { data: updatedAttempt } = await supabase
    .from('exam_attempts')
    .update({
      status: nextStatus,
      submitted_at: nowIso,
      auto_score: grade.totalScore,
      correct_count: grade.correctCount,
      wrong_count: grade.wrongCount,
      unanswered_count: grade.unansweredCount,
      updated_at: nowIso,
    })
    .eq('id', attemptId)
    .select('*')
    .single();

  // Sync into student_marks as 'submitted' so Faculty/Admin oversight & Phase 8 Report Cards stay unified
  if (esRows.length > 0) {
    const hasSubjectMappedQuestions = Object.keys(grade.subjectTotals).length > 0;
    for (const es of esRows) {
      const esId = String(es.id);
      const subId = String(es.subject_id);
      const maxM = Number(es.max_marks ?? 100);
      let rawSubjectScore = 0;
      if (hasSubjectMappedQuestions && grade.subjectTotals[subId] !== undefined) {
        rawSubjectScore = grade.subjectTotals[subId];
      } else if (esRows.length === 1) {
        rawSubjectScore = grade.totalScore;
      } else {
        continue;
      }
      const clampedScore = Math.max(0, Math.min(maxM, rawSubjectScore));
      await supabase.from('student_marks').upsert(
        {
          examination_id: examId,
          exam_subject_id: esId,
          student_id: studentId,
          obtained_marks: clampedScore,
          remarks: `Auto-graded CBT score (${grade.totalScore}/${grade.maxScore})`,
          entered_by: profileId,
          status: 'submitted',
          updated_at: nowIso,
        },
        { onConflict: 'exam_subject_id,student_id' },
      );
    }
  }

  await writeExamAudit(supabase, {
    actorId: profileId,
    actorRole: 'student',
    action: markExpired ? 'exam.cbt_expired' : 'exam.cbt_submitted',
    entityType: 'exam_attempt',
    entityId: attemptId,
    summary: `CBT attempt ${nextStatus} for "${String(examRow.title || examId)}" (score: ${grade.totalScore}/${grade.maxScore})`,
  });

  return {
    attempt: mapAttemptRow((updatedAttempt || { ...attemptRow, status: nextStatus, submitted_at: nowIso, auto_score: grade.totalScore, correct_count: grade.correctCount, wrong_count: grade.wrongCount, unanswered_count: grade.unansweredCount }) as Record<string, unknown>),
    grade,
    questions: qRows,
    answerMap: answerMetaMap,
  };
}

function isResultsReleasedForExam(examRow: Record<string, unknown>): boolean {
  const status = normalizeExamStatus(examRow.status);
  if (status === 'completed' || status === 'submitted_for_approval' || status === 'approved') {
    return true;
  }
  return examRow.show_results_immediately !== false;
}

function buildReviewItems(params: {
  questions: Array<Record<string, unknown>>;
  answerMap: Map<string, { selectedOptionIds: string[]; isMarkedForReview: boolean }>;
  subjectMap: Map<string, string>;
}): ExamAnswerReviewItem[] {
  return params.questions.map((q) => {
    const qId = String(q.id);
    const ans = params.answerMap.get(qId);
    const selected = ans?.selectedOptionIds || [];
    const correct = normalizeOptionIdList(q.correct_option_ids);
    const marks = Number(q.marks ?? 4);
    const negativeMarks = Number(q.negative_marks ?? 0);
    const subId = q.subject_id ? String(q.subject_id) : null;
    const isExact =
      selected.length > 0 &&
      selected.length === correct.length &&
      selected.every((id, i) => id === correct[i]);
    const marksAwarded = selected.length === 0 ? 0 : isExact ? marks : -Math.abs(negativeMarks);
    return {
      questionId: qId,
      questionOrder: Number(q.question_order ?? 1),
      questionType: normalizeQuestionType(q.question_type),
      questionText: String(q.question_text || ''),
      subjectName: subId ? params.subjectMap.get(subId) || 'General' : 'General',
      options: parseOptionsJson(q.options),
      selectedOptionIds: selected,
      correctOptionIds: correct,
      isMarkedForReview: Boolean(ans?.isMarkedForReview),
      isCorrect: isExact,
      marksAwarded,
      maxMarks: marks,
      negativeMarks,
      explanation: String(q.explanation || ''),
    };
  });
}

/* =========================== FACULTY WORKSPACE & ACTIONS =========================== */

export async function getFacultyExamsWorkspace(params: {
  supabase: SupabaseClient;
  facultyId: string;
  assignedBatchIds: string[];
  assignedBatches: FacultyBatchSummary[];
}): Promise<FacultyExamsWorkspace> {
  const { supabase, facultyId, assignedBatchIds, assignedBatches } = params;
  const { batchMap, subjectMap, facultyMap } = await fetchLookupMaps(supabase);

  const [tplRes, examRes] = await Promise.all([
    supabase
      .from('exam_templates')
      .select('*')
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('examinations')
      .select('*')
      .order('exam_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  if ((tplRes.error && isMissingExamsSchema(tplRes.error)) || (examRes.error && isMissingExamsSchema(examRes.error))) {
    return {
      batches: assignedBatches,
      templates: [],
      examinations: [],
      questionsByExam: {},
      attemptsByExam: {},
      migrationPending: true,
    };
  }

  const assignedSet = new Set(assignedBatchIds);
  const templates = ((tplRes.error ? [] : tplRes.data) || [])
    .filter((t: Record<string, unknown>) => assignedSet.has(String(t.batch_id)))
    .map((t: Record<string, unknown>) => mapTemplateRow(t, batchMap, subjectMap));

  const templateMap = new Map(templates.map((t) => [t.id, t.name]));

  const scopedExams = ((examRes.error ? [] : examRes.data) || []).filter((e: Record<string, unknown>) => {
    const fId = e.faculty_id ? String(e.faculty_id) : '';
    const bId = String(e.batch_id || '');
    return fId === facultyId || assignedSet.has(bId);
  }) as Array<Record<string, unknown>>;

  const hydrated = await hydrateExamCollections({
    supabase,
    examRows: scopedExams,
    batchMap,
    templateMap,
    subjectMap,
    facultyMap,
  });

  return {
    batches: assignedBatches,
    templates,
    examinations: hydrated.examinations,
    questionsByExam: hydrated.questionsByExam,
    attemptsByExam: hydrated.attemptsByExam,
    migrationPending: false,
  };
}

export async function saveExamTemplateRecord(params: {
  supabase: SupabaseClient;
  profileId: string | null;
  actorRole: 'admin' | 'faculty';
  facultyId: string | null;
  assignedBatches: FacultyBatchSummary[];
  templateId?: string;
  body: Record<string, unknown>;
}): Promise<{ ok: true; id: string } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, actorRole, facultyId, assignedBatches, templateId, body } = params;

  if (templateId) {
    const { data: existing, error: fetchErr } = await supabase
      .from('exam_templates')
      .select('*')
      .eq('id', templateId)
      .maybeSingle();
    if (fetchErr) {
      return {
        ok: false,
        status: isMissingExamsSchema(fetchErr) ? 503 : 500,
        error: fetchErr.message || 'Unable to load exam template.',
      };
    }
    if (!existing) return { ok: false, status: 404, error: 'Exam template not found.' };
    if (
      actorRole === 'faculty' &&
      !assignedBatches.some((b) => b.batchId === String(existing.batch_id))
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied: you can only manage templates for your assigned batches.',
      };
    }

    const parsed = examTemplateUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        status: 400,
        error: parsed.error.issues[0]?.message || 'Check template details.',
      };
    }
    const input = parsed.data;
    const nextBatchId = input.batchId || String(existing.batch_id);
    if (actorRole === 'faculty' && !assignedBatches.some((b) => b.batchId === nextBatchId)) {
      return { ok: false, status: 403, error: 'Access denied: batch is not assigned to you.' };
    }

    if (input.isDefault) {
      await supabase
        .from('exam_templates')
        .update({ is_default: false })
        .eq('batch_id', nextBatchId)
        .neq('id', templateId);
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.batchId !== undefined) patch.batch_id = input.batchId;
    if (input.subjectId !== undefined) patch.subject_id = input.subjectId || null;
    if (input.name !== undefined) patch.name = input.name;
    if (input.description !== undefined) patch.description = input.description;
    if (input.examType !== undefined) patch.exam_type = input.examType;
    if (input.defaultDurationMinutes !== undefined) patch.default_duration_minutes = input.defaultDurationMinutes;
    if (input.defaultMarksPerQuestion !== undefined) patch.default_marks_per_question = input.defaultMarksPerQuestion;
    if (input.defaultNegativeMarks !== undefined) patch.default_negative_marks = input.defaultNegativeMarks;
    if (input.sections !== undefined) patch.sections = input.sections;
    if (input.instructions !== undefined) patch.instructions = input.instructions;
    if (input.isDefault !== undefined) patch.is_default = input.isDefault;

    const { error: updErr } = await supabase.from('exam_templates').update(patch).eq('id', templateId);
    if (updErr) {
      return { ok: false, status: 500, error: updErr.message || 'Unable to update exam template.' };
    }
    await writeExamAudit(supabase, {
      actorId: profileId,
      actorRole,
      action: 'exam_template.updated',
      entityType: 'exam_template',
      entityId: templateId,
      summary: `Updated batch exam template "${String(input.name || existing.name)}"`,
    });
    return { ok: true, id: templateId };
  }

  const parsed = examTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Check batch template fields.',
    };
  }
  const input = parsed.data;
  if (actorRole === 'faculty' && !assignedBatches.some((b) => b.batchId === input.batchId)) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: you can only create templates for your assigned batches.',
    };
  }

  const { data: batchRow } = await supabase
    .from('batches')
    .select('id, course_id')
    .eq('id', input.batchId)
    .maybeSingle();

  if (input.isDefault) {
    await supabase.from('exam_templates').update({ is_default: false }).eq('batch_id', input.batchId);
  }

  const { data, error } = await supabase
    .from('exam_templates')
    .insert({
      batch_id: input.batchId,
      course_id: batchRow?.course_id || null,
      subject_id: input.subjectId || null,
      name: input.name,
      description: input.description,
      exam_type: input.examType,
      default_duration_minutes: input.defaultDurationMinutes,
      default_marks_per_question: input.defaultMarksPerQuestion,
      default_negative_marks: input.defaultNegativeMarks,
      sections: input.sections,
      instructions: input.instructions,
      is_default: input.isDefault,
      faculty_id: facultyId,
      created_by: profileId,
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      ok: false,
      status: isMissingExamsSchema(error) ? 503 : 500,
      error: isMissingExamsSchema(error)
        ? 'Apply supabase/migrations/0012_examinations_cbt.sql first.'
        : error?.message || 'Unable to save exam template.',
    };
  }

  await writeExamAudit(supabase, {
    actorId: profileId,
    actorRole,
    action: 'exam_template.created',
    entityType: 'exam_template',
    entityId: String(data.id),
    summary: `Created batch exam template "${input.name}"`,
  });
  return { ok: true, id: String(data.id) };
}

export async function deleteExamTemplateRecord(params: {
  supabase: SupabaseClient;
  profileId: string | null;
  actorRole: 'admin' | 'faculty';
  assignedBatches: FacultyBatchSummary[];
  templateId: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, actorRole, assignedBatches, templateId } = params;
  const { data: existing } = await supabase
    .from('exam_templates')
    .select('id, name, batch_id')
    .eq('id', templateId)
    .maybeSingle();
  if (!existing) return { ok: false, status: 404, error: 'Exam template not found.' };
  if (
    actorRole === 'faculty' &&
    !assignedBatches.some((b) => b.batchId === String(existing.batch_id))
  ) {
    return { ok: false, status: 403, error: 'Access denied.' };
  }
  const { error } = await supabase.from('exam_templates').delete().eq('id', templateId);
  if (error) return { ok: false, status: 500, error: error.message || 'Unable to delete template.' };
  await writeExamAudit(supabase, {
    actorId: profileId,
    actorRole,
    action: 'exam_template.deleted',
    entityType: 'exam_template',
    entityId: templateId,
    summary: `Deleted exam template "${String(existing.name)}"`,
  });
  return { ok: true };
}

export async function createExaminationRecord(params: {
  supabase: SupabaseClient;
  profileId: string | null;
  actorRole: 'admin' | 'faculty';
  facultyId: string | null;
  assignedBatches: FacultyBatchSummary[];
  body: Record<string, unknown>;
}): Promise<{ ok: true; id: string } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, actorRole, facultyId, assignedBatches, body } = params;
  const parsed = examCreateSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Check examination details and try again.',
    };
  }
  const input = parsed.data;

  if (actorRole === 'faculty') {
    const targetBatch = assignedBatches.find((b) => b.batchId === input.batchId);
    if (!facultyId || !targetBatch) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied: you can only create examinations for your assigned batches.',
      };
    }
    if (input.status === 'approved') {
      return {
        ok: false,
        status: 403,
        error: 'Faculty cannot approve or finalize examinations. Only Admin can approve.',
      };
    }
  }

  const { data: batchRow } = await supabase
    .from('batches')
    .select('id, session_id')
    .eq('id', input.batchId)
    .maybeSingle();

  const { data: inserted, error } = await supabase
    .from('examinations')
    .insert({
      title: input.title,
      description: input.description,
      exam_type: input.examType,
      template_id: input.templateId || null,
      batch_id: input.batchId,
      session_id: input.sessionId || batchRow?.session_id || null,
      exam_date: input.examDate,
      starts_at: input.startsAt || null,
      ends_at: input.endsAt || null,
      duration_minutes: input.durationMinutes,
      total_marks: input.totalMarks,
      passing_marks: input.passingMarks,
      instructions: input.instructions,
      status: actorRole === 'faculty' && input.status === 'approved' ? 'submitted_for_approval' : input.status,
      show_results_immediately: input.showResultsImmediately,
      faculty_id: actorRole === 'faculty' ? facultyId : input.facultyId || null,
      created_by: profileId,
    })
    .select('id')
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      status: isMissingExamsSchema(error) ? 503 : 500,
      error: isMissingExamsSchema(error)
        ? 'Apply supabase/migrations/0012_examinations_cbt.sql first.'
        : error?.message || 'Unable to create examination.',
    };
  }

  const examId = String(inserted.id);
  const { error: subErr } = await supabase.from('exam_subjects').insert(
    input.subjects.map((s) => ({
      examination_id: examId,
      subject_id: s.subjectId,
      max_marks: s.maxMarks,
    })),
  );

  if (subErr) {
    await supabase.from('examinations').delete().eq('id', examId);
    return { ok: false, status: 500, error: subErr.message || 'Unable to attach subjects to examination.' };
  }

  await writeExamAudit(supabase, {
    actorId: profileId,
    actorRole,
    action: 'examination.created',
    entityType: 'examination',
    entityId: examId,
    summary: `Created ${input.examType} examination "${input.title}" (${input.totalMarks} marks, ${input.durationMinutes} min)`,
  });

  return { ok: true, id: examId };
}

export async function updateExaminationRecord(params: {
  supabase: SupabaseClient;
  profileId: string | null;
  actorRole: 'admin' | 'faculty';
  facultyId: string | null;
  assignedBatchIds: string[];
  examId: string;
  body: Record<string, unknown>;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, actorRole, facultyId, assignedBatchIds, examId, body } = params;

  const { data: existing, error: fetchErr } = await supabase
    .from('examinations')
    .select('*')
    .eq('id', examId)
    .maybeSingle();

  if (fetchErr) {
    return {
      ok: false,
      status: isMissingExamsSchema(fetchErr) ? 503 : 500,
      error: fetchErr.message || 'Unable to load examination.',
    };
  }
  if (!existing) return { ok: false, status: 404, error: 'Examination not found.' };

  if (actorRole === 'faculty') {
    const allowed =
      assignedBatchIds.includes(String(existing.batch_id)) ||
      (facultyId && String(existing.faculty_id || '') === facultyId);
    if (!allowed) {
      return { ok: false, status: 403, error: 'Access denied: examination outside assigned batches.' };
    }
    if (existing.status === 'approved') {
      return {
        ok: false,
        status: 409,
        error: 'This examination is approved and locked. Ask Admin to return it before editing.',
      };
    }
  }

  const parsed = examUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Invalid examination update.',
    };
  }
  const input = parsed.data;
  if (actorRole === 'faculty' && input.status === 'approved') {
    return {
      ok: false,
      status: 403,
      error: 'Faculty cannot approve or finalize examination results.',
    };
  }
  if (actorRole === 'faculty' && input.batchId && !assignedBatchIds.includes(input.batchId)) {
    return { ok: false, status: 403, error: 'Access denied for target batch.' };
  }

  const nextTotal = input.totalMarks ?? Number(existing.total_marks ?? 100);
  const nextPassing = input.passingMarks ?? Number(existing.passing_marks ?? 0);
  if (nextPassing > nextTotal) {
    return { ok: false, status: 400, error: 'Passing marks cannot exceed total marks.' };
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.examType !== undefined) patch.exam_type = input.examType;
  if (input.batchId !== undefined) patch.batch_id = input.batchId;
  if (input.examDate !== undefined) patch.exam_date = input.examDate;
  if (input.startsAt !== undefined) patch.starts_at = input.startsAt;
  if (input.endsAt !== undefined) patch.ends_at = input.endsAt;
  if (input.durationMinutes !== undefined) patch.duration_minutes = input.durationMinutes;
  if (input.totalMarks !== undefined) patch.total_marks = input.totalMarks;
  if (input.passingMarks !== undefined) patch.passing_marks = input.passingMarks;
  if (input.instructions !== undefined) patch.instructions = input.instructions;
  if (input.status !== undefined) patch.status = input.status;
  if (input.showResultsImmediately !== undefined) {
    patch.show_results_immediately = input.showResultsImmediately;
  }

  const { error: updErr } = await supabase.from('examinations').update(patch).eq('id', examId);
  if (updErr) return { ok: false, status: 500, error: updErr.message || 'Unable to update exam.' };

  if (input.subjects) {
    for (const s of input.subjects) {
      await supabase.from('exam_subjects').upsert(
        {
          examination_id: examId,
          subject_id: s.subjectId,
          max_marks: s.maxMarks,
        },
        { onConflict: 'examination_id,subject_id' },
      );
    }
  }

  await writeExamAudit(supabase, {
    actorId: profileId,
    actorRole,
    action: 'examination.updated',
    entityType: 'examination',
    entityId: examId,
    summary: `Updated examination "${String(input.title || existing.title)}" (status: ${String(input.status || existing.status)})`,
  });

  return { ok: true };
}

export async function deleteExaminationRecord(params: {
  supabase: SupabaseClient;
  profileId: string | null;
  actorRole: 'admin' | 'faculty';
  facultyId: string | null;
  assignedBatchIds: string[];
  examId: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, actorRole, facultyId, assignedBatchIds, examId } = params;
  const { data: existing } = await supabase
    .from('examinations')
    .select('id, title, batch_id, faculty_id, status')
    .eq('id', examId)
    .maybeSingle();
  if (!existing) return { ok: false, status: 404, error: 'Examination not found.' };

  if (actorRole === 'faculty') {
    const allowed =
      assignedBatchIds.includes(String(existing.batch_id)) ||
      (facultyId && String(existing.faculty_id || '') === facultyId);
    if (!allowed) return { ok: false, status: 403, error: 'Access denied.' };
    if (existing.status === 'approved') {
      return { ok: false, status: 409, error: 'Approved examinations cannot be deleted by faculty.' };
    }
  }

  const { error } = await supabase.from('examinations').delete().eq('id', examId);
  if (error) return { ok: false, status: 500, error: error.message || 'Unable to delete exam.' };

  await writeExamAudit(supabase, {
    actorId: profileId,
    actorRole,
    action: 'examination.deleted',
    entityType: 'examination',
    entityId: examId,
    summary: `Deleted examination "${String(existing.title)}"`,
  });
  return { ok: true };
}

export async function saveExamQuestionsRecord(params: {
  supabase: SupabaseClient;
  profileId: string | null;
  actorRole: 'admin' | 'faculty';
  facultyId: string | null;
  assignedBatchIds: string[];
  examId: string;
  questionId?: string;
  body: Record<string, unknown>;
}): Promise<{ ok: true; ids: string[] } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, actorRole, facultyId, assignedBatchIds, examId, questionId, body } = params;

  const { data: examRow, error: examErr } = await supabase
    .from('examinations')
    .select('id, title, batch_id, faculty_id, status')
    .eq('id', examId)
    .maybeSingle();

  if (examErr) {
    return {
      ok: false,
      status: isMissingExamsSchema(examErr) ? 503 : 500,
      error: examErr.message || 'Unable to load examination.',
    };
  }
  if (!examRow) return { ok: false, status: 404, error: 'Examination not found.' };

  if (actorRole === 'faculty') {
    const allowed =
      assignedBatchIds.includes(String(examRow.batch_id)) ||
      (facultyId && String(examRow.faculty_id || '') === facultyId);
    if (!allowed) return { ok: false, status: 403, error: 'Access denied: batch not assigned to you.' };
    if (examRow.status === 'approved') {
      return { ok: false, status: 409, error: 'Approved examinations cannot be modified by faculty.' };
    }
  }

  // Support both bulk upload `{ questions: [...] }` and single question save
  const rawList: Array<Record<string, unknown>> = Array.isArray(body.questions)
    ? (body.questions as Array<Record<string, unknown>>)
    : [body];

  if (rawList.length === 0) {
    return { ok: false, status: 400, error: 'Provide at least one question.' };
  }

  const parsedItems = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const parsed = examQuestionSchema.safeParse(rawList[i]);
    if (!parsed.success) {
      return {
        ok: false,
        status: 400,
        error: `Question ${i + 1}: ${parsed.error.issues[0]?.message || 'Check options and marks.'}`,
      };
    }
    parsedItems.push(parsed.data);
  }

  const { count: currentCount } = await supabase
    .from('exam_questions')
    .select('id', { count: 'exact', head: true })
    .eq('examination_id', examId);

  let nextOrder = (currentCount ?? 0) + 1;
  const savedIds: string[] = [];

  for (const item of parsedItems) {
    const targetQId = questionId || item.questionId;
    if (targetQId) {
      const updatePatch: Record<string, unknown> = {
        subject_id: item.subjectId ?? null,
        question_type: item.questionType,
        question_text: item.questionText,
        options: item.options,
        correct_option_ids: item.correctOptionIds,
        marks: item.marks,
        negative_marks: item.negativeMarks,
        explanation: item.explanation,
        updated_at: new Date().toISOString(),
      };
      if (item.questionOrder !== undefined) {
        updatePatch.question_order = item.questionOrder;
      }
      const { error: updErr } = await supabase
        .from('exam_questions')
        .update(updatePatch)
        .eq('id', targetQId)
        .eq('examination_id', examId);
      if (updErr) {
        return { ok: false, status: 500, error: updErr.message || 'Unable to update question.' };
      }
      savedIds.push(targetQId);
    } else {
      const { data: insertedQ, error: insErr } = await supabase
        .from('exam_questions')
        .insert({
          examination_id: examId,
          subject_id: item.subjectId ?? null,
          question_order: item.questionOrder ?? nextOrder,
          question_type: item.questionType,
          question_text: item.questionText,
          options: item.options,
          correct_option_ids: item.correctOptionIds,
          marks: item.marks,
          negative_marks: item.negativeMarks,
          explanation: item.explanation,
          created_by: profileId,
        })
        .select('id')
        .single();
      if (insErr || !insertedQ) {
        return { ok: false, status: 500, error: insErr?.message || 'Unable to save question.' };
      }
      savedIds.push(String(insertedQ.id));
      nextOrder += 1;
    }
  }

  await writeExamAudit(supabase, {
    actorId: profileId,
    actorRole,
    action: questionId ? 'exam_question.updated' : 'exam_question.saved',
    entityType: 'examination',
    entityId: examId,
    summary: `Saved ${savedIds.length} CBT question(s) on "${String(examRow.title)}"`,
  });

  return { ok: true, ids: savedIds };
}

export async function deleteExamQuestionRecord(params: {
  supabase: SupabaseClient;
  profileId: string | null;
  actorRole: 'admin' | 'faculty';
  facultyId: string | null;
  assignedBatchIds: string[];
  examId: string;
  questionId: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, actorRole, facultyId, assignedBatchIds, examId, questionId } = params;
  const { data: examRow } = await supabase
    .from('examinations')
    .select('id, title, batch_id, faculty_id, status')
    .eq('id', examId)
    .maybeSingle();
  if (!examRow) return { ok: false, status: 404, error: 'Examination not found.' };

  if (actorRole === 'faculty') {
    const allowed =
      assignedBatchIds.includes(String(examRow.batch_id)) ||
      (facultyId && String(examRow.faculty_id || '') === facultyId);
    if (!allowed) return { ok: false, status: 403, error: 'Access denied.' };
    if (examRow.status === 'approved') {
      return { ok: false, status: 409, error: 'Approved examinations cannot be modified.' };
    }
  }

  const { error } = await supabase
    .from('exam_questions')
    .delete()
    .eq('id', questionId)
    .eq('examination_id', examId);
  if (error) return { ok: false, status: 500, error: error.message || 'Unable to delete question.' };

  await writeExamAudit(supabase, {
    actorId: profileId,
    actorRole,
    action: 'exam_question.deleted',
    entityType: 'exam_question',
    entityId: questionId,
    summary: `Removed CBT question from "${String(examRow.title)}"`,
  });
  return { ok: true };
}

export async function getFacultyMarksWorkspace(params: {
  supabase: SupabaseClient;
  facultyId: string;
  assignedBatchIds: string[];
  assignedBatches: FacultyBatchSummary[];
  roster: Array<{ id: string; fullName: string; admissionNumber: string; batchId: string }>;
  requestedExamId?: string;
}): Promise<FacultyMarksWorkspace> {
  const { supabase, facultyId, assignedBatchIds, assignedBatches, roster, requestedExamId } = params;
  const { batchMap, subjectMap, facultyMap } = await fetchLookupMaps(supabase);

  const [tplRes, examRes] = await Promise.all([
    supabase.from('exam_templates').select('id, name'),
    supabase
      .from('examinations')
      .select('*')
      .order('exam_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  if (examRes.error && isMissingExamsSchema(examRes.error)) {
    return {
      batches: assignedBatches,
      examinations: [],
      selectedExamId: null,
      roster: [],
      marks: [],
      cbtAttempts: [],
      migrationPending: true,
    };
  }

  const assignedSet = new Set(assignedBatchIds);
  const templateMap = new Map(
    ((tplRes.error ? [] : tplRes.data) || []).map((t: Record<string, unknown>) => [
      String(t.id),
      String(t.name || 'Template'),
    ]),
  );

  const scopedExams = ((examRes.error ? [] : examRes.data) || []).filter((e: Record<string, unknown>) => {
    const fId = e.faculty_id ? String(e.faculty_id) : '';
    const bId = String(e.batch_id || '');
    return fId === facultyId || assignedSet.has(bId);
  }) as Array<Record<string, unknown>>;

  const hydrated = await hydrateExamCollections({
    supabase,
    examRows: scopedExams,
    batchMap,
    templateMap,
    subjectMap,
    facultyMap,
  });

  const selectedExam =
    (requestedExamId && hydrated.examinations.find((e) => e.id === requestedExamId)) ||
    hydrated.examinations[0] ||
    null;

  if (!selectedExam) {
    return {
      batches: assignedBatches,
      examinations: hydrated.examinations,
      selectedExamId: null,
      roster: [],
      marks: [],
      cbtAttempts: [],
      migrationPending: false,
    };
  }

  const batchRoster = roster
    .filter((r) => r.batchId === selectedExam.batchId)
    .map((r) => ({
      studentId: r.id,
      studentName: r.fullName,
      admissionNumber: r.admissionNumber,
    }));

  const marksRes = await supabase
    .from('student_marks')
    .select('*')
    .eq('examination_id', selectedExam.id);

  const markByKey = new Map<string, Record<string, unknown>>();
  for (const m of ((marksRes.error ? [] : marksRes.data) || []) as Array<Record<string, unknown>>) {
    markByKey.set(`${String(m.exam_subject_id)}:${String(m.student_id)}`, m);
  }

  const marks: StudentMarkRow[] = [];
  for (const es of selectedExam.subjects) {
    for (const stu of batchRoster) {
      const existing = markByKey.get(`${es.id}:${stu.studentId}`);
      marks.push({
        id: existing ? String(existing.id) : null,
        examinationId: selectedExam.id,
        examTitle: selectedExam.title,
        examType: selectedExam.examType,
        examDate: selectedExam.examDate,
        examSubjectId: es.id,
        subjectId: es.subjectId,
        subjectName: es.subjectName,
        maxMarks: es.maxMarks,
        studentId: stu.studentId,
        studentName: stu.studentName,
        admissionNumber: stu.admissionNumber,
        obtainedMarks: existing ? Number(existing.obtained_marks) : null,
        remarks: existing ? String(existing.remarks || '') : '',
        status: existing ? normalizeMarkStatus(existing.status) : 'draft',
        updatedAt: existing ? String(existing.updated_at || '') : null,
      });
    }
  }

  return {
    batches: assignedBatches,
    examinations: hydrated.examinations,
    selectedExamId: selectedExam.id,
    roster: batchRoster,
    marks,
    cbtAttempts: hydrated.attemptsByExam[selectedExam.id] || [],
    migrationPending: false,
  };
}

export async function saveFacultyStudentMarks(params: {
  supabase: SupabaseClient;
  profileId: string;
  facultyId: string;
  assignedBatchIds: string[];
  body: Record<string, unknown>;
}): Promise<{ ok: true; savedCount: number } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, facultyId, assignedBatchIds, body } = params;
  const parsed = offlineMarksEntrySchema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || 'Check marks entries and try again.',
    };
  }
  const input = parsed.data;

  const { data: examRow } = await supabase
    .from('examinations')
    .select('id, title, batch_id, faculty_id, status')
    .eq('id', input.examinationId)
    .maybeSingle();

  if (!examRow) return { ok: false, status: 404, error: 'Examination not found.' };
  const allowed =
    assignedBatchIds.includes(String(examRow.batch_id)) ||
    (facultyId && String(examRow.faculty_id || '') === facultyId);
  if (!allowed) {
    return { ok: false, status: 403, error: 'Access denied: examination outside your assigned batches.' };
  }
  if (examRow.status === 'approved') {
    return {
      ok: false,
      status: 409,
      error: 'Results have already been approved and locked by Admin.',
    };
  }

  const [esRes, enrollRes] = await Promise.all([
    supabase.from('exam_subjects').select('id, max_marks').eq('examination_id', input.examinationId),
    supabase
      .from('batch_students')
      .select('student_id')
      .eq('batch_id', String(examRow.batch_id))
      .eq('status', 'active'),
  ]);

  const maxMarksBySubject = new Map(
    ((esRes.error ? [] : esRes.data) || []).map((r: Record<string, unknown>) => [
      String(r.id),
      Number(r.max_marks ?? 100),
    ]),
  );
  const enrolledSet = new Set(
    ((enrollRes.error ? [] : enrollRes.data) || []).map((r: Record<string, unknown>) =>
      String(r.student_id),
    ),
  );

  for (const entry of input.entries) {
    const maxAllowed = maxMarksBySubject.get(entry.examSubjectId);
    if (maxAllowed === undefined) {
      return { ok: false, status: 400, error: 'Subject does not belong to this examination.' };
    }
    if (!enrolledSet.has(entry.studentId)) {
      return { ok: false, status: 403, error: 'Student is not actively enrolled in the exam batch.' };
    }
    if (entry.obtainedMarks > maxAllowed) {
      return {
        ok: false,
        status: 400,
        error: `Obtained marks (${entry.obtainedMarks}) cannot exceed subject maximum (${maxAllowed}).`,
      };
    }
  }

  const nextStatus = input.submitForApproval ? 'submitted' : 'draft';
  const nowIso = new Date().toISOString();

  const rows = input.entries.map((e) => ({
    examination_id: input.examinationId,
    exam_subject_id: e.examSubjectId,
    student_id: e.studentId,
    obtained_marks: e.obtainedMarks,
    remarks: e.remarks || '',
    entered_by: profileId,
    status: nextStatus,
    updated_at: nowIso,
  }));

  const { error: upsertErr } = await supabase
    .from('student_marks')
    .upsert(rows, { onConflict: 'exam_subject_id,student_id' });

  if (upsertErr) {
    return { ok: false, status: 500, error: upsertErr.message || 'Unable to save student marks.' };
  }

  if (input.submitForApproval) {
    await supabase
      .from('examinations')
      .update({ status: 'submitted_for_approval', updated_at: nowIso })
      .eq('id', input.examinationId)
      .neq('status', 'approved');
  }

  await writeExamAudit(supabase, {
    actorId: profileId,
    actorRole: 'faculty',
    action: input.submitForApproval ? 'marks.submitted_for_approval' : 'marks.saved_draft',
    entityType: 'examination',
    entityId: input.examinationId,
    summary: `Saved ${rows.length} mark entry(s) for "${String(examRow.title)}" (${nextStatus})`,
  });

  return { ok: true, savedCount: rows.length };
}

/* =========================== STUDENT CBT & RESULTS ENDPOINTS =========================== */

export async function getStudentTestsWorkspace(params: {
  supabase: SupabaseClient;
  studentId: string;
  batches: StudentBatchSummary[];
}): Promise<StudentTestsWorkspace> {
  const { supabase, studentId, batches } = params;
  const batchIds = batches.map((b) => b.id);
  if (batchIds.length === 0) {
    return { batches, exams: [], migrationPending: false };
  }

  const { batchMap, subjectMap, facultyMap } = await fetchLookupMaps(supabase);
  const [tplRes, examRes] = await Promise.all([
    supabase.from('exam_templates').select('id, name'),
    supabase
      .from('examinations')
      .select('*')
      .in('batch_id', batchIds)
      .neq('status', 'draft')
      .order('exam_date', { ascending: false })
      .limit(150),
  ]);

  if (examRes.error && isMissingExamsSchema(examRes.error)) {
    return { batches, exams: [], migrationPending: true };
  }

  const templateMap = new Map(
    ((tplRes.error ? [] : tplRes.data) || []).map((t: Record<string, unknown>) => [
      String(t.id),
      String(t.name || 'Template'),
    ]),
  );

  const examRows = ((examRes.error ? [] : examRes.data) || []) as Array<Record<string, unknown>>;
  const examIds = examRows.map((e) => String(e.id));
  const [esRes, qCountRes, myAttRes] = await Promise.all([
    examIds.length > 0
      ? supabase.from('exam_subjects').select('*').in('examination_id', examIds)
      : Promise.resolve({ data: [], error: null }),
    // Count only — NEVER return exam_questions rows or correct_option_ids here
    examIds.length > 0
      ? supabase.from('exam_questions').select('id, examination_id').in('examination_id', examIds)
      : Promise.resolve({ data: [], error: null }),
    examIds.length > 0
      ? supabase
          .from('exam_attempts')
          .select('*')
          .eq('student_id', studentId)
          .in('examination_id', examIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const subjectsByExam = new Map<string, ExamSubjectConfig[]>();
  for (const row of ((esRes.error ? [] : esRes.data) || []) as Array<Record<string, unknown>>) {
    const eId = String(row.examination_id);
    const sId = String(row.subject_id);
    const arr = subjectsByExam.get(eId) || [];
    arr.push({
      id: String(row.id),
      examinationId: eId,
      subjectId: sId,
      subjectName: subjectMap.get(sId) || 'Subject',
      maxMarks: Number(row.max_marks ?? 100),
    });
    subjectsByExam.set(eId, arr);
  }

  const qCountMap = new Map<string, number>();
  for (const row of ((qCountRes.error ? [] : qCountRes.data) || []) as Array<Record<string, unknown>>) {
    const eId = String(row.examination_id);
    qCountMap.set(eId, (qCountMap.get(eId) || 0) + 1);
  }

  const myAttemptMap = new Map<string, ExamAttemptSummary>();
  for (const row of ((myAttRes.error ? [] : myAttRes.data) || []) as Array<Record<string, unknown>>) {
    myAttemptMap.set(String(row.examination_id), mapAttemptRow(row));
  }

  const nowMs = Date.now();
  const exams: StudentExamItem[] = examRows.map((row) => {
    const base = mapExamRow({
      row,
      batchMap,
      templateMap,
      facultyMap,
      subjectsByExam,
      questionCountMap: qCountMap,
      attemptStatsMap: new Map(),
    });
    const myAttempt = myAttemptMap.get(base.id) || null;
    let canStart = false;
    let availabilityNote = 'Offline classroom examination';

    if (base.examType === 'online') {
      if (myAttempt && (myAttempt.status === 'submitted' || myAttempt.status === 'expired')) {
        availabilityNote = myAttempt.status === 'expired' ? 'Auto-submitted on timer end' : 'Submitted';
      } else if (base.questionCount === 0) {
        availabilityNote = 'Questions pending upload by faculty';
      } else if (base.status === 'live') {
        const windowStarted = !base.startsAt || new Date(base.startsAt).getTime() <= nowMs;
        const windowOpen = !base.endsAt || new Date(base.endsAt).getTime() > nowMs;
        if (!windowStarted) {
          availabilityNote = `Opens at ${base.startsAt?.slice(0, 16).replace('T', ' ')}`;
        } else if (!windowOpen) {
          availabilityNote = 'Exam window closed';
        } else {
          canStart = true;
          availabilityNote = myAttempt ? 'Resume active CBT attempt' : 'Live CBT test available';
        }
      } else if (base.status === 'scheduled') {
        availabilityNote = `Scheduled for ${base.examDate}`;
      } else {
        availabilityNote = 'Test closed';
      }
    } else {
      availabilityNote =
        base.status === 'approved'
          ? 'Offline results approved'
          : `Offline classroom exam (${base.examDate})`;
    }

    return {
      ...base,
      myAttempt,
      canStart,
      availabilityNote,
    };
  });

  return { batches, exams, migrationPending: false };
}

export async function startOrResumeStudentCbt(params: {
  supabase: SupabaseClient;
  profileId: string;
  studentId: string;
  batchIds: string[];
  examId: string;
}): Promise<{ ok: true; data: StudentCbtSessionPayload } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, studentId, batchIds, examId } = params;

  const { data: examRow, error: examErr } = await supabase
    .from('examinations')
    .select('*')
    .eq('id', examId)
    .maybeSingle();

  if (examErr) {
    return {
      ok: false,
      status: isMissingExamsSchema(examErr) ? 503 : 500,
      error: examErr.message || 'Unable to load examination.',
    };
  }
  if (!examRow || examRow.status === 'draft') {
    return { ok: false, status: 404, error: 'Examination not found or not published yet.' };
  }
  if (!batchIds.includes(String(examRow.batch_id))) {
    return { ok: false, status: 403, error: 'Access denied: this exam is outside your enrolled batch.' };
  }
  if (examRow.exam_type !== 'online') {
    return { ok: false, status: 400, error: 'Offline exams are taken in the physical classroom.' };
  }
  if (examRow.status !== 'live') {
    return { ok: false, status: 409, error: 'This online CBT test is not currently open for attempts.' };
  }

  const now = new Date();
  if (examRow.starts_at && new Date(String(examRow.starts_at)).getTime() > now.getTime()) {
    return { ok: false, status: 409, error: 'This CBT test window has not opened yet.' };
  }
  if (examRow.ends_at && new Date(String(examRow.ends_at)).getTime() <= now.getTime()) {
    return { ok: false, status: 409, error: 'This CBT test window has closed.' };
  }

  const { batchMap, subjectMap, facultyMap } = await fetchLookupMaps(supabase);

  const [qRes, esRes, existingAttemptRes] = await Promise.all([
    supabase
      .from('exam_questions')
      .select('*')
      .eq('examination_id', examId)
      .order('question_order', { ascending: true }),
    supabase.from('exam_subjects').select('*').eq('examination_id', examId),
    supabase
      .from('exam_attempts')
      .select('*')
      .eq('examination_id', examId)
      .eq('student_id', studentId)
      .maybeSingle(),
  ]);

  const rawQuestions = ((qRes.error ? [] : qRes.data) || []) as Array<Record<string, unknown>>;
  if (rawQuestions.length === 0) {
    return { ok: false, status: 400, error: 'No CBT questions have been uploaded for this test yet.' };
  }

  let attemptRow = existingAttemptRes.data as Record<string, unknown> | null;
  if (attemptRow) {
    if (attemptRow.status === 'submitted' || attemptRow.status === 'expired') {
      return { ok: false, status: 409, error: 'You have already submitted this online test.' };
    }
    if (isAttemptExpired(String(attemptRow.expires_at), now, 0)) {
      await finalizeExamAttempt({
        supabase,
        examRow,
        attemptRow,
        studentId,
        profileId,
        markExpired: true,
      });
      return {
        ok: false,
        status: 409,
        error: 'Your allotted CBT time expired and your saved responses were submitted automatically.',
      };
    }
  } else {
    const expiresAt = computeAttemptExpiresAt({
      startedAt: now,
      durationMinutes: Number(examRow.duration_minutes ?? 60),
      examEndsAt: examRow.ends_at ? String(examRow.ends_at) : null,
    });
    const { data: createdAtt, error: insErr } = await supabase
      .from('exam_attempts')
      .insert({
        examination_id: examId,
        student_id: studentId,
        started_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
        status: 'in_progress',
        unanswered_count: rawQuestions.length,
      })
      .select('*')
      .single();
    if (insErr || !createdAtt) {
      return { ok: false, status: 500, error: insErr?.message || 'Unable to start CBT attempt.' };
    }
    attemptRow = createdAtt as Record<string, unknown>;
    await writeExamAudit(supabase, {
      actorId: profileId,
      actorRole: 'student',
      action: 'exam.cbt_started',
      entityType: 'exam_attempt',
      entityId: String(attemptRow.id),
      summary: `Student started CBT "${String(examRow.title)}"`,
    });
  }

  const ansRes = await supabase
    .from('exam_answers')
    .select('question_id, selected_option_ids, is_marked_for_review')
    .eq('attempt_id', String(attemptRow.id));

  const subjects = ((esRes.error ? [] : esRes.data) || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    examinationId: examId,
    subjectId: String(r.subject_id),
    subjectName: subjectMap.get(String(r.subject_id)) || 'Subject',
    maxMarks: Number(r.max_marks ?? 100),
  }));

  const examDto = mapExamRow({
    row: examRow,
    batchMap,
    templateMap: new Map(),
    facultyMap,
    subjectsByExam: new Map([[examId, subjects]]),
    questionCountMap: new Map([[examId, rawQuestions.length]]),
    attemptStatsMap: new Map(),
  });

  // CRITICAL: Strip answer keys and explanations before returning questions to the student
  const safeQuestions = rawQuestions.map((q) =>
    stripQuestionAnswerKey(mapQuestionRow(q, subjectMap)),
  );

  return {
    ok: true,
    data: {
      exam: examDto,
      attempt: mapAttemptRow(attemptRow),
      remainingSeconds: computeRemainingSeconds(String(attemptRow.expires_at), now),
      serverNow: now.toISOString(),
      questions: safeQuestions,
      answers: ((ansRes.error ? [] : ansRes.data) || []).map((a: Record<string, unknown>) => ({
        questionId: String(a.question_id),
        selectedOptionIds: normalizeOptionIdList(a.selected_option_ids),
        isMarkedForReview: Boolean(a.is_marked_for_review),
      })),
    },
  };
}

export async function saveStudentCbtAnswer(params: {
  supabase: SupabaseClient;
  profileId: string;
  studentId: string;
  examId: string;
  body: Record<string, unknown>;
}): Promise<
  | { ok: true; remainingSeconds: number }
  | { ok: false; status: number; error: string; expired?: boolean }
> {
  const { supabase, profileId, studentId, examId, body } = params;
  const parsed = saveExamAnswerSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || 'Invalid answer payload.' };
  }
  const input = parsed.data;

  const [examRes, attRes, qRes] = await Promise.all([
    supabase.from('examinations').select('*').eq('id', examId).maybeSingle(),
    supabase
      .from('exam_attempts')
      .select('*')
      .eq('examination_id', examId)
      .eq('student_id', studentId)
      .maybeSingle(),
    supabase
      .from('exam_questions')
      .select('id, question_type, options')
      .eq('id', input.questionId)
      .eq('examination_id', examId)
      .maybeSingle(),
  ]);

  const examRow = examRes.data as Record<string, unknown> | null;
  const attemptRow = attRes.data as Record<string, unknown> | null;
  const qRow = qRes.data as Record<string, unknown> | null;

  if (!examRow || !attemptRow) {
    return { ok: false, status: 404, error: 'Active CBT attempt not found.' };
  }
  if (attemptRow.status !== 'in_progress') {
    return { ok: false, status: 409, error: 'This CBT attempt is already closed.', expired: true };
  }

  const now = new Date();
  if (isAttemptExpired(String(attemptRow.expires_at), now, 15)) {
    await finalizeExamAttempt({
      supabase,
      examRow,
      attemptRow,
      studentId,
      profileId,
      markExpired: true,
    });
    return {
      ok: false,
      status: 409,
      expired: true,
      error: 'Time expired — your CBT attempt was automatically finalized.',
    };
  }

  if (!qRow) {
    return { ok: false, status: 400, error: 'Question does not belong to this examination.' };
  }

  const validOptionIds = new Set(parseOptionsJson(qRow.options).map((o) => o.id));
  let filteredSelected = normalizeOptionIdList(input.selectedOptionIds).filter((id) =>
    validOptionIds.has(id),
  );
  if (qRow.question_type === 'single_choice' && filteredSelected.length > 1) {
    filteredSelected = [filteredSelected[filteredSelected.length - 1]];
  }

  const { error: saveErr } = await supabase.from('exam_answers').upsert(
    {
      attempt_id: String(attemptRow.id),
      question_id: input.questionId,
      selected_option_ids: filteredSelected,
      is_marked_for_review: input.isMarkedForReview,
      updated_at: now.toISOString(),
    },
    { onConflict: 'attempt_id,question_id' },
  );

  if (saveErr) {
    return { ok: false, status: 500, error: saveErr.message || 'Unable to save answer.' };
  }

  return {
    ok: true,
    remainingSeconds: computeRemainingSeconds(String(attemptRow.expires_at), now),
  };
}

export async function submitStudentCbtAttempt(params: {
  supabase: SupabaseClient;
  profileId: string;
  studentId: string;
  examId: string;
}): Promise<{ ok: true; review: StudentExamReviewPayload } | { ok: false; status: number; error: string }> {
  const { supabase, profileId, studentId, examId } = params;

  const [examRes, attRes] = await Promise.all([
    supabase.from('examinations').select('*').eq('id', examId).maybeSingle(),
    supabase
      .from('exam_attempts')
      .select('*')
      .eq('examination_id', examId)
      .eq('student_id', studentId)
      .maybeSingle(),
  ]);

  const examRow = examRes.data as Record<string, unknown> | null;
  const attemptRow = attRes.data as Record<string, unknown> | null;

  if (!examRow || !attemptRow) {
    return { ok: false, status: 404, error: 'CBT attempt not found.' };
  }

  const { batchMap, subjectMap, facultyMap } = await fetchLookupMaps(supabase);
  const esRes = await supabase.from('exam_subjects').select('*').eq('examination_id', examId);
  const subjects = ((esRes.error ? [] : esRes.data) || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    examinationId: examId,
    subjectId: String(r.subject_id),
    subjectName: subjectMap.get(String(r.subject_id)) || 'Subject',
    maxMarks: Number(r.max_marks ?? 100),
  }));

  let finalAttempt: ExamAttemptSummary;
  let questions: Array<Record<string, unknown>>;
  let answerMap: Map<string, { selectedOptionIds: string[]; isMarkedForReview: boolean }>;

  if (attemptRow.status === 'in_progress') {
    const expired = isAttemptExpired(String(attemptRow.expires_at), new Date(), 15);
    const finalized = await finalizeExamAttempt({
      supabase,
      examRow,
      attemptRow,
      studentId,
      profileId,
      markExpired: expired,
    });
    finalAttempt = finalized.attempt;
    questions = finalized.questions;
    answerMap = finalized.answerMap;
  } else {
    finalAttempt = mapAttemptRow(attemptRow);
    const [qRes, ansRes] = await Promise.all([
      supabase
        .from('exam_questions')
        .select('*')
        .eq('examination_id', examId)
        .order('question_order', { ascending: true }),
      supabase.from('exam_answers').select('*').eq('attempt_id', String(attemptRow.id)),
    ]);
    questions = ((qRes.error ? [] : qRes.data) || []) as Array<Record<string, unknown>>;
    answerMap = new Map();
    for (const a of ((ansRes.error ? [] : ansRes.data) || []) as Array<Record<string, unknown>>) {
      answerMap.set(String(a.question_id), {
        selectedOptionIds: normalizeOptionIdList(a.selected_option_ids),
        isMarkedForReview: Boolean(a.is_marked_for_review),
      });
    }
  }

  const resultsReleased = isResultsReleasedForExam(examRow);
  const examDto = mapExamRow({
    row: examRow,
    batchMap,
    templateMap: new Map(),
    facultyMap,
    subjectsByExam: new Map([[examId, subjects]]),
    questionCountMap: new Map([[examId, questions.length]]),
    attemptStatsMap: new Map(),
  });

  return {
    ok: true,
    review: {
      exam: examDto,
      attempt: finalAttempt,
      resultsReleased,
      reviewItems: resultsReleased
        ? buildReviewItems({ questions, answerMap, subjectMap })
        : [],
    },
  };
}

export async function getStudentExamReview(params: {
  supabase: SupabaseClient;
  studentId: string;
  examId: string;
}): Promise<{ ok: true; review: StudentExamReviewPayload } | { ok: false; status: number; error: string }> {
  const { supabase, studentId, examId } = params;
  const [examRes, attRes] = await Promise.all([
    supabase.from('examinations').select('*').eq('id', examId).maybeSingle(),
    supabase
      .from('exam_attempts')
      .select('*')
      .eq('examination_id', examId)
      .eq('student_id', studentId)
      .maybeSingle(),
  ]);

  const examRow = examRes.data as Record<string, unknown> | null;
  const attemptRow = attRes.data as Record<string, unknown> | null;

  if (!examRow || !attemptRow) {
    return { ok: false, status: 404, error: 'Submitted test attempt not found.' };
  }
  if (attemptRow.status === 'in_progress') {
    return {
      ok: false,
      status: 403,
      error: 'Answer keys remain locked while your CBT attempt is still in progress.',
    };
  }

  const { batchMap, subjectMap, facultyMap } = await fetchLookupMaps(supabase);
  const [esRes, qRes, ansRes] = await Promise.all([
    supabase.from('exam_subjects').select('*').eq('examination_id', examId),
    supabase
      .from('exam_questions')
      .select('*')
      .eq('examination_id', examId)
      .order('question_order', { ascending: true }),
    supabase.from('exam_answers').select('*').eq('attempt_id', String(attemptRow.id)),
  ]);

  const subjects = ((esRes.error ? [] : esRes.data) || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    examinationId: examId,
    subjectId: String(r.subject_id),
    subjectName: subjectMap.get(String(r.subject_id)) || 'Subject',
    maxMarks: Number(r.max_marks ?? 100),
  }));
  const questions = ((qRes.error ? [] : qRes.data) || []) as Array<Record<string, unknown>>;
  const answerMap = new Map<string, { selectedOptionIds: string[]; isMarkedForReview: boolean }>();
  for (const a of ((ansRes.error ? [] : ansRes.data) || []) as Array<Record<string, unknown>>) {
    answerMap.set(String(a.question_id), {
      selectedOptionIds: normalizeOptionIdList(a.selected_option_ids),
      isMarkedForReview: Boolean(a.is_marked_for_review),
    });
  }

  const resultsReleased = isResultsReleasedForExam(examRow);
  return {
    ok: true,
    review: {
      exam: mapExamRow({
        row: examRow,
        batchMap,
        templateMap: new Map(),
        facultyMap,
        subjectsByExam: new Map([[examId, subjects]]),
        questionCountMap: new Map([[examId, questions.length]]),
        attemptStatsMap: new Map(),
      }),
      attempt: mapAttemptRow(attemptRow),
      resultsReleased,
      reviewItems: resultsReleased
        ? buildReviewItems({ questions, answerMap, subjectMap })
        : [],
    },
  };
}

export async function getStudentResultsWorkspace(params: {
  supabase: SupabaseClient;
  studentId: string;
  batchIds: string[];
}): Promise<StudentResultsWorkspace> {
  const { supabase, studentId, batchIds } = params;
  if (batchIds.length === 0) {
    return { cbtResults: [], subjectMarks: [], migrationPending: false };
  }

  const { batchMap, subjectMap } = await fetchLookupMaps(supabase);
  const [attRes, marksRes, examRes, esRes] = await Promise.all([
    supabase
      .from('exam_attempts')
      .select('*')
      .eq('student_id', studentId)
      .in('status', ['submitted', 'expired'])
      .order('submitted_at', { ascending: false }),
    supabase
      .from('student_marks')
      .select('*')
      .eq('student_id', studentId)
      .in('status', ['submitted', 'approved'])
      .order('updated_at', { ascending: false }),
    supabase.from('examinations').select('*').in('batch_id', batchIds),
    supabase.from('exam_subjects').select('*'),
  ]);

  if ((attRes.error && isMissingExamsSchema(attRes.error)) || (marksRes.error && isMissingExamsSchema(marksRes.error))) {
    return { cbtResults: [], subjectMarks: [], migrationPending: true };
  }

  const examMap = new Map(
    ((examRes.error ? [] : examRes.data) || []).map((e: Record<string, unknown>) => [String(e.id), e]),
  );
  const esMap = new Map(
    ((esRes.error ? [] : esRes.data) || []).map((r: Record<string, unknown>) => [String(r.id), r]),
  );

  const cbtResults = ((attRes.error ? [] : attRes.data) || [])
    .map((row: Record<string, unknown>) => {
      const e = examMap.get(String(row.examination_id));
      if (!e) return null;
      return {
        examId: String(e.id),
        examTitle: String(e.title || 'Online CBT'),
        batchName: batchMap.get(String(e.batch_id)) || 'Batch',
        examDate: String(e.exam_date || ''),
        examStatus: normalizeExamStatus(e.status),
        totalMarks: Number(e.total_marks ?? 100),
        passingMarks: Number(e.passing_marks ?? 0),
        attempt: mapAttemptRow(row),
        resultsReleased: isResultsReleasedForExam(e),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const subjectMarks: StudentMarkRow[] = ((marksRes.error ? [] : marksRes.data) || [])
    .map((m: Record<string, unknown>): StudentMarkRow | null => {
      const e = examMap.get(String(m.examination_id));
      const es = esMap.get(String(m.exam_subject_id));
      if (!e || !es) return null;
      // Hide unapproved offline draft/returned marks; show approved marks & submitted CBT scores
      const markStatus = normalizeMarkStatus(m.status);
      if (e.exam_type === 'offline' && markStatus !== 'approved') {
        return null;
      }
      const subId = String(es.subject_id);
      return {
        id: String(m.id),
        examinationId: String(e.id),
        examTitle: String(e.title || 'Examination'),
        examType: normalizeExamType(e.exam_type),
        examDate: String(e.exam_date || ''),
        examSubjectId: String(es.id),
        subjectId: subId,
        subjectName: subjectMap.get(subId) || 'Subject',
        maxMarks: Number(es.max_marks ?? 100),
        studentId,
        studentName: '',
        admissionNumber: '',
        obtainedMarks: Number(m.obtained_marks ?? 0),
        remarks: String(m.remarks || ''),
        status: markStatus,
        updatedAt: m.updated_at ? String(m.updated_at) : null,
      };
    })
    .filter((x): x is StudentMarkRow => Boolean(x));

  return { cbtResults, subjectMarks, migrationPending: false };
}

/* =========================== ADMIN EXAMINATIONS & APPROVAL ROUTE =========================== */

export async function handleAdminExamsRoute(params: {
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
      error: 'Examinations management requires Supabase PostgreSQL credentials on the server.',
    });
    return;
  }

  const profileId = await resolveActorProfileId(supabase, session);
  const parts = subRoute.split('/').filter(Boolean);
  const head = parts[0] || '';

  const readParam = (key: string): string => {
    const v = query[key];
    if (typeof v === 'string') return v.trim();
    if (Array.isArray(v) && typeof v[0] === 'string') return v[0].trim();
    return '';
  };

  // GET /api/admin/exams or /api/admin/exams/overview
  if (method === 'GET' && (subRoute === '' || head === 'overview')) {
    const batchFilter = readParam('batchId');
    const { batches, batchMap, subjects, subjectMap, faculty, facultyMap } =
      await fetchLookupMaps(supabase);

    let tplQuery = supabase
      .from('exam_templates')
      .select('*')
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200);
    let examQuery = supabase
      .from('examinations')
      .select('*')
      .order('exam_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200);
    if (batchFilter) {
      tplQuery = tplQuery.eq('batch_id', batchFilter);
      examQuery = examQuery.eq('batch_id', batchFilter);
    }

    const [tplRes, examRes] = await Promise.all([tplQuery, examQuery]);
    const migrationRequired =
      isMissingExamsSchema(tplRes.error) || isMissingExamsSchema(examRes.error);

    if (migrationRequired) {
      const payload: AdminExamsOverview = {
        batches,
        subjects,
        faculty,
        templates: [],
        examinations: [],
        marks: [],
        attempts: [],
        migrationRequired: true,
        migrationNote:
          'Apply supabase/migrations/0012_examinations_cbt.sql in Supabase SQL Editor to enable online CBT and offline examinations.',
      };
      res.status(200).json(payload);
      return;
    }

    const templates = ((tplRes.error ? [] : tplRes.data) || []).map((t: Record<string, unknown>) =>
      mapTemplateRow(t, batchMap, subjectMap),
    );
    const templateMap = new Map(templates.map((t) => [t.id, t.name]));
    const examRows = ((examRes.error ? [] : examRes.data) || []) as Array<Record<string, unknown>>;
    const hydrated = await hydrateExamCollections({
      supabase,
      examRows,
      batchMap,
      templateMap,
      subjectMap,
      facultyMap,
    });

    const examIds = hydrated.examinations.map((e) => e.id);
    const marksRes =
      examIds.length > 0
        ? await supabase
            .from('student_marks')
            .select('*')
            .in('examination_id', examIds)
            .order('updated_at', { ascending: false })
            .limit(400)
        : { data: [], error: null };

    const markRows = ((marksRes.error ? [] : marksRes.data) || []) as Array<Record<string, unknown>>;
    const studentIds = Array.from(new Set(markRows.map((m) => String(m.student_id))));
    const studentsRes =
      studentIds.length > 0
        ? await supabase
            .from('students')
            .select('id, admission_number, profiles(full_name)')
            .in('id', studentIds)
        : { data: [], error: null };
    const stuMap = new Map(
      ((studentsRes.error ? [] : studentsRes.data) || []).map((st: Record<string, unknown>) => {
        const prof = st.profiles as { full_name?: string } | null | undefined;
        return [
          String(st.id),
          {
            name: String(prof?.full_name || 'Student'),
            admissionNumber: String(st.admission_number || ''),
          },
        ];
      }),
    );

    const examMetaMap = new Map(hydrated.examinations.map((e) => [e.id, e]));
    const esMetaMap = new Map<string, ExamSubjectConfig>();
    for (const e of hydrated.examinations) {
      for (const s of e.subjects) esMetaMap.set(s.id, s);
    }

    const marks: StudentMarkRow[] = markRows.map((m) => {
      const e = examMetaMap.get(String(m.examination_id));
      const es = esMetaMap.get(String(m.exam_subject_id));
      const st = stuMap.get(String(m.student_id));
      return {
        id: String(m.id),
        examinationId: String(m.examination_id),
        examTitle: e?.title || 'Examination',
        examType: e?.examType || 'online',
        examDate: e?.examDate || '',
        examSubjectId: String(m.exam_subject_id),
        subjectId: es?.subjectId || '',
        subjectName: es?.subjectName || 'Subject',
        maxMarks: es?.maxMarks || 100,
        studentId: String(m.student_id),
        studentName: st?.name || 'Student',
        admissionNumber: st?.admissionNumber || '',
        obtainedMarks: Number(m.obtained_marks ?? 0),
        remarks: String(m.remarks || ''),
        status: normalizeMarkStatus(m.status),
        updatedAt: m.updated_at ? String(m.updated_at) : null,
      };
    });

    const allAttempts = Object.values(hydrated.attemptsByExam).flat();
    res.status(200).json({
      batches,
      subjects,
      faculty,
      templates,
      examinations: hydrated.examinations,
      marks,
      attempts: allAttempts,
      migrationRequired: false,
    } satisfies AdminExamsOverview);
    return;
  }

  // Templates: POST /api/admin/exams/templates, PATCH/DELETE /api/admin/exams/templates/:id
  if (head === 'templates') {
    const tplId = parts[1];
    if (method === 'POST' && !tplId) {
      const out = await saveExamTemplateRecord({
        supabase,
        profileId,
        actorRole: 'admin',
        facultyId: null,
        assignedBatches: [],
        body,
      });
      if (!out.ok) {
        res.status(out.status).json({ error: out.error });
        return;
      }
      res.status(201).json({ ok: true, id: out.id });
      return;
    }
    if (method === 'PATCH' && tplId) {
      const out = await saveExamTemplateRecord({
        supabase,
        profileId,
        actorRole: 'admin',
        facultyId: null,
        assignedBatches: [],
        templateId: tplId,
        body,
      });
      if (!out.ok) {
        res.status(out.status).json({ error: out.error });
        return;
      }
      res.status(200).json({ ok: true });
      return;
    }
    if (method === 'DELETE' && tplId) {
      const out = await deleteExamTemplateRecord({
        supabase,
        profileId,
        actorRole: 'admin',
        assignedBatches: [],
        templateId: tplId,
      });
      if (!out.ok) {
        res.status(out.status).json({ error: out.error });
        return;
      }
      res.status(200).json({ ok: true });
      return;
    }
  }

  // POST /api/admin/exams/review (Approve or Return submitted examination & marks)
  if (method === 'POST' && head === 'review') {
    const parsed = adminExamReviewSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review request.' });
      return;
    }
    const { examinationId, decision, note } = parsed.data;
    const { data: examRow } = await supabase
      .from('examinations')
      .select('id, title, status')
      .eq('id', examinationId)
      .maybeSingle();
    if (!examRow) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const nextExamStatus = decision === 'approve' ? 'approved' : 'returned';
    const nextMarkStatus = decision === 'approve' ? 'approved' : 'returned';
    const nowIso = new Date().toISOString();

    const [{ error: exErr }, { error: mkErr }] = await Promise.all([
      supabase
        .from('examinations')
        .update({ status: nextExamStatus, updated_at: nowIso })
        .eq('id', examinationId),
      supabase
        .from('student_marks')
        .update({ status: nextMarkStatus, updated_at: nowIso })
        .eq('examination_id', examinationId),
    ]);

    if (exErr || mkErr) {
      res.status(500).json({ error: exErr?.message || mkErr?.message || 'Unable to update review state.' });
      return;
    }

    await writeExamAudit(supabase, {
      actorId: profileId,
      actorRole: 'admin',
      action: decision === 'approve' ? 'examination.approved' : 'examination.returned',
      entityType: 'examination',
      entityId: examinationId,
      summary: `Admin ${decision === 'approve' ? 'approved' : 'returned'} "${String(examRow.title)}"${note ? `: ${note}` : ''}`,
    });

    res.status(200).json({ ok: true, status: nextExamStatus });
    return;
  }

  // POST /api/admin/exams
  if (method === 'POST' && subRoute === '') {
    const out = await createExaminationRecord({
      supabase,
      profileId,
      actorRole: 'admin',
      facultyId: null,
      assignedBatches: [],
      body,
    });
    if (!out.ok) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.status(201).json({ ok: true, id: out.id });
    return;
  }

  // Exam-level routes: PATCH/DELETE /api/admin/exams/:id
  const examId = head && !['overview', 'templates', 'review'].includes(head) ? head : '';
  if (examId && parts.length === 1) {
    if (method === 'PATCH') {
      const out = await updateExaminationRecord({
        supabase,
        profileId,
        actorRole: 'admin',
        facultyId: null,
        assignedBatchIds: [],
        examId,
        body,
      });
      if (!out.ok) {
        res.status(out.status).json({ error: out.error });
        return;
      }
      res.status(200).json({ ok: true });
      return;
    }
    if (method === 'DELETE') {
      const out = await deleteExaminationRecord({
        supabase,
        profileId,
        actorRole: 'admin',
        facultyId: null,
        assignedBatchIds: [],
        examId,
      });
      if (!out.ok) {
        res.status(out.status).json({ error: out.error });
        return;
      }
      res.status(200).json({ ok: true });
      return;
    }
  }

  res.status(404).json({ error: `Examinations endpoint not found: /api/admin/exams/${subRoute}` });
}
