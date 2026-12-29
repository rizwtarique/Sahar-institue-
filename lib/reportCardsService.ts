import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import { resolveActorProfileId, type AdminSessionPayload } from './serverAuth.js';
import { computeDetailedAttendanceStats } from '../src/lib/attendanceValidation.js';
import {
  adminFinalizeExamSchema,
  adminIssueReportCardsSchema,
  adminRevokeReportCardSchema,
  computeOfficialRankMap,
  isValidVerificationTokenFormat,
  sanitizePublicVerificationPayload,
} from '../src/lib/phase89Validation.js';
import type {
  AdminReportCardsOverview,
  ExamRecord,
  ExamStatus,
  ExamType,
  PublicVerifiedReportPayload,
  ReportCardRecord,
  ReportCardSnapshot,
  ReportCardSubjectRow,
  ResultApprovalRecord,
  ResultApprovalStatus,
  StudentReportCardsWorkspace,
} from '../src/lib/portalTypes.js';

export const REPORT_CARDS_BUCKET = 'report-cards';

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
  send?: (body: unknown) => void;
  end?: (chunk?: unknown) => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingPhase8Schema(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204' || err.code === 'PGRST205';
}

const WIN_ANSI_EXTRA = new Set([
  0x20ac, // €
  0x201a, // ‚
  0x0192, // ƒ
  0x201e, // „
  0x2026, // …
  0x2020, // †
  0x2021, // ‡
  0x02c6, // ˆ
  0x2030, // ‰
  0x0160, // Š
  0x2039, // ‹
  0x0152, // Œ
  0x017d, // Ž
  0x2018, // ‘
  0x2019, // ’
  0x201c, // “
  0x201d, // ”
  0x2022, // •
  0x2013, // –
  0x2014, // —
  0x02dc, // ˜
  0x2122, // ™
  0x0161, // š
  0x203a, // ›
  0x0153, // œ
  0x017e, // ž
  0x0178, // Ÿ
]);

export function toWinAnsiSafe(input: string): string {
  const replaced = String(input ?? '')
    .replace(/₹/g, 'Rs.')
    .replace(/\u00a0/g, ' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');

  let out = '';
  for (const ch of replaced) {
    const code = ch.codePointAt(0) ?? 0;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(code)) {
      out += ch;
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function hashVerificationToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export function sanitizeVerificationOrigin(originCandidate?: string): string {
  const raw = (originCandidate || '').trim();
  if (!raw) return 'https://saharinstitute.in';
  try {
    const u = new URL(raw);
    const isLocal =
      u.hostname === 'localhost' ||
      u.hostname === '127.0.0.1';
    if (u.protocol === 'https:' || (u.protocol === 'http:' && isLocal)) {
      return `${u.protocol}//${u.host}`;
    }
  } catch {
    // Ignore invalid candidate origin
  }
  return 'https://saharinstitute.in';
}

async function writeReportCardAudit(
  supabase: SupabaseClient,
  params: {
    actorId: string | null;
    actorEmail?: string;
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
      actor_role: 'admin',
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId,
      summary: params.summary,
      metadata: {
        ...(params.metadata || {}),
        ...(params.actorEmail ? { email: params.actorEmail } : {}),
      },
    });
  } catch {
    // Non-fatal
  }
}

async function ensurePrivateReportCardsBucket(supabase: SupabaseClient): Promise<void> {
  const { data: bucket } = await supabase.storage.getBucket(REPORT_CARDS_BUCKET);
  if (!bucket) {
    await supabase.storage.createBucket(REPORT_CARDS_BUCKET, {
      public: false,
      fileSizeLimit: 10 * 1024 * 1024,
      allowedMimeTypes: ['application/pdf'],
    });
  }
}

/**
 * Generates an official A4 PDF marksheet for SAHAR INSTITUTE using pdf-lib & qrcode.
 * Strictly excludes faculty remarks and signature fields per institute policy.
 */
