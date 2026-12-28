import { z } from 'zod';
import type {
  FeeInstallmentStatus,
  PublicVerifiedReportPayload,
  ReportCardSnapshot,
} from './portalTypes';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* =========================== PHASE 8: RESULT FINALIZATION & QR TOKENS =========================== */

export const adminFinalizeExamSchema = z.object({
  examinationId: z.string().regex(UUID_REGEX, 'Select a valid examination.'),
  publishRanks: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).optional().default(''),
});

export const adminIssueReportCardsSchema = z.object({
  examinationId: z.string().regex(UUID_REGEX, 'Select a valid examination.'),
  studentId: z.string().regex(UUID_REGEX).optional(),
  appOrigin: z.string().trim().max(300).optional(),
});

export const adminRevokeReportCardSchema = z.object({
  reportCardId: z.string().regex(UUID_REGEX, 'Select a valid report card.'),
  reason: z
    .string()
    .trim()
    .min(3, 'Provide a clear audit reason (at least 3 characters) to revoke a report card.')
    .max(400),
});

export function isValidVerificationTokenFormat(token: string): boolean {
  const clean = token.trim();
  return /^[A-Za-z0-9_-]{16,128}$/.test(clean);
}

/**
 * Standard competition ranking ("1, 2, 2, 4") for finalized examinations.
 * Returns null entries when publishRanks is false.
 */
export function computeOfficialRankMap(
  totals: Array<{ studentId: string; totalObtained: number }>,
  publishRanks: boolean,
): Map<string, number | null> {
  const result = new Map<string, number | null>();
  if (!publishRanks) {
    for (const row of totals) result.set(row.studentId, null);
    return result;
  }

  const sorted = [...totals].sort((a, b) => b.totalObtained - a.totalObtained);
  let lastScore: number | null = null;
  let currentRank = 0;

  sorted.forEach((row, index) => {
    const score = Math.round(row.totalObtained * 100) / 100;
    if (lastScore === null || score < lastScore) {
      currentRank = index + 1;
      lastScore = score;
    }
    result.set(row.studentId, currentRank);
  });

  return result;
}

/**
 * Ensures zero private student account PII (email, phone, internal UUIDs, fee dues)
 * ever leaks on the public QR verification page.
 */
export function sanitizePublicVerificationPayload(params: {
  row: {
    status: string;
    version: number;
    issued_at: string;
    revoked_at: string | null;
    revoke_reason: string;
    pdf_sha256: string;
    snapshot_payload: unknown;
  } | null;
}): PublicVerifiedReportPayload {
  const { row } = params;
  if (!row) {
    return {
      found: false,
      status: 'invalid',
      message: 'This verification token is invalid or does not match any official SAHAR INSTITUTE record.',
    };
  }

  const rawSnap = (row.snapshot_payload || {}) as Partial<ReportCardSnapshot>;
  const safeSnapshot: ReportCardSnapshot = {
    instituteName: String(rawSnap.instituteName || 'SAHAR INSTITUTE'),
    instituteAddress: String(rawSnap.instituteAddress || 'Batla House, Okhla, New Delhi'),
    studentName: String(rawSnap.studentName || 'Registered Student'),
    registrationNumber: String(rawSnap.registrationNumber || '—'),
    courseName: String(rawSnap.courseName || '—'),
    batchName: String(rawSnap.batchName || '—'),
    sessionName: String(rawSnap.sessionName || '—'),
    examinationTitle: String(rawSnap.examinationTitle || 'Examination'),
    examType: rawSnap.examType === 'offline' ? 'offline' : 'online',
    examDate: String(rawSnap.examDate || ''),
    subjects: Array.isArray(rawSnap.subjects)
      ? rawSnap.subjects.map((s) => ({
          subjectName: String(s.subjectName || 'Subject'),
          maxMarks: Number(s.maxMarks ?? 0),
          obtainedMarks: Number(s.obtainedMarks ?? 0),
        }))
      : [],
    totalObtained: Number(rawSnap.totalObtained ?? 0),
    totalMax: Number(rawSnap.totalMax ?? 0),
    percentage: Number(rawSnap.percentage ?? 0),
    officialRank:
      typeof rawSnap.officialRank === 'number' && Number.isFinite(rawSnap.officialRank)
        ? rawSnap.officialRank
        : null,
    attendancePercentage: Number(rawSnap.attendancePercentage ?? 0),
  };

  if (row.status === 'revoked') {
    return {
      found: true,
      status: 'revoked',
      message: 'This report card version has been REVOKED. Request the latest issued report card from the Student Portal.',
      version: Number(row.version ?? 1),
      issuedAt: String(row.issued_at || ''),
      revokedAt: row.revoked_at ? String(row.revoked_at) : null,
      revokeReason: String(row.revoke_reason || 'Superseded or revoked by Administration'),
      pdfSha256: String(row.pdf_sha256 || ''),
      snapshot: safeSnapshot,
    };
  }

  return {
    found: true,
    status: 'verified',
    message: 'Verified official academic marksheet recorded by SAHAR INSTITUTE.',
    version: Number(row.version ?? 1),
    issuedAt: String(row.issued_at || ''),
    revokedAt: null,
    revokeReason: '',
    pdfSha256: String(row.pdf_sha256 || ''),
    snapshot: safeSnapshot,
  };
}

