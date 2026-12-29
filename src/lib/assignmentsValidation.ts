import { z } from 'zod';
import { validateGoogleDriveUrl } from './materialsValidation.js';
import type { SubmissionStatus } from './portalTypes.js';

export const MAX_SUBMISSION_FILE_BYTES = 2_500_000; // 2.5 MB raw limit so base64 stays safely under Vercel 4.5 MB cap

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus | 'pending', string> = {
  pending: 'Pending Submission',
  submitted: 'Submitted',
  late: 'Submitted Late',
  evaluated: 'Evaluated',
  returned: 'Returned for Revision',
};

export function getSubmissionStatusTextClass(status: SubmissionStatus | 'pending'): string {
  if (status === 'evaluated') return 'text-[var(--success)] font-semibold';
  if (status === 'submitted') return 'text-[var(--accent-text)] font-semibold';
  if (status === 'late' || status === 'returned') return 'text-[var(--warning)] font-semibold';
  return 'text-[var(--text-muted)] font-medium';
}

export function isValidDueDateString(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  const ts = Date.parse(trimmed);
  return Number.isFinite(ts);
}

export function normalizeDueDateIso(value: string): string {
  const trimmed = value.trim();
  // If user passes date-only YYYY-MM-DD, default due time to end of day 23:59 IST (+05:30)
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}T23:59:00+05:30`).toISOString();
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? trimmed : d.toISOString();
}

export function isAssignmentOverdue(dueDateIso: string, now = new Date()): boolean {
  const dueMs = Date.parse(dueDateIso);
  if (!Number.isFinite(dueMs)) return false;
  return now.getTime() > dueMs;
}

export function computeSubmissionStatusOnSubmit(
  dueDateIso: string,
  now = new Date(),
): 'submitted' | 'late' {
  return isAssignmentOverdue(dueDateIso, now) ? 'late' : 'submitted';
}

export function formatDueDateDisplay(dueDateIso: string): string {
  const d = new Date(dueDateIso);
  if (Number.isNaN(d.getTime())) return dueDateIso.slice(0, 10);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const assignmentCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Enter an assignment title (at least 3 characters).')
    .max(150, 'Title must be under 150 characters.'),
  description: z
    .string()
    .trim()
    .max(1500, 'Instructions must be under 1500 characters.')
    .optional()
    .default(''),
  batchId: z.string().uuid('Select a valid batch.'),
  subjectId: z.string().uuid('Select a valid subject.'),
  facultyId: z.string().uuid().optional().nullable(),
  dueDate: z
    .string()
    .trim()
    .refine(isValidDueDateString, 'Enter a valid due date.'),
  maxMarks: z.coerce
    .number()
    .positive('Max marks must be greater than zero.')
    .max(1000, 'Max marks cannot exceed 1000.')
    .default(20),
  referenceUrl: z
    .string()
    .trim()
    .optional()
    .default('')
    .superRefine((val, ctx) => {
      if (!val) return;
      const check = validateGoogleDriveUrl(val);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.error || 'Enter a valid Google Drive link for the reference sheet.',
        });
      }
    }),
  isPublished: z.boolean().optional().default(true),
});

export const assignmentUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().max(1500).optional(),
    batchId: z.string().uuid().optional(),
    subjectId: z.string().uuid().optional(),
    dueDate: z.string().trim().refine(isValidDueDateString, 'Invalid due date.').optional(),
    maxMarks: z.coerce.number().positive().max(1000).optional(),
    referenceUrl: z
      .string()
      .trim()
      .superRefine((val, ctx) => {
        if (!val) return;
        const check = validateGoogleDriveUrl(val);
        if (!check.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: check.error || 'Enter a valid Google Drive reference link.',
          });
        }
      })
      .optional(),
    isPublished: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide at least one field to update.',
  });

export interface ValidatedSubmissionFile {
  ok: true;
  mimeType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';
  extension: 'pdf' | 'png' | 'jpg' | 'webp';
  bytes: Buffer;
}

export function decodeAndValidateSubmissionFile(
  dataUrl: string,
): ValidatedSubmissionFile | { ok: false; error: string } {
  const match = /^data:(application\/pdf|image\/png|image\/jpeg|image\/webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    dataUrl.trim(),
  );
  if (!match) {
    return {
      ok: false,
      error: 'Upload a PDF, PNG, JPEG, or WebP homework file.',
    };
  }

  const mime = match[1].toLowerCase() as ValidatedSubmissionFile['mimeType'];
  const bytes = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (bytes.length < 32) {
    return { ok: false, error: 'Uploaded file appears empty or corrupted.' };
  }
  if (bytes.length > MAX_SUBMISSION_FILE_BYTES) {
    return {
      ok: false,
      error: 'Uploaded homework file exceeds the 2.5 MB limit. Compress the PDF or share a Google Drive link instead.',
    };
  }

  if (mime === 'application/pdf') {
    if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return { ok: false, error: 'Invalid PDF header. Upload a real PDF document.' };
    }
    return { ok: true, mimeType: mime, extension: 'pdf', bytes };
  }
  if (mime === 'image/png') {
    if (!(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)) {
      return { ok: false, error: 'Invalid PNG image signature.' };
    }
    return { ok: true, mimeType: mime, extension: 'png', bytes };
  }
  if (mime === 'image/jpeg') {
    if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) {
      return { ok: false, error: 'Invalid JPEG image signature.' };
    }
    return { ok: true, mimeType: mime, extension: 'jpg', bytes };
  }
  if (
    bytes.subarray(0, 4).toString('ascii') !== 'RIFF' ||
    bytes.subarray(8, 12).toString('ascii') !== 'WEBP'
  ) {
    return { ok: false, error: 'Invalid WebP image signature.' };
  }
  return { ok: true, mimeType: 'image/webp', extension: 'webp', bytes };
}

export const studentSubmissionSchema = z
  .object({
    assignmentId: z.string().uuid('Select a valid assignment.'),
    submissionUrl: z
      .string()
      .trim()
      .optional()
      .default('')
      .superRefine((val, ctx) => {
        if (!val) return;
        const check = validateGoogleDriveUrl(val);
        if (!check.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              check.error ||
              'Enter a valid HTTPS Google Drive or Google Docs link for your submission.',
          });
        }
      }),
    submissionNotes: z
      .string()
      .trim()
      .max(2000, 'Submission notes must be under 2000 characters.')
      .optional()
      .default(''),
    fileDataUrl: z.string().optional().default(''),
    fileName: z.string().trim().max(160).optional().default(''),
  })
  .refine(
    (d) => Boolean(d.submissionUrl.trim() || d.fileDataUrl.trim() || d.submissionNotes.trim().length >= 5),
    {
      message: 'Attach a PDF/image file, paste a Google Drive link, or write your solution notes (min 5 chars).',
    },
  );

export const evaluateSubmissionSchema = z.object({
  submissionId: z.string().uuid('Invalid submission reference.'),
  marks: z.coerce.number().min(0, 'Marks cannot be negative.').max(1000),
  status: z.enum(['evaluated', 'returned']).default('evaluated'),
  feedback: z
    .string()
    .trim()
    .max(1200, 'Feedback must be under 1200 characters.')
    .optional()
    .default(''),
});
