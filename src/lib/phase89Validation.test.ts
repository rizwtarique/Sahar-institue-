import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminFinalizeExamSchema,
  adminRevokeReportCardSchema,
  allocateInstallmentStatuses,
  computeFeeLedgerSummary,
  computeOfficialRankMap,
  feePaymentRecordSchema,
  feeStructureCreateSchema,
  isValidVerificationTokenFormat,
  sanitizePublicVerificationPayload,
  studentFeeAccountSchema,
} from './phase89Validation';
import { isKnownRoute } from './routes';

test('Phase 8 official rank computation handles ties and hides ranks when unpublished', () => {
  const entries = [
    { studentId: 's1', totalObtained: 280 },
    { studentId: 's2', totalObtained: 295 },
    { studentId: 's3', totalObtained: 280 },
    { studentId: 's4', totalObtained: 240 },
  ];

  const ranked = computeOfficialRankMap(entries, true);
  assert.equal(ranked.get('s2'), 1);
  assert.equal(ranked.get('s1'), 2);
  assert.equal(ranked.get('s3'), 2);
  assert.equal(ranked.get('s4'), 4);

  const unranked = computeOfficialRankMap(entries, false);
  assert.equal(unranked.get('s2'), null);
  assert.equal(unranked.get('s4'), null);
});

test('Phase 8 QR verification token validator & public sanitizer prevent PII exposure', () => {
  assert.equal(isValidVerificationTokenFormat('AbCdEf123456_7890-xyz'), true);
  assert.equal(isValidVerificationTokenFormat('short'), false);
  assert.equal(isValidVerificationTokenFormat('bad token with spaces!'), false);

  const invalid = sanitizePublicVerificationPayload({ row: null });
  assert.equal(invalid.found, false);
  assert.equal(invalid.status, 'invalid');

  const verified = sanitizePublicVerificationPayload({
    row: {
      status: 'active',
      version: 2,
      issued_at: '2026-08-01T10:00:00Z',
      revoked_at: null,
      revoke_reason: '',
      pdf_sha256: 'abc123',
      snapshot_payload: {
        instituteName: 'SAHAR INSTITUTE',
        studentName: 'Aarav Khan',
        registrationNumber: 'SI-2026-004',
        courseName: 'IIT-JEE Pinnacle',
        batchName: 'JEE 12 Morning',
        sessionName: '2026-27',
        examinationTitle: 'Major Test 01',
        examType: 'online',
        examDate: '2026-07-30',
        subjects: [{ subjectName: 'Physics', maxMarks: 100, obtainedMarks: 88 }],
        totalObtained: 88,
        totalMax: 100,
        percentage: 88,
        officialRank: 1,
        attendancePercentage: 94,
        // Extra PII injected into JSON must never appear on output
        email: 'secret@example.com',
        phone: '9999999999',
      } as Record<string, unknown>,
    },
  });

  assert.equal(verified.found, true);
  assert.equal(verified.status, 'verified');
  assert.equal(verified.version, 2);
  assert.equal('email' in (verified.snapshot as unknown as Record<string, unknown>), false);
  assert.equal('phone' in (verified.snapshot as unknown as Record<string, unknown>), false);

  const revoked = sanitizePublicVerificationPayload({
    row: {
      status: 'revoked',
      version: 1,
      issued_at: '2026-08-01T10:00:00Z',
      revoked_at: '2026-08-05T12:00:00Z',
      revoke_reason: 'Marks corrected in version 2',
      pdf_sha256: 'oldhash',
      snapshot_payload: { studentName: 'Aarav Khan' },
    },
  });
  assert.equal(revoked.status, 'revoked');
  assert.equal(revoked.revokeReason, 'Marks corrected in version 2');
});

test('Phase 8 admin schemas validate UUIDs and require revocation audit reasons', () => {
  const okFinal = adminFinalizeExamSchema.safeParse({
    examinationId: '11111111-1111-1111-1111-111111111111',
    publishRanks: true,
  });
  assert.equal(okFinal.success, true);

  const badRevoke = adminRevokeReportCardSchema.safeParse({
    reportCardId: '11111111-1111-1111-1111-111111111111',
    reason: 'x',
  });
  assert.equal(badRevoke.success, false);
});

test('Phase 9 fee ledger & installment allocation compute net payable, dues, and refunds accurately', () => {
  const summary = computeFeeLedgerSummary({
    totalAmount: 90000,
    discountAmount: 10000,
    ledgerEntries: [
      { entryType: 'payment', amount: 30000 },
      { entryType: 'payment', amount: 25000 },
      { entryType: 'adjustment', amount: -5000 },
      { entryType: 'refund', amount: 2000 },
    ],
  });
  assert.equal(summary.netPayable, 80000);
  assert.equal(summary.paidAmount, 48000);
  assert.equal(summary.dueAmount, 32000);

  const allocated = allocateInstallmentStatuses({
    installments: [
      { id: 'i1', amount: 30000, dueDate: '2026-04-10' },
      { id: 'i2', amount: 30000, dueDate: '2026-07-10' },
      { id: 'i3', amount: 20000, dueDate: '2026-10-10' },
    ],
    totalPaid: 48000,
    todayIso: '2026-08-01',
  });

  assert.deepEqual(allocated, [
    { id: 'i1', paidAmount: 30000, status: 'paid' },
    { id: 'i2', paidAmount: 18000, status: 'partial' },
    { id: 'i3', paidAmount: 0, status: 'pending' },
  ]);

  const overdueAllocated = allocateInstallmentStatuses({
    installments: [{ id: 'i1', amount: 15000, dueDate: '2026-04-01' }],
    totalPaid: 0,
    todayIso: '2026-05-01',
  });
  assert.equal(overdueAllocated[0].status, 'overdue');
});

test('Phase 9 fee schemas reject invalid discounts, negative cash payments, and unnoted adjustments', () => {
  const validStruct = feeStructureCreateSchema.safeParse({
    courseId: '11111111-1111-1111-1111-111111111111',
    name: 'JEE One-Year Classroom',
    totalAmount: 95000,
    installmentCount: 3,
  });
  assert.equal(validStruct.success, true);

  const badDiscount = studentFeeAccountSchema.safeParse({
    studentId: '11111111-1111-1111-1111-111111111111',
    totalAmount: 50000,
    discountAmount: 60000,
  });
  assert.equal(badDiscount.success, false);

  const badCash = feePaymentRecordSchema.safeParse({
    studentId: '11111111-1111-1111-1111-111111111111',
    entryType: 'payment',
    amount: -1000,
    paymentDate: '2026-08-01',
  });
  assert.equal(badCash.success, false);

  const badAdjustment = feePaymentRecordSchema.safeParse({
    studentId: '11111111-1111-1111-1111-111111111111',
    entryType: 'adjustment',
    amount: -1000,
    paymentDate: '2026-08-01',
    referenceNote: '',
  });
  assert.equal(badAdjustment.success, false);
});

test('Phase 8 & 9 routes are registered cleanly in routes.ts', () => {
  assert.equal(isKnownRoute('/student/report-cards'), true);
  assert.equal(isKnownRoute('/student/fees'), true);
  assert.equal(isKnownRoute('/verify/result/sampletoken1234567890'), true);
});
