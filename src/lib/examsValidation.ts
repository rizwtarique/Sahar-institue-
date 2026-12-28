import { z } from 'zod';
import type {
  ExamOption,
  ExamQuestionTypeLike,
} from './examsInternalTypes';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const examTypeSchema = z.enum(['online', 'offline']);
export const examStatusSchema = z.enum([
  'draft',
  'scheduled',
  'live',
  'completed',
  'submitted_for_approval',
  'approved',
  'returned',
]);
export const questionTypeSchema = z.enum(['single_choice', 'multiple_choice']);

export const examTemplateSectionSchema = z.object({
  title: z.string().trim().min(1, 'Section title is required.').max(120),
  subjectId: z.string().regex(UUID_REGEX, 'Select a valid subject.').nullable().optional(),
  questionCount: z.coerce.number().int().min(1).max(300),
  marksPerQuestion: z.coerce.number().min(0.25).max(100),
  negativeMarks: z.coerce.number().min(0).max(100).default(0),
});

export const examTemplateSchema = z.object({
  batchId: z.string().regex(UUID_REGEX, 'Select a valid batch.'),
  subjectId: z.string().regex(UUID_REGEX).nullable().optional(),
  name: z.string().trim().min(3, 'Template name must be at least 3 characters.').max(140),
  description: z.string().trim().max(1000).optional().default(''),
  examType: examTypeSchema.default('online'),
  defaultDurationMinutes: z.coerce
    .number()
    .int()
    .min(5, 'Duration must be at least 5 minutes.')
    .max(600, 'Duration cannot exceed 600 minutes.'),
  defaultMarksPerQuestion: z.coerce.number().min(0.25).max(100),
  defaultNegativeMarks: z.coerce.number().min(0).max(100).default(0),
  sections: z.array(examTemplateSectionSchema).max(20).optional().default([]),
  instructions: z.string().trim().max(4000).optional().default(''),
  isDefault: z.boolean().optional().default(true),
});

export const examTemplateUpdateSchema = examTemplateSchema.partial();

export const examSubjectInputSchema = z.object({
  subjectId: z.string().regex(UUID_REGEX, 'Select a valid subject.'),
  maxMarks: z.coerce.number().min(1, 'Max marks must be at least 1.').max(2000),
});

export const examCreateSchema = z
  .object({
    title: z.string().trim().min(3, 'Exam title must be at least 3 characters.').max(160),
    description: z.string().trim().max(2000).optional().default(''),
    examType: examTypeSchema.default('online'),
    templateId: z.string().regex(UUID_REGEX).nullable().optional(),
    batchId: z.string().regex(UUID_REGEX, 'Select a valid batch.'),
    sessionId: z.string().regex(UUID_REGEX).nullable().optional(),
    examDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format for exam date.'),
    startsAt: z.string().trim().nullable().optional(),
    endsAt: z.string().trim().nullable().optional(),
    durationMinutes: z.coerce
      .number()
      .int()
      .min(5, 'Duration must be at least 5 minutes.')
      .max(600, 'Duration cannot exceed 600 minutes.'),
    totalMarks: z.coerce.number().min(1, 'Total marks must be at least 1.').max(5000),
    passingMarks: z.coerce.number().min(0).max(5000).default(0),
    instructions: z.string().trim().max(5000).optional().default(''),
    status: examStatusSchema.optional().default('draft'),
    showResultsImmediately: z.boolean().optional().default(true),
    facultyId: z.string().regex(UUID_REGEX).nullable().optional(),
    subjects: z.array(examSubjectInputSchema).min(1, 'Assign at least one subject to the examination.'),
  })
  .superRefine((val, ctx) => {
    if (val.passingMarks > val.totalMarks) {
      ctx.addIssue({
        code: 'custom',
        path: ['passingMarks'],
        message: 'Passing marks cannot exceed total marks.',
      });
    }
    const seen = new Set<string>();
    for (const s of val.subjects) {
      if (seen.has(s.subjectId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['subjects'],
          message: 'Each subject can appear only once per examination.',
        });
        break;
      }
      seen.add(s.subjectId);
    }
    if (val.startsAt && val.endsAt) {
      const startMs = new Date(val.startsAt).getTime();
      const endMs = new Date(val.endsAt).getTime();
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        ctx.addIssue({
          code: 'custom',
          path: ['endsAt'],
          message: 'Exam window closing time must be after opening time.',
        });
      }
    }
  });

