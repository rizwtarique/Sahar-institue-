import { z } from 'zod';
import { isValidSafeVideoUrl } from './advancedUtils.js';
import type { AttendanceRecord, Enquiry, EnquiryStatus, TestScore } from './types';

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export function isValidMediaUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  // Allow managed local optimized media routes
  if (/^\/api\/media\/(faculty|results)\/[a-f0-9-]{8,40}\/(card|detail|thumb)\.webp$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function isValidBlurDataUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  return /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(value) && value.length <= 4096;
}

export function isSafeExternalImageUrlSyntax(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  // Reject obvious private/loopback IPv4 literals on the client immediately
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
    return false;
  }
  return true;
}

const optionalMediaUrl = z
  .string()
  .trim()
  .max(600)
  .nullable()
  .optional()
  .refine((v) => isValidMediaUrl(v), 'Photo URL must be a valid HTTPS URL or uploaded asset.');

const optionalBlurUrl = z
  .string()
  .max(4096)
  .nullable()
  .optional()
  .refine((v) => isValidBlurDataUrl(v), 'Invalid blur placeholder.');

export const externalImageUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .min(10, 'Enter a valid HTTPS image URL.')
    .max(1000, 'Image URL is too long.')
    .refine(isSafeExternalImageUrlSyntax, 'Enter a public HTTPS direct image URL (PNG, JPEG, or WebP).'),
  folder: z.enum(['faculty', 'results']),
});

export const enquirySchema = z.object({
  studentName: z
    .string()
    .trim()
    .min(2, 'Enter the student name (at least 2 characters).')
    .max(100, 'Student name is too long.'),
  parentName: z
    .string()
    .trim()
    .max(100, 'Parent/guardian name is too long.')
    .optional()
    .default(''),
  phone: z
    .string()
    .trim()
    .transform((val) => val.replace(/[\s\-()]/g, ''))
    .refine(
      (val) => /^(?:\+91|91)?[6-9]\d{9}$/.test(val),
      'Enter a valid 10-digit Indian mobile number.',
    ),
  program: z.enum(['JEE', 'NEET'], {
    error: 'Choose JEE or NEET.',
  }),
  currentClass: z
    .string()
    .trim()
    .min(1, 'Select the current class or academic level.')
    .max(50),
  preferredCallbackTime: z.string().trim().max(60).optional().default('Anytime (10 AM – 7 PM)'),
  consentToContact: z.literal(true, {
    error: 'Please confirm consent so our admissions desk can contact you.',
  }),
  sourcePage: z.string().trim().max(120).optional().default('/'),
  website: z.string().optional().default(''),
});

export type EnquiryInput = z.input<typeof enquirySchema>;
export type ValidatedEnquiry = z.output<typeof enquirySchema>;

export const enquiryStatusSchema = z.enum([
  'new',
  'contacted',
  'interested',
  'counselling',
  'followup_required',
  'admitted',
  'not_interested',
  'closed',
]);

export const enquiryUpdateSchema = z.object({
  status: enquiryStatusSchema.optional(),
  adminNotes: z.string().max(1500).optional(),
  email: z.string().trim().max(160).optional(),
  enquirySource: z.string().trim().max(80).optional(),
  isTestOrArchived: z.boolean().optional(),
});

export const courseCreateSchema = z.object({
  name: z.string().trim().min(3).max(120),
  program: z.enum(['JEE', 'NEET']),
  targetClass: z.string().trim().min(2).max(60),
  duration: z.string().trim().min(2).max(60),
  weeklyHours: z.string().trim().max(60).optional().default('18 hrs / week'),
  description: z.string().trim().min(10).max(500),
  subjects: z.array(z.string().trim().min(1)).min(1),
  isPublished: z.boolean().default(true),
});

