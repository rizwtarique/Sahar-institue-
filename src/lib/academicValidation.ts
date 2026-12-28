import { z } from 'zod';
import type { ClassSessionRecord } from './portalTypes';

export const DAY_NAMES: Record<number, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
  7: 'Sunday',
};

export const DAY_SHORT_NAMES: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

export function getDayLabel(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek] || 'Day';
}

export function getDayShortLabel(dayOfWeek: number): string {
  return DAY_SHORT_NAMES[dayOfWeek] || 'Day';
}

/**
 * Returns ISO weekday 1 (Monday) .. 7 (Sunday) for a given Date.
 */
export function getIsoWeekday(date: Date = new Date()): number {
  const jsDay = date.getDay(); // 0 = Sunday .. 6 = Saturday
  return jsDay === 0 ? 7 : jsDay;
}

export function parseTimeMinutes(timeStr: string): number {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec((timeStr || '').trim());
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function normalizeTimeHHMM(timeStr: string): string {
  const mins = parseTimeMinutes(timeStr);
  if (mins < 0) return '09:00';
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export const academicSessionSchema = z
  .object({
    name: z.string().trim().min(3, 'Session name is required (e.g. 2026-27).').max(60),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD start date.'),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD end date.'),
    status: z.enum(['planned', 'active', 'completed']).default('active'),
    isCurrent: z.boolean().default(false),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: 'End date must be on or after start date.',
    path: ['endDate'],
  });

export const subjectSchema = z.object({
  courseId: z.string().uuid('Select a valid course.'),
  name: z.string().trim().min(2, 'Subject name is required.').max(80),
  code: z.string().trim().max(24).optional().or(z.literal('')),
  description: z.string().trim().max(300).optional().or(z.literal('')),
  isActive: z.boolean().default(true),
});

export const classroomSchema = z.object({
  roomName: z.string().trim().min(2, 'Room name is required (e.g. Room 101).').max(60),
  building: z.string().trim().min(2, 'Building / campus name is required.').max(80).default('Batla House Campus'),
  capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1.').max(500, 'Capacity max 500.'),
  isActive: z.boolean().default(true),
});

export const batchSchema = z.object({
  courseId: z.string().uuid('Select a valid course.'),
  sessionId: z.string().uuid('Select a valid academic session.').optional().nullable().or(z.literal('')),
  name: z.string().trim().min(2, 'Batch name is required.').max(100),
  batchCode: z.string().trim().max(32).optional().or(z.literal('')),
  schedule: z.string().trim().max(120).optional().or(z.literal('')),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD start date.')
    .optional()
    .or(z.literal('')),
  status: z.enum(['planned', 'active', 'completed', 'archived']).default('active'),
  capacity: z.coerce.number().int().min(1).max(500).default(60),
  roomDefault: z.string().trim().max(60).optional().or(z.literal('')),
  isActive: z.boolean().default(true),
});

export const batchEnrollmentSchema = z.object({
  studentId: z.string().uuid('Select a valid student.'),
  batchId: z.string().uuid('Select a valid batch.'),
  joinedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal('')),
  status: z.enum(['active', 'transferred', 'completed', 'dropped']).default('active'),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
});

export const facultyAssignmentSchema = z.object({
  facultyId: z.string().uuid('Select a valid faculty member.'),
  batchId: z.string().uuid('Select a valid batch.'),
  subjectId: z.string().uuid('Select a valid subject.'),
  isPrimary: z.boolean().default(true),
});

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export const classSessionSchema = z
  .object({
    batchId: z.string().uuid('Select a batch.'),
    subjectId: z.string().uuid('Select a subject.'),
    facultyId: z.string().uuid('Select a faculty mentor.'),
    classroomId: z.string().uuid('Select a valid classroom.').optional().nullable().or(z.literal('')),
    dayOfWeek: z.coerce.number().int().min(1, 'Day must be 1–7').max(7, 'Day must be 1–7'),
    startTime: z.string().regex(TIME_RE, 'Use 24-hour HH:MM start time.'),
    endTime: z.string().regex(TIME_RE, 'Use 24-hour HH:MM end time.'),
    topicNote: z.string().trim().max(180).optional().or(z.literal('')),
    isActive: z.boolean().default(true),
  })
  .refine((d) => parseTimeMinutes(d.endTime) > parseTimeMinutes(d.startTime), {
    message: 'End time must be strictly after start time.',
    path: ['endTime'],
  });

export const portalNoticeSchema = z.object({
  title: z.string().trim().min(3, 'Notice title must be at least 3 characters.').max(140),
  body: z.string().trim().min(5, 'Notice details are required.').max(2000),
  audience: z.enum(['all', 'students', 'faculty']).default('students'),
  batchId: z.string().uuid().optional().nullable().or(z.literal('')),
  priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
  isPublished: z.boolean().default(true),
});

export interface ConflictCandidate {
  id?: string;
  batchId: string;
  facultyId: string;
  classroomId?: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive?: boolean;
}

export function detectTimetableConflict(
  candidate: ConflictCandidate,
  existingSessions: ClassSessionRecord[],
): { conflict: false } | { conflict: true; reason: string } {
  if (candidate.isActive === false) return { conflict: false };
  const candStart = parseTimeMinutes(candidate.startTime);
  const candEnd = parseTimeMinutes(candidate.endTime);
  if (candStart < 0 || candEnd <= candStart) {
    return { conflict: true, reason: 'Invalid session time range.' };
  }

  for (const row of existingSessions) {
    if (!row.isActive) continue;
    if (candidate.id && row.id === candidate.id) continue;
    if (row.dayOfWeek !== candidate.dayOfWeek) continue;

    const rowStart = parseTimeMinutes(row.startTime);
    const rowEnd = parseTimeMinutes(row.endTime);
    const overlaps = candStart < rowEnd && candEnd > rowStart;
    if (!overlaps) continue;

    const timeRange = `${normalizeTimeHHMM(row.startTime)}–${normalizeTimeHHMM(row.endTime)}`;
    if (row.batchId === candidate.batchId) {
      return {
        conflict: true,
        reason: `Batch "${row.batchName}" already has ${row.subjectName} scheduled on ${getDayShortLabel(row.dayOfWeek)} (${timeRange}).`,
      };
    }
    if (row.facultyId === candidate.facultyId) {
      return {
        conflict: true,
        reason: `${row.facultyName} is already teaching ${row.batchName} on ${getDayShortLabel(row.dayOfWeek)} (${timeRange}).`,
      };
    }
    if (candidate.classroomId && row.classroomId && row.classroomId === candidate.classroomId) {
      return {
        conflict: true,
        reason: `Classroom "${row.roomName}" is already occupied by ${row.batchName} on ${getDayShortLabel(row.dayOfWeek)} (${timeRange}).`,
      };
    }
  }

  return { conflict: false };
}

export function sortClassSessions<T extends { dayOfWeek: number; startTime: string }>(sessions: T[]): T[] {
  return [...sessions].sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    return parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime);
  });
}

export function formatTimeDisplay(timeStr: string): string {
  const mins = parseTimeMinutes(timeStr);
  if (mins < 0) return timeStr;
  const h24 = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, '0');
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m} ${period}`;
}
