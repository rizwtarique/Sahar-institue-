import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  renderReportCardPdfBuffer,
  sanitizeVerificationOrigin,
  toWinAnsiSafe,
  verifyPublicReportToken,
} from './reportCardsService';
import type { ReportCardSnapshot } from '../src/lib/portalTypes';

const BASE_SNAPSHOT: ReportCardSnapshot = {
  instituteName: 'SAHAR INSTITUTE',
  instituteAddress: 'Batla House, Okhla, New Delhi',
  studentName: 'Aarav Khan',
  registrationNumber: 'SI-2026-004',
  courseName: 'IIT-JEE Pinnacle',
  batchName: 'JEE 12 Morning',
  sessionName: '2026-27',
  examinationTitle: 'Major Test 01',
  examType: 'online',
  examDate: '2026-07-30',
  subjects: [
    { subjectName: 'Physics', maxMarks: 100, obtainedMarks: 88 },
    { subjectName: 'Chemistry', maxMarks: 100, obtainedMarks: 91 },
    { subjectName: 'Mathematics', maxMarks: 100, obtainedMarks: 84 },
  ],
  totalObtained: 263,
  totalMax: 300,
  percentage: 87.7,
  officialRank: 2,
  attendancePercentage: 95,
};

test('renderReportCardPdfBuffer generates a readable single-page A4 PDF with QR code', async () => {
  const buf = await renderReportCardPdfBuffer({
    snapshot: BASE_SNAPSHOT,
    verificationUrl: 'https://saharinstitute.in/verify/result/testtoken1234567890',
    version: 1,
    issuedAt: '2026-08-01T10:00:00Z',
  });

  assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(buf.byteLength > 2000);

  const loaded = await PDFDocument.load(buf);
  assert.equal(loaded.getPageCount(), 1);
});

test('renderReportCardPdfBuffer generates cleanly when officialRank is null', async () => {
  const buf = await renderReportCardPdfBuffer({
    snapshot: { ...BASE_SNAPSHOT, officialRank: null },
    verificationUrl: 'https://saharinstitute.in/verify/result/testtoken1234567890',
    version: 2,
    issuedAt: '2026-08-02T10:00:00Z',
  });

  assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
  const loaded = await PDFDocument.load(buf);
  assert.equal(loaded.getPageCount(), 1);
});

test('toWinAnsiSafe and renderReportCardPdfBuffer handle non-WinAnsi Unicode cleanly without throwing', async () => {
  assert.equal(toWinAnsiSafe('Fee ₹5000 ★ α Ω — Test'), 'Fee Rs.5000 — Test');

  const buf = await renderReportCardPdfBuffer({
    snapshot: {
      ...BASE_SNAPSHOT,
      studentName: 'Zoya ★ (Scholarship ₹5000)',
      examinationTitle: 'NEET Physics α/β Mock Test 🧪',
      subjects: [
        { subjectName: 'Physics α-Ray ★', maxMarks: 100, obtainedMarks: 90 },
      ],
    },
    verificationUrl: 'https://saharinstitute.in/verify/result/testtoken1234567890',
    version: 3,
    issuedAt: '2026-08-03T10:00:00Z',
  });

  assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
  const loaded = await PDFDocument.load(buf);
  assert.equal(loaded.getPageCount(), 1);
});

test('sanitizeVerificationOrigin restricts origins to https or localhost http', () => {
  assert.equal(sanitizeVerificationOrigin('https://saharinstitute.in/'), 'https://saharinstitute.in');
  assert.equal(sanitizeVerificationOrigin('http://localhost:3000'), 'http://localhost:3000');
  assert.equal(sanitizeVerificationOrigin('http://evil.example.com'), 'https://saharinstitute.in');
  assert.equal(sanitizeVerificationOrigin('javascript:alert(1)'), 'https://saharinstitute.in');
});

test('verifyPublicReportToken enforces token format and handles missing DB cleanly', async () => {
  const bad = await verifyPublicReportToken({ supabase: null, token: 'short' });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.payload.status, 'invalid');

  const noDb = await verifyPublicReportToken({ supabase: null, token: 'validtokenformat12345' });
  assert.equal(noDb.statusCode, 503);
  assert.equal(noDb.payload.found, false);
});