export const facultyCreateSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter the faculty full name.').max(100),
  subject: z.string().trim().min(2, 'Select a subject or specialization.').max(80),
  designation: z.string().trim().max(120).optional().default(''),
  qualification: z.string().trim().max(140).optional().default(''),
  experienceText: z.string().trim().max(100).optional().default(''),
  bio: z.string().trim().min(10, 'Enter a short biography (at least 10 characters).').max(800),
  achievements: z.string().trim().max(500).optional().default(''),
  photoUrl: optionalMediaUrl,
  photoDetailUrl: optionalMediaUrl,
  photoThumbUrl: optionalMediaUrl,
  photoBlurUrl: optionalBlurUrl,
  displayOrder: z.number().int().min(0).max(9999).optional().default(0),
  isPublished: z.boolean().default(true),
  isArchived: z.boolean().optional().default(false),
  videoUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine((v) => isValidSafeVideoUrl(v), 'Enter a valid YouTube or Vimeo HTTPS video link.'),
  videoThumbnailUrl: optionalMediaUrl,
  videoDescription: z.string().trim().max(600).optional().default(''),
  videoPublished: z.boolean().optional().default(false),
});

export const facultyUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(100).optional(),
  subject: z.string().trim().min(2).max(80).optional(),
  designation: z.string().trim().max(120).optional(),
  qualification: z.string().trim().max(140).optional(),
  experienceText: z.string().trim().max(100).optional(),
  bio: z.string().trim().min(10).max(800).optional(),
  achievements: z.string().trim().max(500).optional(),
  photoUrl: optionalMediaUrl,
  photoDetailUrl: optionalMediaUrl,
  photoThumbUrl: optionalMediaUrl,
  photoBlurUrl: optionalBlurUrl,
  displayOrder: z.number().int().min(0).max(9999).optional(),
  isPublished: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  videoUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine((v) => isValidSafeVideoUrl(v), 'Enter a valid YouTube or Vimeo HTTPS video link.'),
  videoThumbnailUrl: optionalMediaUrl,
  videoDescription: z.string().trim().max(600).optional(),
  videoPublished: z.boolean().optional(),
});

export const resultCreateSchema = z.object({
  studentDisplayName: z.string().trim().min(2, 'Enter the student name.').max(100),
  program: z.enum(['JEE', 'NEET']),
  examYear: z.number().int().min(2015).max(2035),
  rankOrScore: z.string().trim().min(1, 'Enter the rank or score.').max(80),
  percentile: z.string().trim().max(80).optional().default(''),
  achievement: z.string().trim().max(400).optional().default(''),
  streamNote: z.string().trim().max(100).optional().default('Classroom Program'),
  course: z.string().trim().max(140).optional().default(''),
  academicSession: z.string().trim().max(60).optional().default(''),
  achievementTitle: z.string().trim().max(160).optional().default(''),
  achievementBadge: z.string().trim().max(60).optional().default(''),
  successStory: z.string().trim().max(2400).optional().default(''),
  preparationJourney: z.string().trim().max(2400).optional().default(''),
  photoUrl: optionalMediaUrl,
  photoDetailUrl: optionalMediaUrl,
  photoThumbUrl: optionalMediaUrl,
  photoBlurUrl: optionalBlurUrl,
  displayOrder: z.number().int().min(0).max(9999).optional().default(0),
  permissionConfirmed: z.boolean().optional().default(true),
  isPublished: z.boolean().default(false),
  isArchived: z.boolean().optional().default(false),
});

export const resultUpdateSchema = z.object({
  studentDisplayName: z.string().trim().min(2).max(100).optional(),
  program: z.enum(['JEE', 'NEET']).optional(),
  examYear: z.number().int().min(2015).max(2035).optional(),
  rankOrScore: z.string().trim().min(1).max(80).optional(),
  percentile: z.string().trim().max(80).optional(),
  achievement: z.string().trim().max(400).optional(),
  streamNote: z.string().trim().max(100).optional(),
  course: z.string().trim().max(140).optional(),
  academicSession: z.string().trim().max(60).optional(),
  achievementTitle: z.string().trim().max(160).optional(),
  achievementBadge: z.string().trim().max(60).optional(),
  successStory: z.string().trim().max(2400).optional(),
  preparationJourney: z.string().trim().max(2400).optional(),
  photoUrl: optionalMediaUrl,
  photoDetailUrl: optionalMediaUrl,
  photoThumbUrl: optionalMediaUrl,
  photoBlurUrl: optionalBlurUrl,
  displayOrder: z.number().int().min(0).max(9999).optional(),
  permissionConfirmed: z.boolean().optional(),
  isPublished: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});