export const examUpdateSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  examType: examTypeSchema.optional(),
  batchId: z.string().regex(UUID_REGEX).optional(),
  examDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  startsAt: z.string().trim().nullable().optional(),
  endsAt: z.string().trim().nullable().optional(),
  durationMinutes: z.coerce.number().int().min(5).max(600).optional(),
  totalMarks: z.coerce.number().min(1).max(5000).optional(),
  passingMarks: z.coerce.number().min(0).max(5000).optional(),
  instructions: z.string().trim().max(5000).optional(),
  status: examStatusSchema.optional(),
  showResultsImmediately: z.boolean().optional(),
  subjects: z.array(examSubjectInputSchema).min(1).optional(),
});

export const examOptionInputSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, 'Option ID required.')
    .max(24)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Option ID may contain only letters, numbers, _ or -.'),
  label: z.string().trim().min(1).max(12),
  text: z.string().trim().min(1, 'Option text cannot be empty.').max(1500),
});

export const examQuestionSchema = z
  .object({
    questionId: z.string().regex(UUID_REGEX).optional(),
    subjectId: z.string().regex(UUID_REGEX).nullable().optional(),
    questionOrder: z.coerce.number().int().min(1).max(1000).optional(),
    questionType: questionTypeSchema.default('single_choice'),
    questionText: z
      .string()
      .trim()
      .min(3, 'Question prompt must be at least 3 characters.')
      .max(8000),
    options: z
      .array(examOptionInputSchema)
      .min(2, 'Provide at least 2 answer options.')
      .max(8, 'At most 8 answer options are allowed per question.'),
    correctOptionIds: z
      .array(z.string().trim().min(1))
      .min(1, 'Select at least one correct option.'),
    marks: z.coerce.number().min(0.25, 'Marks must be greater than 0.').max(100),
    negativeMarks: z.coerce.number().min(0).max(100).default(0),
    explanation: z.string().trim().max(4000).optional().default(''),
  })
  .superRefine((val, ctx) => {
    const optionIds = new Set<string>();
    for (const opt of val.options) {
      if (optionIds.has(opt.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['options'],
          message: `Duplicate option ID "${opt.id}".`,
        });
        return;
      }
      optionIds.add(opt.id);
    }

    const uniqueCorrect = Array.from(new Set(val.correctOptionIds));
    for (const cid of uniqueCorrect) {
      if (!optionIds.has(cid)) {
        ctx.addIssue({
          code: 'custom',
          path: ['correctOptionIds'],
          message: `Correct option "${cid}" must match one of the configured options.`,
        });
        return;
      }
    }

    if (val.questionType === 'single_choice' && uniqueCorrect.length !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['correctOptionIds'],
        message: 'Single-choice questions must have exactly 1 correct option.',
      });
    }
  });

export const saveExamAnswerSchema = z.object({
  questionId: z.string().regex(UUID_REGEX, 'Invalid question identifier.'),
  selectedOptionIds: z.array(z.string().trim().min(1).max(24)).max(8).default([]),
  isMarkedForReview: z.boolean().optional().default(false),
});

export const offlineMarksEntrySchema = z.object({
  examinationId: z.string().regex(UUID_REGEX, 'Select a valid examination.'),
  submitForApproval: z.boolean().optional().default(false),
  entries: z
    .array(
      z.object({
        examSubjectId: z.string().regex(UUID_REGEX),
        studentId: z.string().regex(UUID_REGEX),
        obtainedMarks: z.coerce.number().min(0, 'Marks cannot be negative.').max(2000),
        remarks: z.string().trim().max(400).optional().default(''),
      }),
    )
    .min(1, 'Provide at least one student mark entry.')
    .max(500),
});

export const adminExamReviewSchema = z.object({
  examinationId: z.string().regex(UUID_REGEX),
  decision: z.enum(['approve', 'return']),
  note: z.string().trim().max(500).optional().default(''),
});

export interface ScoreableQuestion {
  id: string;
  subjectId?: string | null;
  questionType: ExamQuestionTypeLike;
  correctOptionIds: string[];
  marks: number;
  negativeMarks: number;
}

