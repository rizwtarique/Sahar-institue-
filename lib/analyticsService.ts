import type { SupabaseClient } from '@supabase/supabase-js';
import { computeDetailedAttendanceStats } from '../src/lib/attendanceValidation.js';
import type { InstituteAnalyticsPayload } from '../src/lib/portalTypes.js';

export async function getInstituteAnalyticsReport(
  supabase: SupabaseClient,
): Promise<InstituteAnalyticsPayload> {
  const [
    studentsRes,
    facultyRes,
    batchesRes,
    attendanceRes,
    examsRes,
    examSubjRes,
    marksRes,
    attemptsRes,
    approvalsRes,
    cardsRes,
    feeAccountsRes,
    auditRes,
  ] = await Promise.all([
    supabase.from('students').select('id, program, enrollment_status'),
    supabase.from('faculty').select('id, is_archived, is_portal_active'),
    supabase.from('batches').select('id, name, status'),
    supabase.from('attendance').select('batch_id, status').limit(5000),
    supabase.from('examinations').select('id, title, batch_id, total_marks, status').order('exam_date', { ascending: false }).limit(50),
    supabase.from('exam_subjects').select('examination_id, max_marks'),
    supabase.from('student_marks').select('examination_id, student_id, obtained_marks'),
    supabase.from('exam_attempts').select('examination_id, student_id, auto_score, status'),
    supabase.from('result_approvals').select('id, status'),
    supabase.from('report_cards').select('id, status'),
    supabase.from('student_fee_accounts').select('student_id, total_amount, discount_amount, paid_amount, due_amount'),
    supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(150),
  ]);

  const students = (studentsRes.error ? [] : studentsRes.data || []) as Array<Record<string, unknown>>;
  const faculty = (facultyRes.error ? [] : facultyRes.data || []) as Array<Record<string, unknown>>;
  const batches = (batchesRes.error ? [] : batchesRes.data || []) as Array<Record<string, unknown>>;
  const attendance = (attendanceRes.error ? [] : attendanceRes.data || []) as Array<Record<string, unknown>>;
  const exams = (examsRes.error ? [] : examsRes.data || []) as Array<Record<string, unknown>>;
  const examSubj = (examSubjRes.error ? [] : examSubjRes.data || []) as Array<Record<string, unknown>>;
  const marks = (marksRes.error ? [] : marksRes.data || []) as Array<Record<string, unknown>>;
  const attempts = (attemptsRes.error ? [] : attemptsRes.data || []) as Array<Record<string, unknown>>;
  const approvals = (approvalsRes.error ? [] : approvalsRes.data || []) as Array<Record<string, unknown>>;
  const cards = (cardsRes.error ? [] : cardsRes.data || []) as Array<Record<string, unknown>>;
  const feeAccounts = (feeAccountsRes.error ? [] : feeAccountsRes.data || []) as Array<Record<string, unknown>>;
  const audits = (auditRes.error ? [] : auditRes.data || []) as Array<Record<string, unknown>>;

  const activeStudents = students.filter((s) => s.enrollment_status !== 'completed' && s.enrollment_status !== 'paused').length;
  const activeFaculty = faculty.filter((f) => f.is_archived !== true).length;
  const activeBatches = batches.filter((b) => b.status === 'active').length;

  const overallAttStats = computeDetailedAttendanceStats(
    attendance.map((a) => ({ status: String(a.status || 'present') })),
  );

  const batchNameMap = new Map(batches.map((b) => [String(b.id), String(b.name || 'Batch')]));
  const attByBatch = new Map<string, Array<{ status: string }>>();
  for (const a of attendance) {
    if (!a.batch_id) continue;
    const bId = String(a.batch_id);
    const list = attByBatch.get(bId) || [];
    list.push({ status: String(a.status || 'present') });
    attByBatch.set(bId, list);
  }

  const batchAttendanceRates = Array.from(attByBatch.entries())
    .map(([bId, rows]) => {
      const stats = computeDetailedAttendanceStats(rows);
      return {
        batchName: batchNameMap.get(bId) || 'Batch',
        attendanceRate: stats.percentage ?? 0,
        totalRecords: stats.total,
      };
    })
    .slice(0, 10);

  // Exam averages from marks or CBT attempts
  const maxByExam = new Map<string, number>();
  for (const es of examSubj) {
    const eId = String(es.examination_id);
    maxByExam.set(eId, (maxByExam.get(eId) || 0) + Number(es.max_marks ?? 0));
  }

  const studentScoresByExam = new Map<string, Map<string, number>>();
  for (const m of marks) {
    const eId = String(m.examination_id);
    const sId = String(m.student_id);
    if (!studentScoresByExam.has(eId)) studentScoresByExam.set(eId, new Map());
    const map = studentScoresByExam.get(eId)!;
    map.set(sId, (map.get(sId) || 0) + Number(m.obtained_marks ?? 0));
  }

  const examPassSummary: InstituteAnalyticsPayload['examPassSummary'] = [];
  for (const ex of exams) {
    if (ex.status === 'draft') continue;
    const eId = String(ex.id);
    const denom = maxByExam.get(eId) || Number(ex.total_marks ?? 100);
    const scoreMap = studentScoresByExam.get(eId);
    let pcts: number[] = [];

    if (scoreMap && scoreMap.size > 0 && denom > 0) {
      pcts = Array.from(scoreMap.values()).map((v) => Math.min(100, (v / denom) * 100));
    } else {
      const exAttempts = attempts.filter(
        (a) => String(a.examination_id) === eId && (a.status === 'submitted' || a.status === 'expired'),
      );
      if (exAttempts.length > 0 && Number(ex.total_marks ?? 0) > 0) {
        pcts = exAttempts.map((a) =>
          Math.max(0, Math.min(100, (Number(a.auto_score ?? 0) / Number(ex.total_marks)) * 100)),
        );
      }
    }

    if (pcts.length > 0) {
      const avg = Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10;
      examPassSummary.push({
        examTitle: String(ex.title || 'Exam'),
        batchName: batchNameMap.get(String(ex.batch_id)) || 'Batch',
        averagePercent: avg,
        attemptsOrStudents: pcts.length,
      });
    }
    if (examPassSummary.length >= 8) break;
  }

  // Fee totals & program breakdown
  const studentProgramMap = new Map(
    students.map((s) => [String(s.id), String(s.program || 'JEE')]),
  );
  let totalFeePayable = 0;
  let totalFeeCollected = 0;
  let totalFeeOutstanding = 0;
  const programBuckets = new Map<string, { collected: number; outstanding: number }>();

  for (const acc of feeAccounts) {
    const net = Math.max(0, Number(acc.total_amount ?? 0) - Number(acc.discount_amount ?? 0));
    const paid = Number(acc.paid_amount ?? 0);
    const due = Math.max(0, net - paid);
    totalFeePayable += net;
    totalFeeCollected += paid;
    totalFeeOutstanding += due;

    const prog = studentProgramMap.get(String(acc.student_id)) || 'JEE';
    const curr = programBuckets.get(prog) || { collected: 0, outstanding: 0 };
    curr.collected += paid;
    curr.outstanding += due;
    programBuckets.set(prog, curr);
  }

  const feeCollectionByProgram = Array.from(programBuckets.entries()).map(([program, vals]) => ({
    program,
    collected: Math.round(vals.collected * 100) / 100,
    outstanding: Math.round(vals.outstanding * 100) / 100,
  }));

  const auditLogs = audits.map((row) => {
    const meta = (row.metadata || {}) as Record<string, unknown>;
    return {
      id: String(row.id),
      actorRole: String(row.actor_role || 'system'),
      actorEmail: meta.email ? String(meta.email) : '',
      action: String(row.action || ''),
      entityType: String(row.entity_type || ''),
      entityId: row.entity_id ? String(row.entity_id) : '',
      summary: String(row.summary || ''),
      createdAt: String(row.created_at || ''),
    };
  });

  return {
    kpis: {
      activeStudents,
      activeFaculty,
      activeBatches,
      averageAttendanceRate: overallAttStats.percentage ?? 0,
      publishedExamsCount: exams.filter((e) => e.status !== 'draft').length,
      finalizedResultsCount: approvals.filter((a) => a.status === 'finalized').length,
      issuedReportCardsActive: cards.filter((c) => c.status === 'active').length,
      totalFeePayable: Math.round(totalFeePayable * 100) / 100,
      totalFeeCollected: Math.round(totalFeeCollected * 100) / 100,
      totalFeeOutstanding: Math.round(totalFeeOutstanding * 100) / 100,
    },
    batchAttendanceRates,
    examPassSummary,
    feeCollectionByProgram,
    auditLogs,
  };
}