export const noticeCreateSchema = z.object({
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(5).max(1200),
  audience: z.enum(['all', 'students', 'faculty']).default('all'),
  isPublished: z.boolean().default(true),
});

export const studentCreateSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  admissionNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9\-]{5,24}$/, 'Use 5–24 letters, numbers, or hyphens (e.g. SAHAR-2026-012).'),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(120),
  phone: z.string().trim().max(20).optional().default(''),
  guardianName: z.string().trim().max(100).optional().default(''),
  program: z.enum(['JEE', 'NEET']),
  currentClass: z.string().trim().min(1).max(40),
  batchName: z.string().trim().min(2).max(80),
});

export const attendanceCreateSchema = z.object({
  studentId: z.string().min(1),
  classDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  subject: z.string().trim().min(2).max(60),
  status: z.enum(['present', 'absent', 'late']),
});

export const testScoreCreateSchema = z.object({
  studentId: z.string().min(1),
  title: z.string().trim().min(3).max(120),
  testDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  marksObtained: z.number().min(0),
  maximumMarks: z.number().positive(),
  remarks: z.string().trim().max(240).optional().default(''),
});

export const studentProfileUpdateSchema = z.object({
  phone: z
    .string()
    .trim()
    .transform((val) => val.replace(/[\s\-()]/g, ''))
    .refine((val) => val === '' || /^(?:\+91|91)?[6-9]\d{9}$/.test(val), 'Enter a valid 10-digit mobile number.'),
  preferredCallbackTime: z.string().trim().min(2).max(80),
});

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

export function isHoneypotTriggered(websiteValue: string | undefined): boolean {
  return typeof websiteValue === 'string' && websiteValue.trim().length > 0;
}

export interface EnquiryStats {
  total: number;
  byStatus: Record<EnquiryStatus, number>;
  byProgram: { JEE: number; NEET: number };
  conversionRate: number;
}

export function computeEnquiryStats(enquiries: Pick<Enquiry, 'status' | 'program'>[]): EnquiryStats {
  const byStatus: Record<EnquiryStatus, number> = {
    new: 0,
    contacted: 0,
    interested: 0,
    counselling: 0,
    followup_required: 0,
    admitted: 0,
    not_interested: 0,
    closed: 0,
  };
  const byProgram = { JEE: 0, NEET: 0 };

  for (const item of enquiries) {
    if (item.status in byStatus) byStatus[item.status] += 1;
    if (item.program in byProgram) byProgram[item.program] += 1;
  }

  const total = enquiries.length;
  const conversionRate = total === 0 ? 0 : Math.round((byStatus.admitted / total) * 100);
  return { total, byStatus, byProgram, conversionRate };
}

export function computeAttendanceRate(records: Pick<AttendanceRecord, 'status'>[]): {
  presentCount: number;
  lateCount: number;
  absentCount: number;
  total: number;
  rate: number;
} {
  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  for (const rec of records) {
    if (rec.status === 'present') presentCount += 1;
    else if (rec.status === 'late') lateCount += 1;
    else if (rec.status === 'absent') absentCount += 1;
  }
  const total = records.length;
  const attended = presentCount + lateCount;
  const rate = total === 0 ? 0 : Math.round((attended / total) * 100);
  return { presentCount, lateCount, absentCount, total, rate };
}

