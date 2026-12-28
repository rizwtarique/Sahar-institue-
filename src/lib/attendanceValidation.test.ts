import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminCorrectAttendanceSchema,
  computeDetailedAttendanceStats,
  facultyMarkAttendanceSchema,
  formatMonthLabel,
  groupAttendanceByMonth,
  isValidIsoDateString,
} from './attendanceValidation';
import { isKnownRoute } from './routes';

const SESSION_UUID = '11111111-1111-4111-8111-111111111111';
const STUDENT_1_UUID = '22222222-2222-4222-8222-222222222222';
const STUDENT_2_UUID = '33333333-3333-4333-8333-333333333333';
const ATTENDANCE_UUID = '44444444-4444-4444-8444-444444444444';

test('ISO date validation rejects invalid calendar dates', () => {
  assert.equal(isValidIsoDateString('2026-04-15'), true);
  assert.equal(isValidIsoDateString('2026-02-29'), false);
  assert.equal(isValidIsoDateString('2024-02-29'), true);
  assert.equal(isValidIsoDateString('2026-13-01'), false);
  assert.equal(isValidIsoDateString('15-04-2026'), false);
});

test('facultyMarkAttendanceSchema enforces unique students per submission', () => {
  const valid = facultyMarkAttendanceSchema.safeParse({
    classSessionId: SESSION_UUID,
    classDate: '2026-04-15',
    entries: [
      { studentId: STUDENT_1_UUID, status: 'present', remarks: '' },
      { studentId: STUDENT_2_UUID, status: 'late', remarks: 'Arrived 10m late' },
    ],
  });
  assert.equal(valid.success, true);

  const duplicate = facultyMarkAttendanceSchema.safeParse({
    classSessionId: SESSION_UUID,
    classDate: '2026-04-15',
    entries: [
      { studentId: STUDENT_1_UUID, status: 'present', remarks: '' },
      { studentId: STUDENT_1_UUID, status: 'absent', remarks: '' },
    ],
  });
  assert.equal(duplicate.success, false);

  const empty = facultyMarkAttendanceSchema.safeParse({
    classSessionId: SESSION_UUID,
    classDate: '2026-04-15',
    entries: [],
  });
  assert.equal(empty.success, false);
});

test('adminCorrectAttendanceSchema requires valid status and audit reason', () => {
  const missingReason = adminCorrectAttendanceSchema.safeParse({
    attendanceId: ATTENDANCE_UUID,
    newStatus: 'excused',
    reason: 'ok',
  });
  assert.equal(missingReason.success, false);

  const valid = adminCorrectAttendanceSchema.safeParse({
    attendanceId: ATTENDANCE_UUID,
    newStatus: 'excused',
    reason: 'Medical certificate submitted at reception',
  });
  assert.equal(valid.success, true);
});

test('computeDetailedAttendanceStats calculates totals and percentage accurately', () => {
  const emptyStats = computeDetailedAttendanceStats([]);
  assert.equal(emptyStats.total, 0);
  assert.equal(emptyStats.percentage, null);

  // 2 present + 1 late = 3 attended out of 4 unexcused (1 absent), plus 1 excused excluded from denominator -> 75%
  const mixed = computeDetailedAttendanceStats([
    { status: 'present' },
    { status: 'present' },
    { status: 'late' },
    { status: 'absent' },
    { status: 'excused' },
  ]);
  assert.equal(mixed.total, 5);
  assert.equal(mixed.present, 2);
  assert.equal(mixed.late, 1);
  assert.equal(mixed.absent, 1);
  assert.equal(mixed.excused, 1);
  assert.equal(mixed.attended, 3);
  assert.equal(mixed.percentage, 75);

  const onlyExcused = computeDetailedAttendanceStats([{ status: 'excused' }]);
  assert.equal(onlyExcused.percentage, 100);
});

test('groupAttendanceByMonth groups records descending by YYYY-MM', () => {
  assert.equal(formatMonthLabel('2026-04'), 'Apr 2026');
  const grouped = groupAttendanceByMonth([
    { classDate: '2026-03-10', status: 'present' },
    { classDate: '2026-03-11', status: 'absent' },
    { classDate: '2026-04-02', status: 'present' },
    { classDate: '2026-04-03', status: 'excused' },
  ]);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].month, '2026-04');
  assert.equal(grouped[0].percentage, 100);
  assert.equal(grouped[1].month, '2026-03');
  assert.equal(grouped[1].percentage, 50);
});

test('Phase 4 portal attendance routes are registered', () => {
  assert.equal(isKnownRoute('/faculty/attendance'), true);
  assert.equal(isKnownRoute('/student/attendance'), true);
});
