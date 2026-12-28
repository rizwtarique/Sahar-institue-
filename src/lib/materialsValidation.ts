import { z } from 'zod';
import type { StudyMaterialType } from './portalTypes';

export const STUDY_MATERIAL_TYPES: readonly StudyMaterialType[] = [
  'pdf_notes',
  'study_document',
  'question_paper',
  'recorded_lecture',
  'reference_material',
] as const;

export const STUDY_MATERIAL_TYPE_LABELS: Record<StudyMaterialType, string> = {
  pdf_notes: 'PDF Notes',
  study_document: 'Study Document',
  question_paper: 'Question Paper',
  recorded_lecture: 'Recorded Lecture',
  reference_material: 'Reference Material',
};

export interface DriveUrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  resourceKind?: string;
  error?: string;
}

const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

/**
 * Validates that a URL is an HTTPS link pointing to Google Drive or Google Docs
 * with a valid resource path or file/folder identifier. Prevents arbitrary external
 * links, javascript: URIs, and open redirect abuse.
 */
export function validateGoogleDriveUrl(rawUrl: string): DriveUrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter a Google Drive share URL.' };
  }
  if (trimmed.length > 600) {
    return { valid: false, error: 'Google Drive URL is too long (max 600 characters).' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Enter a valid HTTPS Google Drive link.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Google Drive URL must start with https://.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URLs cannot contain embedded credentials.' };
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (host === 'drive.google.com') {
    const fileMatch = /^\/file\/d\/([^/]+)/.exec(path);
    if (fileMatch && DRIVE_ID_REGEX.test(fileMatch[1])) {
      return {
        valid: true,
        normalizedUrl: parsed.toString(),
        resourceKind: 'Google Drive File',
      };
    }

    const folderMatch = /^\/drive\/(?:u\/\d+\/)?folders\/([^/?]+)/.exec(path);
    if (folderMatch && DRIVE_ID_REGEX.test(folderMatch[1])) {
      return {
        valid: true,
        normalizedUrl: parsed.toString(),
        resourceKind: 'Google Drive Folder',
      };
    }

    if (path === '/open' || path === '/uc') {
      const idParam = parsed.searchParams.get('id') || '';
      if (DRIVE_ID_REGEX.test(idParam)) {
        return {
          valid: true,
          normalizedUrl: parsed.toString(),
          resourceKind: 'Google Drive Resource',
        };
      }
    }

    return {
      valid: false,
      error:
        'Use a valid Google Drive file or folder link (e.g. https://drive.google.com/file/d/... or /drive/folders/...).',
    };
  }

  if (host === 'docs.google.com') {
    const docsMatch = /^\/(document|spreadsheets|presentation|forms)\/d\/(?:e\/)?([^/]+)/.exec(path);
    if (docsMatch && DRIVE_ID_REGEX.test(docsMatch[2])) {
      const kindMap: Record<string, string> = {
        document: 'Google Doc',
        spreadsheets: 'Google Sheet',
        presentation: 'Google Slides',
        forms: 'Google Form',
      };
      return {
        valid: true,
        normalizedUrl: parsed.toString(),
        resourceKind: kindMap[docsMatch[1]] || 'Google Workspace Doc',
      };
    }

    return {
      valid: false,
      error:
        'Use a valid Google Docs, Slides, Sheets, or Forms share link under https://docs.google.com/.',
    };
  }

  return {
    valid: false,
    error: 'Only official https://drive.google.com or https://docs.google.com share links are allowed.',
  };
}

export const studyMaterialCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Enter a study material title (at least 3 characters).')
    .max(140, 'Title must be under 140 characters.'),
  description: z
    .string()
    .trim()
    .max(600, 'Description must be under 600 characters.')
    .optional()
    .default(''),
  driveUrl: z
    .string()
    .trim()
    .superRefine((val, ctx) => {
      const check = validateGoogleDriveUrl(val);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.error || 'Enter a valid Google Drive URL.',
        });
      }
    }),
  materialType: z.enum([
    'pdf_notes',
    'study_document',
    'question_paper',
    'recorded_lecture',
    'reference_material',
  ]),
  batchId: z.string().uuid('Select a valid batch.'),
  subjectId: z.string().uuid('Select a valid subject.'),
  facultyId: z.string().uuid().optional().nullable(),
  isPublished: z.boolean().optional().default(true),
});

export const studyMaterialUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(140).optional(),
    description: z.string().trim().max(600).optional(),
    driveUrl: z
      .string()
      .trim()
      .superRefine((val, ctx) => {
        const check = validateGoogleDriveUrl(val);
        if (!check.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: check.error || 'Enter a valid Google Drive URL.',
          });
        }
      })
      .optional(),
    materialType: z
      .enum([
        'pdf_notes',
        'study_document',
        'question_paper',
        'recorded_lecture',
        'reference_material',
      ])
      .optional(),
    batchId: z.string().uuid().optional(),
    subjectId: z.string().uuid().optional(),
    isPublished: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide at least one field to update.',
  });