export function computeTestSummary(scores: Pick<TestScore, 'marksObtained' | 'maximumMarks'>[]): {
  count: number;
  averagePercent: number;
  bestPercent: number;
  latestPercent: number;
} {
  if (scores.length === 0) {
    return { count: 0, averagePercent: 0, bestPercent: 0, latestPercent: 0 };
  }
  const percentages = scores.map((s) =>
    s.maximumMarks > 0 ? Math.min(100, Math.round((s.marksObtained / s.maximumMarks) * 100)) : 0,
  );
  const sum = percentages.reduce((acc, n) => acc + n, 0);
  return {
    count: scores.length,
    averagePercent: Math.round(sum / scores.length),
    bestPercent: Math.max(...percentages),
    latestPercent: percentages[0],
  };
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'tel:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function buildTelHref(rawPhone: string): string {
  const trimmed = rawPhone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `tel:+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `tel:+${digits}`;
  return trimmed.startsWith('+') ? `tel:+${digits}` : `tel:${digits}`;
}

export function buildWhatsAppUrl(rawPhone: string, message: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${withCountry}?text=${encoded}`;
}

export function buildEnquiryWhatsAppMessage(details: {
  studentName: string;
  parentName?: string;
  phone: string;
  program: 'JEE' | 'NEET';
  currentClass: string;
  preferredCallbackTime: string;
  sourcePage?: string;
}): string {
  const programLabel =
    details.program === 'JEE' ? 'IIT-JEE (Main & Advanced)' : 'NEET-UG (Medical)';
  const lines = [
    'Hello SAHAR INSTITUTE, I would like to book admission counselling.',
    '',
    `Student Name: ${details.studentName}`,
    ...(details.parentName ? [`Parent / Guardian: ${details.parentName}`] : []),
    `Mobile Number: ${details.phone}`,
    `Program: ${programLabel}`,
    `Current Class: ${details.currentClass}`,
    `Preferred Callback: ${details.preferredCallbackTime}`,
  ];
  if (details.sourcePage) {
    lines.push(`Enquiry Page: ${details.sourcePage}`);
  }
  return lines.join('\n');
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sortFacultyList<T extends { displayOrder?: number; displayName?: string; createdAt?: string }>(
  items: T[],
): T[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

export function sortResultsList<T extends { examYear: number; displayOrder?: number; createdAt?: string }>(
  items: T[],
): T[] {
  return [...items].sort((a, b) => {
    if (b.examYear !== a.examYear) return b.examYear - a.examYear;
    const orderDiff = (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

export function isUuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

export function filterVerifiedAchievers<
  T extends {
    isPublished?: boolean;
    permissionConfirmed?: boolean;
    isArchived?: boolean;
    isSample?: boolean;
  },
>(items: T[]): T[] {
  return items.filter(
    (item) =>
      Boolean(item.isPublished) &&
      !Boolean(item.isArchived) &&
      !Boolean(item.isSample),
  );
}

export function computeMarqueeRepeatCount(itemCount: number, minCardsPerHalf = 6): number {
  if (itemCount <= 0) return 0;
  return Math.max(1, Math.ceil(minCardsPerHalf / itemCount));
}

export function computeMarqueeDurationSeconds(cardsInHalfTrack: number): number {
  if (cardsInHalfTrack <= 0) return 40;
  // Calm editorial pace strictly calibrated in the 35–45s target band
  return Math.min(45, Math.max(35, Math.round(32 + cardsInHalfTrack * 1.4)));
}

export function parseSelectedStudentId(search: string): string {
  if (!search) return '';
  const query = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(query);
  const raw = params.get('student');
  return raw ? raw.trim() : '';
}

export function isInstituteFounder(member: {
  id?: string | null;
  displayName?: string | null;
  designation?: string | null;
}): boolean {
  if (member.id === 'fac-anees-ahmad') return true;
  if (/\banees\s+ahmad\b/i.test(member.displayName || '')) return true;
  return /\bfounder\b/i.test(member.designation || '');
}

export function getCleanFacultyDesignation(member: {
  designation?: string | null;
  experienceText?: string | null;
}): string {
  const raw = (member.designation || member.experienceText || '').trim();
  if (!raw) return '';
  const cleaned = raw
    .replace(/^founder(?:\s+of\s+sahar(?:\s+institute)?)?\s*[·,|/-]\s*/i, '')
    .replace(/^founder(?:\s+of\s+sahar(?:\s+institute)?)?$/i, '')
    .trim();
  return cleaned || (member.experienceText || '').trim();
}

