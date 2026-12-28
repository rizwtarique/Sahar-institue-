import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminExamReviewSchema,
  computeAttemptExpiresAt,
  computeQuestionScore,
  computeRemainingSeconds,
  examCreateSchema,
  examQuestionSchema,
  examTemplateSchema,
  gradeExamAttempt,
  isAttemptExpired,
  offlineMarksEntrySchema,
  stripQuestionAnswerKey,
} from './examsValidation';
import { isKnownRoute } from './routes';

const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';
const UUID_C = '33333333-3333-4333-8333-333333333333';

test('examTemplateSchema validates batch default template configuration', () => {
  const valid = examTemplateSchema.safeParse({
    batchId: UUID_A,
    name: 'JEE Main Full Pattern',
    examType: 'online',
    defaultDurationMinutes: 180,
    defaultMarksPerQuestion: 4,
    defaultNegativeMarks: 1,
    sections: [
      { title: 'Physics', subjectId: UUID_B, questionCount: 25, marksPerQuestion: 4, negativeMarks: 1 },
    ],
    instructions: 'No calculators allowed.',
    isDefault: true,
  });
  assert.equal(valid.success, true);

  const badDuration = examTemplateSchema.safeParse({
    batchId: UUID_A,
    name: 'Short Quiz',
    defaultDurationMinutes: 2,
    defaultMarksPerQuestion: 4,
  });
  assert.equal(badDuration.success, false);
});

test('examQuestionSchema supports flexible custom options (2 to 6) and enforces correct option IDs', () => {
  const twoOption = examQuestionSchema.safeParse({
    questionType: 'single_choice',
    questionText: 'Entropy of an isolated system always decreases during irreversible processes.',
    options: [
      { id: 'opt-a', label: 'A', text: 'True' },
      { id: 'opt-b', label: 'B', text: 'False' },
    ],
    correctOptionIds: ['opt-b'],
    marks: 2,
    negativeMarks: 0.5,
  });
  assert.equal(twoOption.success, true);

  const fiveOptionMulti = examQuestionSchema.safeParse({
    questionType: 'multiple_choice',
    questionText: 'Select all noble gases from the list below:',
    options: [
      { id: 'opt-1', label: 'A', text: 'Helium' },
      { id: 'opt-2', label: 'B', text: 'Nitrogen' },
      { id: 'opt-3', label: 'C', text: 'Neon' },
      { id: 'opt-4', label: 'D', text: 'Argon' },
      { id: 'opt-5', label: 'E', text: 'Chlorine' },
    ],
    correctOptionIds: ['opt-1', 'opt-3', 'opt-4'],
    marks: 4,
    negativeMarks: 1,
  });
  assert.equal(fiveOptionMulti.success, true);

  const singleWithTwoCorrect = examQuestionSchema.safeParse({
    questionType: 'single_choice',
    questionText: 'Which option is correct?',
    options: [
      { id: 'a', label: 'A', text: 'Option 1' },
      { id: 'b', label: 'B', text: 'Option 2' },
    ],
    correctOptionIds: ['a', 'b'],
    marks: 4,
  });
  assert.equal(singleWithTwoCorrect.success, false);

  const unknownCorrect = examQuestionSchema.safeParse({
    questionType: 'single_choice',
    questionText: 'Valid question prompt?',
    options: [
      { id: 'a', label: 'A', text: 'One' },
      { id: 'b', label: 'B', text: 'Two' },
    ],
    correctOptionIds: ['z'],
    marks: 4,
  });
  assert.equal(unknownCorrect.success, false);
});

test('examCreateSchema enforces passingMarks <= totalMarks and unique subjects', () => {
  const ok = examCreateSchema.safeParse({
    title: 'NEET Minor Test 04',
    examType: 'online',
    batchId: UUID_A,
    examDate: '2026-09-14',
    durationMinutes: 90,
    totalMarks: 180,
    passingMarks: 72,
    subjects: [{ subjectId: UUID_B, maxMarks: 180 }],
  });
  assert.equal(ok.success, true);

  const badPassing = examCreateSchema.safeParse({
    title: 'Invalid Marks Exam',
    examType: 'offline',
    batchId: UUID_A,
    examDate: '2026-09-14',
    durationMinutes: 90,
    totalMarks: 100,
    passingMarks: 120,
    subjects: [{ subjectId: UUID_B, maxMarks: 100 }],
  });
  assert.equal(badPassing.success, false);

  const dupSubjects = examCreateSchema.safeParse({
    title: 'Dup Subjects Exam',
    examType: 'offline',
    batchId: UUID_A,
    examDate: '2026-09-14',
    durationMinutes: 90,
    totalMarks: 100,
    passingMarks: 40,
    subjects: [
      { subjectId: UUID_B, maxMarks: 50 },
      { subjectId: UUID_B, maxMarks: 50 },
    ],
  });
  assert.equal(dupSubjects.success, false);
});

