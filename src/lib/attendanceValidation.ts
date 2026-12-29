import { z } from 'zod';
import type {
  AttendanceStatsSummary,
  AttendanceStatus,
  MonthlyAttendanceSummary,
} from './portalTypes';

export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = [
  'present',
  'absent',
  'late',
  'excused',
] as const;

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  excused: 'Excused',
};

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDateString(value: string): boolean {
  if (!isoDateRegex.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export const attendanceEntrySchema = z.object({
  studentId: z.string().uuid('Valid student ID is required.'),
  status: z.enum(['present', 'absent', 'late', 'excused']),
  remarks: z.string().trim().max(240, 'Remarks must be under 240 characters.').optional().default(''),
});

export const facultyMarkAttendanceSchema = z
  .object({
    classSessionId: z.string().uuid('Select a scheduled class session.'),
    classDate: z
      .string()
      .trim()
      .refine(isValidIsoDateString, 'Enter a valid class date (YYYY-MM-DD).'),
    entries: z
      .array(attendanceEntrySchema)
      .min(1, 'Mark attendance for at least one enrolled student.')
      .max(500),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.entries.length; i += 1) {
      const sid = data.entries[i].studentId;
      if (seen.has(sid)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Duplicate student attendance entry in submission.',
          path: ['entries', i, 'studentId'],
        });
        break;
      }
      seen.add(sid);
    }
  });

export const adminCorrectAttendanceSchema = z.object({
  attendanceId: z.string().uuid('Select a valid attendance record.'),
  newStatus: z.enum(['present', 'absent', 'late', 'excused']),
  reason: z
    .string()
    .trim()
    .min(3, 'Provide a brief audit reason (at least 3 characters).')
    .max(300, 'Audit reason must be under 300 characters.'),
});

/**
 * Computes detailed attendance counts and overall attendance percentage.
 * Present and Late count as attended classes; Excused classes are excluded
 * from the denominator when unexcused sessions exist (100% if only excused).
 */
export function computeDetailedAttendanceStats(
  records: ReadonlyArray<{ status: AttendanceStatus | string }>,
): AttendanceStatsSummary {
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;

  for (const r of records) {
    if (r.status === 'present') present += 1;
    else if (r.status === 'late') late += 1;
    else if (r.status === 'excused') excused += 1;
    else if (r.status === 'absent') absent += 1;
  }

  const total = present + absent + late + excused;
  const attended = present + late;

  if (total === 0) {
    return {
      total: 0,
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
      attended: 0,
      percentage: null,
    };
  }

  const effectiveTotal = total - excused;
  const percentage =
    effectiveTotal <= 0 ? 100 : Math.round((attended / effectiveTotal) * 100);

  return {
    total,
    present,
    absent,
    late,
    excused,
    attended,
    percentage,
  };
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const name = MONTH_NAMES[monthIdx] || match[2];
  return `${name} ${year}`;
}

export function groupAttendanceByMonth<
  T extends { classDate: string; status: AttendanceStatus | string },
>(records: ReadonlyArray<T>): MonthlyAttendanceSummary[] {
  const buckets = new Map<string, T[]>();
  for (const r of records) {
    const month = typeof r.classDate === 'string' && r.classDate.length >= 7
      ? r.classDate.slice(0, 7)
      : '';
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    const list = buckets.get(month) || [];
    list.push(r);
    buckets.set(month, list);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, items]) => ({
      month,
      monthLabel: formatMonthLabel(month),
      ...computeDetailedAttendanceStats(items),
    }));
}

export function getAttendanceStatusTextClass(status: AttendanceStatus): string {
  if (status === 'present') return 'text-[var(--success)] font-semibold';
  if (status === 'late') return 'text-[var(--warning)] font-semibold';
  if (status === 'excused') return 'text-[var(--accent-text)] font-semibold';
  return 'text-[var(--danger)] font-semibold';
}