/* =========================== PHASE 9: FEE TRACKING & APPEND-ONLY LEDGER =========================== */

export const feeStructureCreateSchema = z.object({
  courseId: z.string().regex(UUID_REGEX, 'Select a valid course.'),
  academicSessionId: z.string().regex(UUID_REGEX).nullable().optional(),
  name: z.string().trim().min(3, 'Fee structure name must be at least 3 characters.').max(140),
  totalAmount: z.coerce
    .number()
    .min(100, 'Total fee must be at least ₹100.')
    .max(5000000, 'Total fee cannot exceed ₹50,00,000.'),
  installmentCount: z.coerce.number().int().min(1).max(24).default(1),
  description: z.string().trim().max(500).optional().default(''),
});

export const studentFeeAccountSchema = z
  .object({
    studentId: z.string().regex(UUID_REGEX, 'Select a valid student.'),
    feeStructureId: z.string().regex(UUID_REGEX).nullable().optional(),
    totalAmount: z.coerce.number().min(0, 'Total amount cannot be negative.').max(5000000),
    discountAmount: z.coerce.number().min(0, 'Discount cannot be negative.').max(5000000).default(0),
    notes: z.string().trim().max(500).optional().default(''),
    installments: z
      .array(
        z.object({
          title: z.string().trim().min(2).max(120),
          amount: z.coerce.number().min(1, 'Installment amount must be greater than 0.').max(5000000),
          dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD for due date.'),
        }),
      )
      .max(24)
      .optional()
      .default([]),
  })
  .superRefine((val, ctx) => {
    if (val.discountAmount > val.totalAmount) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountAmount'],
        message: 'Discount cannot exceed total fee amount.',
      });
    }
  });

export const feePaymentRecordSchema = z
  .object({
    studentId: z.string().regex(UUID_REGEX, 'Select a valid student.'),
    installmentId: z.string().regex(UUID_REGEX).nullable().optional(),
    entryType: z.enum(['payment', 'adjustment', 'refund']).default('payment'),
    amount: z.coerce.number().refine((v) => Number.isFinite(v) && v !== 0, 'Amount must be non-zero.'),
    paymentDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD for payment date.'),
    paymentMethod: z
      .enum(['cash', 'upi', 'bank_transfer', 'cheque', 'card', 'adjustment'])
      .default('upi'),
    receiptNumber: z.string().trim().max(64).optional().default(''),
    referenceNote: z.string().trim().max(400).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.entryType === 'payment' && val.amount <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Cash/UPI/Bank payments must be positive. Use "adjustment" for negative corrections.',
      });
    }
    if (val.entryType === 'refund' && val.amount <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Enter a positive refund amount (it will deduct cleanly from net paid).',
      });
    }
    if (val.entryType === 'adjustment' && !val.referenceNote.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['referenceNote'],
        message: 'Audit adjustment entries require a reference note explaining the correction.',
      });
    }
  });

export function computeFeeLedgerSummary(params: {
  totalAmount: number;
  discountAmount: number;
  ledgerEntries: Array<{ entryType: string; amount: number }>;
}): {
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
} {
  const round2 = (v: number) => Math.round(v * 100) / 100;
  const netPayable = round2(Math.max(0, params.totalAmount - params.discountAmount));

  let paidSum = 0;
  for (const e of params.ledgerEntries) {
    if (e.entryType === 'refund') {
      paidSum -= Math.abs(Number(e.amount || 0));
    } else {
      // 'payment' is positive; 'adjustment' can be positive or negative
      paidSum += Number(e.amount || 0);
    }
  }
  const paidAmount = round2(paidSum);
  const dueAmount = round2(Math.max(0, netPayable - paidAmount));
  return { netPayable, paidAmount, dueAmount };
}

export function allocateInstallmentStatuses(params: {
  installments: Array<{ id: string; amount: number; dueDate: string }>;
  totalPaid: number;
  todayIso?: string;
}): Array<{ id: string; paidAmount: number; status: FeeInstallmentStatus }> {
  const today = params.todayIso || new Date().toISOString().slice(0, 10);
  let remaining = Math.max(0, Math.round(params.totalPaid * 100) / 100);

  return params.installments.map((inst) => {
    const reqAmt = Math.max(0, inst.amount);
    const applied = Math.min(reqAmt, remaining);
    const paidRounded = Math.round(applied * 100) / 100;
    remaining = Math.max(0, Math.round((remaining - applied) * 100) / 100);

    let status: FeeInstallmentStatus = 'pending';
    if (paidRounded >= reqAmt && reqAmt > 0) {
      status = 'paid';
    } else if (paidRounded > 0) {
      status = 'partial';
    } else if (inst.dueDate < today) {
      status = 'overdue';
    }

    return {
      id: inst.id,
      paidAmount: paidRounded,
      status,
    };
  });
}