export interface QuestionScoreResult {
  questionId: string;
  answered: boolean;
  isCorrect: boolean;
  marksAwarded: number;
}

export interface ExamAttemptGradeSummary {
  totalScore: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  perQuestion: QuestionScoreResult[];
  subjectTotals: Record<string, number>;
}

function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeOptionIdList(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const clean = ids
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter(Boolean);
  return Array.from(new Set(clean)).sort();
}

export function computeQuestionScore(
  question: ScoreableQuestion,
  selectedOptionIds: string[],
): QuestionScoreResult {
  const selected = normalizeOptionIdList(selectedOptionIds);
  const expected = normalizeOptionIdList(question.correctOptionIds);

  if (selected.length === 0) {
    return {
      questionId: question.id,
      answered: false,
      isCorrect: false,
      marksAwarded: 0,
    };
  }

  const exactMatch =
    selected.length === expected.length &&
    selected.every((id, index) => id === expected[index]);

  if (exactMatch) {
    return {
      questionId: question.id,
      answered: true,
      isCorrect: true,
      marksAwarded: roundScore(question.marks),
    };
  }

  return {
    questionId: question.id,
    answered: true,
    isCorrect: false,
    marksAwarded: roundScore(-Math.abs(question.negativeMarks || 0)),
  };
}

export function gradeExamAttempt(
  questions: ScoreableQuestion[],
  answerByQuestionId: Map<string, string[]>,
): ExamAttemptGradeSummary {
  let totalScore = 0;
  let maxScore = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  const perQuestion: QuestionScoreResult[] = [];
  const subjectTotals: Record<string, number> = {};

  for (const q of questions) {
    maxScore += q.marks;
    const selected = answerByQuestionId.get(q.id) || [];
    const result = computeQuestionScore(q, selected);
    perQuestion.push(result);
    totalScore += result.marksAwarded;

    if (!result.answered) {
      unansweredCount += 1;
    } else if (result.isCorrect) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }

    if (q.subjectId) {
      subjectTotals[q.subjectId] = roundScore(
        (subjectTotals[q.subjectId] || 0) + result.marksAwarded,
      );
    }
  }

  return {
    totalScore: roundScore(totalScore),
    maxScore: roundScore(maxScore),
    correctCount,
    wrongCount,
    unansweredCount,
    perQuestion,
    subjectTotals,
  };
}

export function computeAttemptExpiresAt(params: {
  startedAt: Date;
  durationMinutes: number;
  examEndsAt?: string | null;
}): Date {
  const durationEndMs = params.startedAt.getTime() + params.durationMinutes * 60 * 1000;
  if (params.examEndsAt) {
    const windowEndMs = new Date(params.examEndsAt).getTime();
    if (Number.isFinite(windowEndMs) && windowEndMs < durationEndMs) {
      return new Date(windowEndMs);
    }
  }
  return new Date(durationEndMs);
}

export function isAttemptExpired(
  expiresAtIso: string,
  now: Date = new Date(),
  graceSeconds: number = 15,
): boolean {
  const expMs = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(expMs)) return false;
  return now.getTime() > expMs + graceSeconds * 1000;
}

export function computeRemainingSeconds(expiresAtIso: string, now: Date = new Date()): number {
  const expMs = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(expMs)) return 0;
  return Math.max(0, Math.floor((expMs - now.getTime()) / 1000));
}

export function stripQuestionAnswerKey<
  T extends {
    id: string;
    examinationId: string;
    subjectId: string | null;
    subjectName: string;
    questionOrder: number;
    questionType: ExamQuestionTypeLike;
    questionText: string;
    options: ExamOption[];
    marks: number;
    negativeMarks: number;
    correctOptionIds?: unknown;
    explanation?: unknown;
  },
>(question: T): {
  id: string;
  examinationId: string;
  subjectId: string | null;
  subjectName: string;
  questionOrder: number;
  questionType: ExamQuestionTypeLike;
  questionText: string;
  options: ExamOption[];
  marks: number;
  negativeMarks: number;
} {
  return {
    id: question.id,
    examinationId: question.examinationId,
    subjectId: question.subjectId,
    subjectName: question.subjectName,
    questionOrder: question.questionOrder,
    questionType: question.questionType,
    questionText: question.questionText,
    options: question.options,
    marks: question.marks,
    negativeMarks: question.negativeMarks,
  };
}