export async function renderReportCardPdfBuffer(params: {
  snapshot: ReportCardSnapshot;
  verificationUrl: string;
  version: number;
  issuedAt: string;
}): Promise<Buffer> {
  const { snapshot, verificationUrl, version, issuedAt } = params;
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const primary = rgb(0.329, 0.125, 0.722); // #5420B8
  const darkInk = rgb(0.09, 0.075, 0.129); // #171321
  const mutedInk = rgb(0.42, 0.4, 0.459); // #6B6675
  const surfaceSoft = rgb(0.969, 0.953, 1); // #F7F3FF
  const borderInk = rgb(0.91, 0.89, 0.937); // #E8E3EF
  const emeraldInk = rgb(0.082, 0.502, 0.239); // #15803D

  // Top Header Band
  page.drawRectangle({
    x: 0,
    y: height - 118,
    width,
    height: 118,
    color: primary,
  });

  page.drawText(toWinAnsiSafe(snapshot.instituteName || 'SAHAR INSTITUTE') || 'SAHAR INSTITUTE', {
    x: 42,
    y: height - 48,
    size: 20,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page.drawText(
    toWinAnsiSafe(snapshot.instituteAddress || 'Batla House, Okhla, New Delhi') || 'Batla House, Okhla, New Delhi',
    {
      x: 42,
      y: height - 67,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.92, 0.88, 1),
    },
  );

  page.drawText('OFFICIAL ACADEMIC PROGRESS REPORT', {
    x: 42,
    y: height - 92,
    size: 11,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page.drawText(`Version v${version}`, {
    x: width - 112,
    y: height - 48,
    size: 10,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page.drawText(toWinAnsiSafe(`Issued: ${issuedAt.slice(0, 10)}`), {
    x: width - 140,
    y: height - 67,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.92, 0.88, 1),
  });

  // Top Card: Student & Examination Summary + Verification QR Code
  const cardTop = height - 138;
  const qrSize = 104;
  const infoCardHeight = 148;

  page.drawRectangle({
    x: 42,
    y: cardTop - infoCardHeight,
    width: width - 84,
    height: infoCardHeight,
    color: surfaceSoft,
    borderColor: borderInk,
    borderWidth: 1,
  });

  // Embed QR code on right side of summary box
  const qrPng = await QRCode.toBuffer(verificationUrl, {
    type: 'png',
    width: 240,
    margin: 1,
    color: { dark: '#171321', light: '#FFFFFF' },
  });
  const qrImage = await pdfDoc.embedPng(qrPng);
  const qrX = width - 42 - qrSize - 16;
  const qrY = cardTop - 16 - qrSize;

  page.drawRectangle({
    x: qrX - 4,
    y: qrY - 4,
    width: qrSize + 8,
    height: qrSize + 8,
    color: rgb(1, 1, 1),
    borderColor: borderInk,
    borderWidth: 1,
  });
  page.drawImage(qrImage, { x: qrX, y: qrY, width: qrSize, height: qrSize });
  page.drawText('Scan to Verify Online', {
    x: qrX + 4,
    y: qrY - 16,
    size: 8,
    font: fontBold,
    color: primary,
  });

  // Metadata rows inside left side of summary box
  const drawPair = (label: string, value: string, x: number, y: number) => {
    const safeVal = toWinAnsiSafe(value).slice(0, 42) || '-';
    page.drawText(toWinAnsiSafe(label), { x, y, size: 8, font: fontRegular, color: mutedInk });
    page.drawText(safeVal, { x, y: y - 12, size: 10.5, font: fontBold, color: darkInk });
  };

  drawPair('Student Name', snapshot.studentName || 'Student', 58, cardTop - 26);
  drawPair('Registration Number', snapshot.registrationNumber || '—', 240, cardTop - 26);

  drawPair('Course / Program', snapshot.courseName || '—', 58, cardTop - 68);
  drawPair('Batch & Session', `${snapshot.batchName || '—'} · ${snapshot.sessionName || '—'}`, 240, cardTop - 68);

  drawPair(
    'Examination',
    `${snapshot.examinationTitle || 'Examination'} (${snapshot.examType === 'offline' ? 'Offline' : 'Online CBT'})`,
    58,
    cardTop - 110,
  );
  drawPair('Exam Date', snapshot.examDate || '—', 240, cardTop - 110);

  // KPI Highlight Bar (Total Marks, Percentage, Attendance %, Official Rank when published)
  const kpiTop = cardTop - infoCardHeight - 18;
  const kpiHeight = 56;
  const showRank = typeof snapshot.officialRank === 'number' && Number.isFinite(snapshot.officialRank);
  const kpiBoxes = showRank
    ? [
        { label: 'Total Marks', value: `${snapshot.totalObtained} / ${snapshot.totalMax}` },
        { label: 'Overall Percentage', value: `${snapshot.percentage}%` },
        { label: 'Official Rank', value: `#${snapshot.officialRank}` },
        { label: 'Attendance Rate', value: `${snapshot.attendancePercentage}%` },
      ]
    : [
        { label: 'Total Marks', value: `${snapshot.totalObtained} / ${snapshot.totalMax}` },
        { label: 'Overall Percentage', value: `${snapshot.percentage}%` },
        { label: 'Attendance Rate', value: `${snapshot.attendancePercentage}%` },
      ];

  const gap = 10;
  const totalAvailableWidth = width - 84;
  const boxWidth = (totalAvailableWidth - gap * (kpiBoxes.length - 1)) / kpiBoxes.length;

  kpiBoxes.forEach((box, idx) => {
    const bx = 42 + idx * (boxWidth + gap);
    page.drawRectangle({
      x: bx,
      y: kpiTop - kpiHeight,
      width: boxWidth,
      height: kpiHeight,
      color: rgb(1, 1, 1),
      borderColor: borderInk,
      borderWidth: 1,
    });
    page.drawText(box.label, {
      x: bx + 12,
      y: kpiTop - 19,
      size: 8,
      font: fontRegular,
      color: mutedInk,
    });
    page.drawText(box.value, {
      x: bx + 12,
      y: kpiTop - 40,
      size: 13.5,
      font: fontBold,
      color: idx === 1 ? primary : darkInk,
    });
  });

  // Subject-Wise Performance Table
  let tableY = kpiTop - kpiHeight - 28;
  page.drawText('Subject-Wise Academic Performance', {
    x: 42,
    y: tableY,
    size: 12,
    font: fontBold,
    color: darkInk,
  });

  tableY -= 14;
  const tableWidth = width - 84;
  const rowHeight = 28;

  // Header Row
  page.drawRectangle({
    x: 42,
    y: tableY - rowHeight,
    width: tableWidth,
    height: rowHeight,
    color: surfaceSoft,
    borderColor: borderInk,
    borderWidth: 1,
  });
  page.drawText('Subject', { x: 56, y: tableY - 18, size: 9.5, font: fontBold, color: darkInk });
  page.drawText('Max Marks', { x: 295, y: tableY - 18, size: 9.5, font: fontBold, color: darkInk });
  page.drawText('Obtained Marks', { x: 382, y: tableY - 18, size: 9.5, font: fontBold, color: darkInk });
  page.drawText('Percentage', { x: 484, y: tableY - 18, size: 9.5, font: fontBold, color: darkInk });

  tableY -= rowHeight;

  const subjects = snapshot.subjects.length > 0
    ? snapshot.subjects
    : [{ subjectName: 'Composite Score', maxMarks: snapshot.totalMax, obtainedMarks: snapshot.totalObtained }];

  for (const subj of subjects) {
    if (tableY < 130) break;
    const pct = subj.maxMarks > 0 ? Math.round((subj.obtainedMarks / subj.maxMarks) * 1000) / 10 : 0;
    page.drawRectangle({
      x: 42,
      y: tableY - rowHeight,
      width: tableWidth,
      height: rowHeight,
      color: rgb(1, 1, 1),
      borderColor: borderInk,
      borderWidth: 0.8,
    });
    page.drawText(toWinAnsiSafe(String(subj.subjectName || 'Subject')).slice(0, 36) || 'Subject', {
      x: 56,
      y: tableY - 18,
      size: 10,
      font: fontRegular,
      color: darkInk,
    });
    page.drawText(String(subj.maxMarks), {
      x: 310,
      y: tableY - 18,
      size: 10,
      font: fontRegular,
      color: mutedInk,
    });
    page.drawText(String(subj.obtainedMarks), {
      x: 405,
      y: tableY - 18,
      size: 10,
      font: fontBold,
      color: darkInk,
    });
    page.drawText(`${pct}%`, {
      x: 492,
      y: tableY - 18,
      size: 10,
      font: fontRegular,
      color: darkInk,
    });
    tableY -= rowHeight;
  }

  // Total Summary Row
  page.drawRectangle({
    x: 42,
    y: tableY - rowHeight,
    width: tableWidth,
    height: rowHeight,
    color: surfaceSoft,
    borderColor: borderInk,
    borderWidth: 1,
  });
  page.drawText('Aggregate Total', { x: 56, y: tableY - 18, size: 10, font: fontBold, color: primary });
  page.drawText(String(snapshot.totalMax), { x: 310, y: tableY - 18, size: 10, font: fontBold, color: darkInk });
  page.drawText(String(snapshot.totalObtained), { x: 405, y: tableY - 18, size: 10, font: fontBold, color: primary });
  page.drawText(`${snapshot.percentage}%`, { x: 492, y: tableY - 18, size: 10, font: fontBold, color: emeraldInk });

  // Cryptographic Verification Footer (Strictly automated digital record — NO faculty remarks, NO signatures)
  const footerY = 78;
  page.drawLine({
    start: { x: 42, y: footerY + 28 },
    end: { x: width - 42, y: footerY + 28 },
    thickness: 1,
    color: borderInk,
  });
  page.drawText('Digitally Authenticated Record — SAHAR INSTITUTE Examination Cell', {
    x: 42,
    y: footerY + 10,
    size: 9,
    font: fontBold,
    color: darkInk,
  });
  page.drawText(toWinAnsiSafe(`Verification URL: ${verificationUrl.slice(0, 92)}`), {
    x: 42,
    y: footerY - 6,
    size: 8,
    font: fontRegular,
    color: mutedInk,
  });
  page.drawText(
    toWinAnsiSafe(
      `Record Version v${version} · Issued ${issuedAt.slice(0, 19).replace('T', ' ')} UTC · Verify online via QR code before reliance.`,
    ),
    {
      x: 42,
      y: footerY - 21,
      size: 7.5,
      font: fontRegular,
      color: mutedInk,
    },
  );

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

function mapReportCardRow(
  row: Record<string, unknown>,
  studentMap: Map<string, { fullName: string; admissionNumber: string }>,
  examMap: Map<string, { title: string; examDate: string; batchName: string }>,
): ReportCardRecord {
  const sId = String(row.student_id);
  const eId = String(row.examination_id);
  const snap = (row.snapshot_payload || {}) as Partial<ReportCardSnapshot>;
  const stu = studentMap.get(sId);
  const ex = examMap.get(eId);

  return {
    id: String(row.id),
    studentId: sId,
    studentName: stu?.fullName || String(snap.studentName || 'Student'),
    registrationNumber: stu?.admissionNumber || String(snap.registrationNumber || '—'),
    examinationId: eId,
    examinationTitle: ex?.title || String(snap.examinationTitle || 'Examination'),
    examDate: ex?.examDate || String(snap.examDate || ''),
    batchName: ex?.batchName || String(snap.batchName || 'Batch'),
    version: Number(row.version ?? 1),
    status: row.status === 'revoked' ? 'revoked' : 'active',
    pdfSha256: String(row.pdf_sha256 || ''),
    hasPdfStored: Boolean(row.pdf_storage_path),
    snapshot: {
      instituteName: String(snap.instituteName || 'SAHAR INSTITUTE'),
      instituteAddress: String(snap.instituteAddress || 'Batla House, Okhla, New Delhi'),
      studentName: stu?.fullName || String(snap.studentName || 'Student'),
      registrationNumber: stu?.admissionNumber || String(snap.registrationNumber || '—'),
      courseName: String(snap.courseName || '—'),
      batchName: ex?.batchName || String(snap.batchName || '—'),
      sessionName: String(snap.sessionName || '—'),
      examinationTitle: ex?.title || String(snap.examinationTitle || 'Examination'),
      examType: (snap.examType === 'offline' ? 'offline' : 'online'),
      examDate: ex?.examDate || String(snap.examDate || ''),
      subjects: Array.isArray(snap.subjects) ? snap.subjects : [],
      totalObtained: Number(snap.totalObtained ?? 0),
      totalMax: Number(snap.totalMax ?? 0),
      percentage: Number(snap.percentage ?? 0),
      officialRank: typeof snap.officialRank === 'number' ? snap.officialRank : null,
      attendancePercentage: Number(snap.attendancePercentage ?? 0),
    },
    issuedAt: String(row.issued_at || row.created_at || ''),
    revokedAt: row.revoked_at ? String(row.revoked_at) : null,
    revokeReason: String(row.revoke_reason || ''),
  };
}

export async function getAdminReportCardsOverview(
  supabase: SupabaseClient,
): Promise<AdminReportCardsOverview> {
  const [examsRes, batchesRes, approvalsRes, cardsRes, studentsRes, profilesRes, examSubjRes, subjectsRes] =
    await Promise.all([
      supabase.from('examinations').select('*').order('exam_date', { ascending: false }).limit(200),
      supabase.from('batches').select('id, name, batch_code'),
      supabase.from('result_approvals').select('*'),
      supabase.from('report_cards').select('*').order('issued_at', { ascending: false }).limit(500),
      supabase.from('students').select('id, admission_number, profile_id'),
      supabase.from('profiles').select('id, full_name'),
      supabase.from('exam_subjects').select('id, examination_id, subject_id, max_marks'),
      supabase.from('subjects').select('id, name'),
    ]);

  const migrationRequired = isMissingPhase8Schema(approvalsRes.error) || isMissingPhase8Schema(cardsRes.error);

  const batchMap = new Map(
    ((batchesRes.error ? [] : batchesRes.data) || []).map((b: Record<string, unknown>) => [
      String(b.id),
      String(b.name || 'Batch'),
    ]),
  );
  const subjectNameMap = new Map(
    ((subjectsRes.error ? [] : subjectsRes.data) || []).map((s: Record<string, unknown>) => [
      String(s.id),
      String(s.name || 'Subject'),
    ]),
  );
  const profileNameMap = new Map(
    ((profilesRes.error ? [] : profilesRes.data) || []).map((p: Record<string, unknown>) => [
      String(p.id),
      String(p.full_name || 'Student'),
    ]),
  );
  const studentMap = new Map<string, { fullName: string; admissionNumber: string }>();
  for (const st of ((studentsRes.error ? [] : studentsRes.data) || []) as Array<Record<string, unknown>>) {
    studentMap.set(String(st.id), {
      fullName: profileNameMap.get(String(st.profile_id)) || 'Student',
      admissionNumber: String(st.admission_number || '—'),
    });
  }

  const approvalByExam = new Map<string, ResultApprovalRecord>();
  for (const a of ((approvalsRes.error ? [] : approvalsRes.data) || []) as Array<Record<string, unknown>>) {
    approvalByExam.set(String(a.examination_id), {
      id: String(a.id),
      examinationId: String(a.examination_id),
      status: (a.status === 'finalized' || a.status === 'returned' ? a.status : 'approved') as ResultApprovalStatus,
      approvedAt: String(a.approved_at || ''),
      finalizedAt: a.finalized_at ? String(a.finalized_at) : null,
      publishRanks: a.publish_ranks !== false,
      notes: String(a.notes || ''),
    });
  }

  const subjectsByExam = new Map<
    string,
    Array<{ id: string; examinationId: string; subjectId: string; subjectName: string; maxMarks: number }>
  >();
  for (const es of ((examSubjRes.error ? [] : examSubjRes.data) || []) as Array<Record<string, unknown>>) {
    const eId = String(es.examination_id);
    const list = subjectsByExam.get(eId) || [];
    list.push({
      id: String(es.id),
      examinationId: eId,
      subjectId: String(es.subject_id),
      subjectName: subjectNameMap.get(String(es.subject_id)) || 'Subject',
      maxMarks: Number(es.max_marks ?? 0),
    });
    subjectsByExam.set(eId, list);
  }

  const examLookupMap = new Map<string, { title: string; examDate: string; batchName: string }>();
  const eligibleStatuses = new Set(['submitted_for_approval', 'approved', 'completed']);

  const finalizedExams: Array<ExamRecord & { approval: ResultApprovalRecord | null }> = [];
  for (const ex of ((examsRes.error ? [] : examsRes.data) || []) as Array<Record<string, unknown>>) {
    const id = String(ex.id);
    const batchId = String(ex.batch_id);
    const batchName = batchMap.get(batchId) || 'Batch';
    const title = String(ex.title || 'Examination');
    const examDate = String(ex.exam_date || '');
    const status = String(ex.status || 'draft') as ExamStatus;
    examLookupMap.set(id, { title, examDate, batchName });

    if (eligibleStatuses.has(status) || approvalByExam.has(id)) {
      finalizedExams.push({
        id,
        title,
        description: String(ex.description || ''),
        examType: (ex.exam_type === 'offline' ? 'offline' : 'online') as ExamType,
        templateId: ex.template_id ? String(ex.template_id) : null,
        templateName: null,
        batchId,
        batchName,
        sessionId: ex.session_id ? String(ex.session_id) : null,
        examDate,
        startsAt: ex.starts_at ? String(ex.starts_at) : null,
        endsAt: ex.ends_at ? String(ex.ends_at) : null,
        durationMinutes: Number(ex.duration_minutes ?? 60),
        totalMarks: Number(ex.total_marks ?? 100),
        passingMarks: Number(ex.passing_marks ?? 0),
        instructions: String(ex.instructions || ''),
        status,
        showResultsImmediately: Boolean(ex.show_results_immediately),
        facultyId: ex.faculty_id ? String(ex.faculty_id) : null,
        facultyName: 'Institute Examination Cell',
        questionCount: 0,
        attemptCount: 0,
        submittedCount: 0,
        subjects: subjectsByExam.get(id) || [],
        createdAt: String(ex.created_at || ''),
        updatedAt: String(ex.updated_at || ex.created_at || ''),
        approval: approvalByExam.get(id) || null,
      });
    }
  }

  const reportCards = ((cardsRes.error ? [] : cardsRes.data) || []).map((r) =>
    mapReportCardRow(r as Record<string, unknown>, studentMap, examLookupMap),
  );

  return {
    finalizedExams,
    reportCards,
    migrationRequired,
    migrationNote: migrationRequired
      ? 'Apply supabase/migrations/0013_report_cards_qr.sql in Supabase SQL Editor to enable Result Approvals & QR PDF Report Cards.'
      : undefined,
  };
}

async function computeSnapshotsForExam(params: {
  supabase: SupabaseClient;
  examinationId: string;
  publishRanks: boolean;
  targetStudentId?: string;
}): Promise<
  | {
      ok: true;
      examTitle: string;
      entries: Array<{ studentId: string; snapshot: ReportCardSnapshot }>;
    }
  | { ok: false; status: number; error: string }
> {
  const { supabase, examinationId, publishRanks, targetStudentId } = params;

  const { data: examRow, error: examErr } = await supabase
    .from('examinations')
    .select('*')
    .eq('id', examinationId)
    .maybeSingle();

  if (examErr || !examRow) {
    return { ok: false, status: 404, error: 'Examination not found.' };
  }

  const batchId = String(examRow.batch_id);
  const sessionId = examRow.session_id ? String(examRow.session_id) : null;

  const [batchRes, coursesRes, sessionsRes, examSubjRes, subjectsRes, enrollRes, marksRes, attemptsRes] =
    await Promise.all([
      supabase.from('batches').select('id, name, course_id, session_id').eq('id', batchId).maybeSingle(),
      supabase.from('courses').select('id, name, program'),
      supabase.from('academic_sessions').select('id, name'),
      supabase.from('exam_subjects').select('id, subject_id, max_marks').eq('examination_id', examinationId),
      supabase.from('subjects').select('id, name'),
      supabase.from('batch_students').select('student_id').eq('batch_id', batchId).eq('status', 'active'),
      supabase.from('student_marks').select('*').eq('examination_id', examinationId),
      supabase.from('exam_attempts').select('student_id, auto_score, status').eq('examination_id', examinationId),
    ]);

  const batchRow = (batchRes.data || {}) as Record<string, unknown>;
  const courseMap = new Map(
    ((coursesRes.data || []) as Array<Record<string, unknown>>).map((c) => [
      String(c.id),
      String(c.name || c.program || 'Course'),
    ]),
  );
  const sessionMap = new Map(
    ((sessionsRes.data || []) as Array<Record<string, unknown>>).map((s) => [String(s.id), String(s.name || '')]),
  );
  const subjectNameMap = new Map(
    ((subjectsRes.data || []) as Array<Record<string, unknown>>).map((s) => [String(s.id), String(s.name || 'Subject')]),
  );

  const resolvedCourseName = courseMap.get(String(batchRow.course_id || '')) || 'JEE / NEET Classroom';
  const resolvedSessionName =
    sessionMap.get(sessionId || String(batchRow.session_id || '')) || 'Active Session';
  const resolvedBatchName = String(batchRow.name || 'Batch');

  const enrolledIds = new Set<string>(
    ((enrollRes.data || []) as Array<Record<string, unknown>>).map((e) => String(e.student_id)),
  );
  const markStudentIds = ((marksRes.data || []) as Array<Record<string, unknown>>).map((m) => String(m.student_id));
  const attemptStudentIds = ((attemptsRes.data || []) as Array<Record<string, unknown>>)
    .filter((a) => a.status !== 'in_progress')
    .map((a) => String(a.student_id));

  const allStudentIds = Array.from(new Set([...enrolledIds, ...markStudentIds, ...attemptStudentIds]));
  if (allStudentIds.length === 0) {
    return { ok: false, status: 400, error: 'No enrolled students or evaluated marks exist for this examination yet.' };
  }

  const [studentsRes, attendanceRes] = await Promise.all([
    supabase
      .from('students')
      .select('id, admission_number, profile_id')
      .in('id', allStudentIds),
    supabase
      .from('attendance')
      .select('student_id, status')
      .in('student_id', allStudentIds),
  ]);

  const stuRows = (studentsRes.data || []) as Array<Record<string, unknown>>;
  const profIds = Array.from(new Set(stuRows.map((s) => String(s.profile_id)).filter(Boolean)));
  const profilesRes = profIds.length > 0
    ? await supabase.from('profiles').select('id, full_name').in('id', profIds)
    : { data: [] };

  const profMap = new Map(
    ((profilesRes.data || []) as Array<Record<string, unknown>>).map((p) => [
      String(p.id),
      String(p.full_name || 'Student'),
    ]),
  );

  const attByStudent = new Map<string, Array<{ status: string }>>();
  for (const a of ((attendanceRes.error ? [] : attendanceRes.data) || []) as Array<Record<string, unknown>>) {
    const sid = String(a.student_id);
    const list = attByStudent.get(sid) || [];
    list.push({ status: String(a.status) });
    attByStudent.set(sid, list);
  }

  const examSubjects = ((examSubjRes.data || []) as Array<Record<string, unknown>>).map((es) => ({
    id: String(es.id),
    subjectId: String(es.subject_id),
    subjectName: subjectNameMap.get(String(es.subject_id)) || 'Subject',
    maxMarks: Number(es.max_marks ?? 0),
  }));

  const marksMap = new Map<string, Map<string, number>>();
  for (const m of ((marksRes.data || []) as Array<Record<string, unknown>>)) {
    const sid = String(m.student_id);
    const esId = String(m.exam_subject_id);
    if (!marksMap.has(sid)) marksMap.set(sid, new Map());
    marksMap.get(sid)!.set(esId, Number(m.obtained_marks ?? 0));
  }

  const attemptsMap = new Map<string, number>();
  for (const att of ((attemptsRes.data || []) as Array<Record<string, unknown>>)) {
    if (att.status === 'submitted' || att.status === 'expired') {
      attemptsMap.set(String(att.student_id), Number(att.auto_score ?? 0));
    }
  }

  const examTotalMax = Number(examRow.total_marks ?? 100);
  const perStudentTotals: Array<{
    studentId: string;
    totalObtained: number;
    totalMax: number;
    subjects: ReportCardSubjectRow[];
  }> = [];

  for (const sid of allStudentIds) {
    const sMarks = marksMap.get(sid);
    let subjRows: ReportCardSubjectRow[] = [];
    let totalObtained = 0;
    let totalMax = 0;

    if (examSubjects.length > 0 && sMarks && sMarks.size > 0) {
      subjRows = examSubjects.map((es) => {
        const obt = sMarks.get(es.id) ?? 0;
        return { subjectName: es.subjectName, maxMarks: es.maxMarks, obtainedMarks: obt };
      });
      totalObtained = subjRows.reduce((acc, r) => acc + r.obtainedMarks, 0);
      totalMax = subjRows.reduce((acc, r) => acc + r.maxMarks, 0);
    } else if (attemptsMap.has(sid)) {
      totalObtained = attemptsMap.get(sid) ?? 0;
      totalMax = examTotalMax;
      subjRows = [{ subjectName: String(examRow.title || 'Online CBT Assessment'), maxMarks: totalMax, obtainedMarks: totalObtained }];
    } else {
      continue; // Student neither has marks entered nor submitted CBT attempt
    }

    perStudentTotals.push({
      studentId: sid,
      totalObtained: Math.round(totalObtained * 100) / 100,
      totalMax: Math.round(totalMax * 100) / 100,
      subjects: subjRows,
    });
  }

  if (perStudentTotals.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'No student scores or marks are recorded for this examination yet.',
    };
  }

  const rankMap = computeOfficialRankMap(
    perStudentTotals.map((t) => ({ studentId: t.studentId, totalObtained: t.totalObtained })),
    publishRanks,
  );

  const studentMeta = new Map(
    stuRows.map((s) => [
      String(s.id),
      {
        fullName: profMap.get(String(s.profile_id)) || 'Student',
        admissionNumber: String(s.admission_number || '—'),
      },
    ]),
  );

  const entries: Array<{ studentId: string; snapshot: ReportCardSnapshot }> = [];
  for (const t of perStudentTotals) {
    if (targetStudentId && t.studentId !== targetStudentId) continue;
    const stu = studentMeta.get(t.studentId);
    const attStats = computeDetailedAttendanceStats(attByStudent.get(t.studentId) || []);
    const pct = t.totalMax > 0 ? Math.round((t.totalObtained / t.totalMax) * 1000) / 10 : 0;

    entries.push({
      studentId: t.studentId,
      snapshot: {
        instituteName: 'SAHAR INSTITUTE',
        instituteAddress: 'Batla House, Okhla, New Delhi',
        studentName: stu?.fullName || 'Student',
        registrationNumber: stu?.admissionNumber || '—',
        courseName: resolvedCourseName,
        batchName: resolvedBatchName,
        sessionName: resolvedSessionName,
        examinationTitle: String(examRow.title || 'Examination'),
        examType: examRow.exam_type === 'offline' ? 'offline' : 'online',
        examDate: String(examRow.exam_date || ''),
        subjects: t.subjects,
        totalObtained: t.totalObtained,
        totalMax: t.totalMax,
        percentage: pct,
        officialRank: rankMap.get(t.studentId) ?? null,
        attendancePercentage: attStats.percentage ?? 100,
      },
    });
  }

  if (entries.length === 0) {
    return { ok: false, status: 404, error: 'No matching scored student record found.' };
  }

  return { ok: true, examTitle: String(examRow.title || 'Examination'), entries };
}

export async function handleAdminReportCardsRoute(params: {
  method: string;
  subRoute: string;
  body: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
  supabase: SupabaseClient;
  session: AdminSessionPayload;
  res: ResLike;
}): Promise<void> {
  const { method, subRoute, body, headers, supabase, session, res } = params;
  const actorId = await resolveActorProfileId(supabase, session);

  if (method === 'GET' && (subRoute === '' || subRoute === 'overview')) {
    const overview = await getAdminReportCardsOverview(supabase);
    res.status(200).json(overview);
    return;
  }

  if (method === 'POST' && subRoute === 'finalize') {
    const parsed = adminFinalizeExamSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid finalization payload.' });
      return;
    }

    const { examinationId, publishRanks, notes } = parsed.data;
    const now = new Date().toISOString();

    const { data: examRow } = await supabase
      .from('examinations')
      .select('id, title, status')
      .eq('id', examinationId)
      .maybeSingle();

    if (!examRow) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    // Ensure examination and its student_marks are locked as approved
    await supabase
      .from('examinations')
      .update({ status: 'approved', updated_at: now })
      .eq('id', examinationId);

    await supabase
      .from('student_marks')
      .update({ status: 'approved', updated_at: now })
      .eq('examination_id', examinationId)
      .in('status', ['draft', 'submitted']);

    const { data: approvalRow, error: appErr } = await supabase
      .from('result_approvals')
      .upsert(
        {
          examination_id: examinationId,
          status: 'finalized',
          approved_by: actorId,
          approved_at: now,
          finalized_by: actorId,
          finalized_at: now,
          publish_ranks: publishRanks,
          notes: notes || '',
        },
        { onConflict: 'examination_id' },
      )
      .select('id')
      .single();

    if (appErr) {
      res.status(isMissingPhase8Schema(appErr) ? 409 : 500).json({
        error: isMissingPhase8Schema(appErr)
          ? 'Apply supabase/migrations/0013_report_cards_qr.sql before finalizing official results.'
          : appErr.message || 'Unable to finalize official result.',
      });
      return;
    }

    await writeReportCardAudit(supabase, {
      actorId,
      actorEmail: session.email,
      action: 'result.finalized',
      entityType: 'examination',
      entityId: examinationId,
      summary: `Finalized official results for ${String(examRow.title)} (ranks ${publishRanks ? 'enabled' : 'hidden'})`,
    });

    res.status(200).json({ ok: true, approvalId: String(approvalRow?.id || '') });
    return;
  }

  if (method === 'POST' && subRoute === 'issue') {
    const parsed = adminIssueReportCardsSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid issuance request.' });
      return;
    }

    const { examinationId, studentId, appOrigin } = parsed.data;
    const { data: approvalRow, error: appErr } = await supabase
      .from('result_approvals')
      .select('*')
      .eq('examination_id', examinationId)
      .maybeSingle();

    if (appErr && isMissingPhase8Schema(appErr)) {
      res.status(409).json({
        error: 'Apply supabase/migrations/0013_report_cards_qr.sql before issuing report cards.',
      });
      return;
    }

    if (!approvalRow || approvalRow.status !== 'finalized') {
      res.status(400).json({
        error: 'Finalize this examination result first before generating official QR PDF report cards.',
      });
      return;
    }

    const computed = await computeSnapshotsForExam({
      supabase,
      examinationId,
      publishRanks: approvalRow.publish_ranks !== false,
      targetStudentId: studentId,
    });
    if (!computed.ok) {
      res.status(computed.status).json({ error: computed.error });
      return;
    }

    try {
      await ensurePrivateReportCardsBucket(supabase);
    } catch {
      res.status(500).json({ error: 'Unable to initialize private report-cards storage bucket.' });
      return;
    }

    const headerOrigin =
      typeof headers?.origin === 'string'
        ? headers.origin
        : typeof headers?.host === 'string'
          ? `https://${headers.host}`
          : '';
    const baseOrigin = sanitizeVerificationOrigin(appOrigin || headerOrigin || process.env.APP_URL);
    const now = new Date().toISOString();

    const targetIds = computed.entries.map((e) => e.studentId);
    const { data: existingCards } = await supabase
      .from('report_cards')
      .select('id, student_id, version, status')
      .eq('examination_id', examinationId)
      .in('student_id', targetIds);

    const maxVerByStudent = new Map<string, number>();
    const priorActiveIdsByStudent = new Map<string, string[]>();
    for (const c of (existingCards || []) as Array<Record<string, unknown>>) {
      const sid = String(c.student_id);
      const ver = Number(c.version ?? 0);
      maxVerByStudent.set(sid, Math.max(maxVerByStudent.get(sid) || 0, ver));
      if (c.status === 'active') {
        const list = priorActiveIdsByStudent.get(sid) || [];
        list.push(String(c.id));
        priorActiveIdsByStudent.set(sid, list);
      }
    }

    let issuedCount = 0;
    for (const entry of computed.entries) {
      const nextVersion = (maxVerByStudent.get(entry.studentId) || 0) + 1;
      const rawToken = crypto.randomBytes(24).toString('base64url');
      const tokenHash = hashVerificationToken(rawToken);
      const verificationUrl = `${baseOrigin}/verify/result/${rawToken}`;

      const pdfBuffer = await renderReportCardPdfBuffer({
        snapshot: entry.snapshot,
        verificationUrl,
        version: nextVersion,
        issuedAt: now,
      });
      const pdfSha256 = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
      const storagePath = `${examinationId}/${entry.studentId}-v${nextVersion}.pdf`;

      const { error: uploadErr } = await supabase.storage
        .from(REPORT_CARDS_BUCKET)
        .upload(storagePath, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (uploadErr) {
        res.status(500).json({ error: `Failed to store PDF for ${entry.snapshot.studentName}: ${uploadErr.message}` });
        return;
      }

      const { error: insertErr } = await supabase.from('report_cards').insert({
        student_id: entry.studentId,
        examination_id: examinationId,
        result_approval_id: String(approvalRow.id),
        verification_token_hash: tokenHash,
        version: nextVersion,
        status: 'active',
        pdf_storage_path: storagePath,
        pdf_sha256: pdfSha256,
        snapshot_payload: entry.snapshot,
        issued_by: actorId,
        issued_at: now,
      });

      if (insertErr) {
        try {
          await supabase.storage.from(REPORT_CARDS_BUCKET).remove([storagePath]);
        } catch {
          // Best-effort cleanup
        }
        res.status(500).json({ error: insertErr.message || 'Unable to save report card record.' });
        return;
      }

      // Only revoke prior active report card(s) AFTER the replacement PDF and record persisted cleanly
      const priorIds = priorActiveIdsByStudent.get(entry.studentId) || [];
      if (priorIds.length > 0) {
        await supabase
          .from('report_cards')
          .update({
            status: 'revoked',
            revoked_by: actorId,
            revoked_at: now,
            revoke_reason: 'Superseded by newer version re-issuance',
          })
          .in('id', priorIds);
      }

      issuedCount += 1;
    }

    await writeReportCardAudit(supabase, {
      actorId,
      actorEmail: session.email,
      action: 'report_card.issued',
      entityType: 'examination',
      entityId: examinationId,
      summary: `Issued ${issuedCount} QR-verified PDF report card(s) for ${computed.examTitle}`,
    });

    res.status(201).json({ ok: true, issuedCount });
    return;
  }

  if (method === 'POST' && subRoute === 'revoke') {
    const parsed = adminRevokeReportCardSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Provide a revocation reason.' });
      return;
    }

    const { reportCardId, reason } = parsed.data;
    const now = new Date().toISOString();

    const { data: existing } = await supabase
      .from('report_cards')
      .select('id, status, student_id, examination_id, version')
      .eq('id', reportCardId)
      .maybeSingle();

    if (!existing) {
      res.status(404).json({ error: 'Report card not found.' });
      return;
    }

    const { error } = await supabase
      .from('report_cards')
      .update({
        status: 'revoked',
        revoked_by: actorId,
        revoked_at: now,
        revoke_reason: reason,
      })
      .eq('id', reportCardId);

    if (error) {
      res.status(500).json({ error: error.message || 'Failed to revoke report card.' });
      return;
    }

    await writeReportCardAudit(supabase, {
      actorId,
      actorEmail: session.email,
      action: 'report_card.revoked',
      entityType: 'report_card',
      entityId: reportCardId,
      summary: `Revoked report card v${String(existing.version)}: ${reason}`,
    });

    res.status(200).json({ ok: true });
    return;
  }

  const downloadMatch = method === 'GET' ? /^([^/]+)\/download$/.exec(subRoute) : null;
  if (downloadMatch) {
    const cardId = downloadMatch[1];
    if (!UUID_REGEX.test(cardId)) {
      res.status(400).json({ error: 'Invalid report card identifier.' });
      return;
    }
    const { data: card } = await supabase
      .from('report_cards')
      .select('id, pdf_storage_path, version, snapshot_payload')
      .eq('id', cardId)
      .maybeSingle();

    if (!card || !card.pdf_storage_path) {
      res.status(404).json({ error: 'Report card PDF not found.' });
      return;
    }

    const { data: blobData, error: dlErr } = await supabase.storage
      .from(REPORT_CARDS_BUCKET)
      .download(String(card.pdf_storage_path));

    if (dlErr || !blobData) {
      res.status(404).json({ error: 'Report card PDF file could not be retrieved from storage.' });
      return;
    }

    const buf = Buffer.from(await blobData.arrayBuffer());
    const snap = (card.snapshot_payload || {}) as Partial<ReportCardSnapshot>;
    const regNo = String(snap.registrationNumber || 'Student').replace(/[^a-zA-Z0-9_-]/g, '-');
    const filename = `SAHAR-ReportCard-${regNo}-v${Number(card.version || 1)}.pdf`;

    res.status(200);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (res.send) {
      res.send(buf);
    } else if (res.end) {
      res.end(buf);
    }
    return;
  }

  res.status(404).json({ error: `Report card endpoint not found: /api/admin/report-cards/${subRoute}` });
}

export async function getStudentReportCardsWorkspace(params: {
  supabase: SupabaseClient;
  studentId: string;
}): Promise<StudentReportCardsWorkspace> {
  const { supabase, studentId } = params;
  const { data, error } = await supabase
    .from('report_cards')
    .select('*')
    .eq('student_id', studentId)
    .order('issued_at', { ascending: false });

  if (error) {
    return {
      reportCards: [],
      migrationPending: isMissingPhase8Schema(error),
    };
  }

  const emptyStuMap = new Map<string, { fullName: string; admissionNumber: string }>();
  const emptyExamMap = new Map<string, { title: string; examDate: string; batchName: string }>();

  return {
    reportCards: ((data || []) as Array<Record<string, unknown>>).map((row) =>
      mapReportCardRow(row, emptyStuMap, emptyExamMap),
    ),
    migrationPending: false,
  };
}

export async function downloadStudentReportCardPdf(params: {
  supabase: SupabaseClient;
  studentId: string;
  reportCardId: string;
}): Promise<
  | { ok: true; buffer: Buffer; filename: string }
  | { ok: false; status: number; error: string }
> {
  const { supabase, studentId, reportCardId } = params;
  if (!UUID_REGEX.test(reportCardId)) {
    return { ok: false, status: 400, error: 'Invalid report card identifier.' };
  }
  const { data: card, error } = await supabase
    .from('report_cards')
    .select('id, student_id, status, version, pdf_storage_path, snapshot_payload')
    .eq('id', reportCardId)
    .maybeSingle();

  if (error || !card) {
    return { ok: false, status: 404, error: 'Report card not found.' };
  }
  if (String(card.student_id) !== studentId) {
    return { ok: false, status: 403, error: 'Access denied: this report card belongs to another student.' };
  }
  if (card.status !== 'active') {
    return {
      ok: false,
      status: 410,
      error: 'This report card version has been revoked. Download your latest active version instead.',
    };
  }
  if (!card.pdf_storage_path) {
    return { ok: false, status: 404, error: 'PDF file has not been generated for this report card.' };
  }

  const { data: blobData, error: dlErr } = await supabase.storage
    .from(REPORT_CARDS_BUCKET)
    .download(String(card.pdf_storage_path));

  if (dlErr || !blobData) {
    return { ok: false, status: 404, error: 'Unable to retrieve PDF file from storage.' };
  }

  const buffer = Buffer.from(await blobData.arrayBuffer());
  const snap = (card.snapshot_payload || {}) as Partial<ReportCardSnapshot>;
  const regNo = String(snap.registrationNumber || 'Student').replace(/[^a-zA-Z0-9_-]/g, '-');
  return {
    ok: true,
    buffer,
    filename: `SAHAR-ReportCard-${regNo}-v${Number(card.version || 1)}.pdf`,
  };
}

export async function verifyPublicReportToken(params: {
  supabase: SupabaseClient | null;
  token: string;
}): Promise<{ statusCode: number; payload: PublicVerifiedReportPayload }> {
  const { supabase, token } = params;
  if (!isValidVerificationTokenFormat(token)) {
    return {
      statusCode: 400,
      payload: {
        found: false,
        status: 'invalid',
        message: 'Invalid verification token format.',
      },
    };
  }

  if (!supabase) {
    return {
      statusCode: 503,
      payload: {
        found: false,
        status: 'invalid',
        message: 'Verification database is temporarily unavailable.',
      },
    };
  }

  const tokenHash = hashVerificationToken(token);
  const { data, error } = await supabase
    .from('report_cards')
    .select('status, version, issued_at, revoked_at, revoke_reason, pdf_sha256, snapshot_payload')
    .eq('verification_token_hash', tokenHash)
    .maybeSingle();

  if (error) {
    if (isMissingPhase8Schema(error)) {
      return {
        statusCode: 503,
        payload: {
          found: false,
          status: 'invalid',
          message: 'Verification database schema is not yet initialized.',
        },
      };
    }
    return {
      statusCode: 503,
      payload: {
        found: false,
        status: 'invalid',
        message: 'Verification service is temporarily unavailable.',
      },
    };
  }

  if (!data) {
    return {
      statusCode: 404,
      payload: sanitizePublicVerificationPayload({ row: null }),
    };
  }

  const payload = sanitizePublicVerificationPayload({
    row: {
      status: String(data.status || 'active'),
      version: Number(data.version ?? 1),
      issued_at: String(data.issued_at || ''),
      revoked_at: data.revoked_at ? String(data.revoked_at) : null,
      revoke_reason: String(data.revoke_reason || ''),
      pdf_sha256: String(data.pdf_sha256 || ''),
      snapshot_payload: data.snapshot_payload,
    },
  });

  return {
    statusCode: 200,
    payload,
  };
}
