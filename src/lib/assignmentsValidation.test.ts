import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignmentCreateSchema,
  computeSubmissionStatusOnSubmit,
  decodeAndValidateSubmissionFile,
  evaluateSubmissionSchema,
  isAssignmentOverdue,
  normalizeDueDateIso,
  studentSubmissionSchema,
} from './assignmentsValidation';
import { isKnownRoute } from './routes';

test('assignmentCreateSchema validates required fields and optional Drive reference URL', () => {
  const valid = assignmentCreateSchema.safeParse({
    title: 'Rotational Dynamics Sheet 02',
    description: 'Solve sections A and B on A4 sheets.',
    batchId: '11111111-1111-4111-8111-111111111111',
    subjectId: '22222222-2222-4222-8222-222222222222',
    dueDate: '2026-12-30',
    maxMarks: 25,
    referenceUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view',
    isPublished: true,
  });
  assert.equal(valid.success, true);

  const badUrl = assignmentCreateSchema.safeParse({
    title: 'Test Assignment',
    batchId: '11111111-1111-4111-8111-111111111111',
    subjectId: '22222222-2222-4222-8222-222222222222',
    dueDate: '2026-12-30',
    maxMarks: 20,
    referenceUrl: 'https://evil-site.example/payload.pdf',
  });
  assert.equal(badUrl.success, false);
});

test('overdue and submission late status helpers follow due date accurately', () => {
  const dueIso = normalizeDueDateIso('2026-06-15');
  assert.equal(isAssignmentOverdue(dueIso, new Date('2026-06-15T10:00:00Z')), false);
  assert.equal(computeSubmissionStatusOnSubmit(dueIso, new Date('2026-06-15T10:00:00Z')), 'submitted');
  assert.equal(isAssignmentOverdue(dueIso, new Date('2026-06-16T10:00:00Z')), true);
  assert.equal(computeSubmissionStatusOnSubmit(dueIso, new Date('2026-06-16T10:00:00Z')), 'late');
});

test('studentSubmissionSchema enforces at least one submission artifact and valid Drive URL', () => {
  const empty = studentSubmissionSchema.safeParse({
    assignmentId: '11111111-1111-4111-8111-111111111111',
    submissionUrl: '',
    submissionNotes: '',
    fileDataUrl: '',
  });
  assert.equal(empty.success, false);

  const withNotes = studentSubmissionSchema.safeParse({
    assignmentId: '11111111-1111-4111-8111-111111111111',
    submissionNotes: 'Submitted offline notebook copy in classroom slot.',
  });
  assert.equal(withNotes.success, true);

  const withBadDrive = studentSubmissionSchema.safeParse({
    assignmentId: '11111111-1111-4111-8111-111111111111',
    submissionUrl: 'https://random-host.example/homework.pdf',
  });
  assert.equal(withBadDrive.success, false);
});

test('decodeAndValidateSubmissionFile checks PDF magic header safely', () => {
  const fakePdf = Buffer.from('NOT-A-REAL-PDF-FILE-BUT-LONG-ENOUGH-HEADER-BYTES-12345').toString('base64');
  const badRes = decodeAndValidateSubmissionFile(`data:application/pdf;base64,${fakePdf}`);
  assert.equal(badRes.ok, false);

  const realPdf = Buffer.from('%PDF-1.4\n%SAHAR TEST HOMEWORK DOCUMENT PAYLOAD 1234567890').toString('base64');
  const okRes = decodeAndValidateSubmissionFile(`data:application/pdf;base64,${realPdf}`);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.extension, 'pdf');
  }
});

test('evaluateSubmissionSchema rejects negative marks', () => {
  assert.equal(
    evaluateSubmissionSchema.safeParse({
      submissionId: '11111111-1111-4111-8111-111111111111',
      marks: -2,
      status: 'evaluated',
    }).success,
    false,
  );
  assert.equal(
    evaluateSubmissionSchema.safeParse({
      submissionId: '11111111-1111-4111-8111-111111111111',
      marks: 18.5,
      status: 'evaluated',
      feedback: 'Clear step-by-step derivation.',
    }).success,
    true,
  );
});

test('Phase 6 assignment and evaluation routes are registered', () => {
  assert.equal(isKnownRoute('/student/assignments'), true);
  assert.equal(isKnownRoute('/faculty/assignments'), true);
  assert.equal(isKnownRoute('/faculty/evaluation'), true);
});