test('computeQuestionScore & gradeExamAttempt apply positive, negative, and unanswered rules accurately', () => {
  const q1 = {
    id: 'q1',
    subjectId: UUID_A,
    questionType: 'single_choice' as const,
    correctOptionIds: ['b'],
    marks: 4,
    negativeMarks: 1,
  };
  const q2 = {
    id: 'q2',
    subjectId: UUID_A,
    questionType: 'multiple_choice' as const,
    correctOptionIds: ['c', 'a'],
    marks: 4,
    negativeMarks: 2,
  };
  const q3 = {
    id: 'q3',
    subjectId: UUID_B,
    questionType: 'single_choice' as const,
    correctOptionIds: ['d'],
    marks: 4,
    negativeMarks: 1,
  };

  assert.equal(computeQuestionScore(q1, ['b']).marksAwarded, 4);
  assert.equal(computeQuestionScore(q1, ['a']).marksAwarded, -1);
  assert.equal(computeQuestionScore(q1, []).marksAwarded, 0);
  // Multi-select matches regardless of option order
  assert.equal(computeQuestionScore(q2, ['a', 'c']).isCorrect, true);
  assert.equal(computeQuestionScore(q2, ['a']).marksAwarded, -2);

  const summary = gradeExamAttempt(
    [q1, q2, q3],
    new Map([
      ['q1', ['b']], // +4 (UUID_A)
      ['q2', ['a']], // -2 (UUID_A)
      // q3 unanswered -> 0 (UUID_B)
    ]),
  );

  assert.equal(summary.totalScore, 2);
  assert.equal(summary.maxScore, 12);
  assert.equal(summary.correctCount, 1);
  assert.equal(summary.wrongCount, 1);
  assert.equal(summary.unansweredCount, 1);
  assert.equal(summary.subjectTotals[UUID_A], 2);
  assert.equal(summary.subjectTotals[UUID_B], 0);
});

test('server CBT timer bounds expiresAt against exam endsAt and checks expiry cleanly', () => {
  const start = new Date('2026-09-14T10:00:00.000Z');
  const clamped = computeAttemptExpiresAt({
    startedAt: start,
    durationMinutes: 60,
    examEndsAt: '2026-09-14T10:30:00.000Z',
  });
  assert.equal(clamped.toISOString(), '2026-09-14T10:30:00.000Z');

  assert.equal(
    isAttemptExpired('2026-09-14T10:30:00.000Z', new Date('2026-09-14T10:30:10.000Z'), 15),
    false,
  );
  assert.equal(
    isAttemptExpired('2026-09-14T10:30:00.000Z', new Date('2026-09-14T10:30:20.000Z'), 15),
    true,
  );
  assert.equal(
    computeRemainingSeconds('2026-09-14T10:30:00.000Z', new Date('2026-09-14T10:25:00.000Z')),
    300,
  );
  assert.equal(
    computeRemainingSeconds('2026-09-14T10:30:00.000Z', new Date('2026-09-14T10:35:00.000Z')),
    0,
  );
});

test('stripQuestionAnswerKey omits correctOptionIds and explanation from student DTO', () => {
  const raw = {
    id: UUID_A,
    examinationId: UUID_B,
    subjectId: UUID_C,
    subjectName: 'Physics',
    questionOrder: 1,
    questionType: 'single_choice' as const,
    questionText: 'SI unit of force?',
    options: [
      { id: 'a', label: 'A', text: 'Newton' },
      { id: 'b', label: 'B', text: 'Joule' },
    ],
    correctOptionIds: ['a'],
    marks: 4,
    negativeMarks: 1,
    explanation: 'Force is measured in Newtons (kg·m/s^2).',
  };

  const safe = stripQuestionAnswerKey(raw) as Record<string, unknown>;
  assert.equal(safe.id, UUID_A);
  assert.equal('correctOptionIds' in safe, false);
  assert.equal('explanation' in safe, false);
});

test('offlineMarksEntrySchema & adminExamReviewSchema enforce valid inputs', () => {
  const marksOk = offlineMarksEntrySchema.safeParse({
    examinationId: UUID_A,
    submitForApproval: true,
    entries: [{ examSubjectId: UUID_B, studentId: UUID_C, obtainedMarks: 88.5, remarks: 'Good' }],
  });
  assert.equal(marksOk.success, true);

  const negativeMarks = offlineMarksEntrySchema.safeParse({
    examinationId: UUID_A,
    entries: [{ examSubjectId: UUID_B, studentId: UUID_C, obtainedMarks: -2 }],
  });
  assert.equal(negativeMarks.success, false);

  const review = adminExamReviewSchema.safeParse({
    examinationId: UUID_A,
    decision: 'approve',
    note: 'Verified all subject totals.',
  });
  assert.equal(review.success, true);
});

test('Phase 7 faculty & student examination routes are registered in routes.ts', () => {
  assert.equal(isKnownRoute('/faculty/tests'), true);
  assert.equal(isKnownRoute('/faculty/results'), true);
  assert.equal(isKnownRoute('/student/tests'), true);
  assert.equal(isKnownRoute('/student/results'), true);
});
