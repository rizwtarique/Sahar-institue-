import test from 'node:test';
import assert from 'node:assert/strict';
import {
  academicSessionSchema,
  batchEnrollmentSchema,
  batchSchema,
  classSessionSchema,
  detectTimetableConflict,
  facultyAssignmentSchema,
  formatTimeDisplay,
  parseTimeMinutes,
  portalNoticeSchema,
  sortClassSessions,
  subjectSchema,
} from './academicValidation';
import type { ClassSessionRecord } from './portalTypes';
import { getRouteMeta, isKnownRoute } from './routes';

const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';
const UUID_C = '33333333-3333-4333-8333-333333333333';
const UUID_D = '44444444-4444-4444-8444-444444444444';

test('academicSessionSchema enforces endDate >= startDate', () => {
  const ok = academicSessionSchema.safeParse({
    name: '2026-27',
    startDate: '2026-04-01',
    endDate: '2027-03-31',
    status: 'active',
    isCurrent: true,
  });
  assert.equal(ok.success, true);

  const bad = academicSessionSchema.safeParse({
    name: 'Invalid',
    startDate: '2026-06-01',
    endDate: '2026-05-01',
  });
  assert.equal(bad.success, false);
});

test('subjectSchema, batchSchema, enrollmentSchema, and facultyAssignmentSchema validate UUID links', () => {
  assert.equal(
    subjectSchema.safeParse({ courseId: UUID_A, name: 'Physics', code: 'PHY-11' }).success,
    true,
  );
  assert.equal(
    batchSchema.safeParse({
      courseId: UUID_A,
      sessionId: UUID_B,
      name: 'JEE 2027 Morning Batch',
      batchCode: 'JEE-27-A',
      capacity: 50,
    }).success,
    true,
  );
  assert.equal(
    batchEnrollmentSchema.safeParse({ studentId: UUID_C, batchId: UUID_B, status: 'active' }).success,
    true,
  );
  assert.equal(
    facultyAssignmentSchema.safeParse({ facultyId: UUID_D, batchId: UUID_B, subjectId: UUID_A }).success,
    true,
  );
  assert.equal(
    portalNoticeSchema.safeParse({
      title: 'Extra Doubt Class',
      body: 'Physics numerical workshop this Friday.',
      audience: 'students',
      batchId: UUID_B,
      priority: 'important',
    }).success,
    true,
  );
});

test('classSessionSchema validates weekday bounds and strictly positive time duration', () => {
  assert.equal(
    classSessionSchema.safeParse({
      batchId: UUID_A,
      subjectId: UUID_B,
      facultyId: UUID_C,
      classroomId: UUID_D,
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '10:30',
    }).success,
    true,
  );
  assert.equal(
    classSessionSchema.safeParse({
      batchId: UUID_A,
      subjectId: UUID_B,
      facultyId: UUID_C,
      dayOfWeek: 1,
      startTime: '11:00',
      endTime: '10:30',
    }).success,
    false,
  );
  assert.equal(
    classSessionSchema.safeParse({
      batchId: UUID_A,
      subjectId: UUID_B,
      facultyId: UUID_C,
      dayOfWeek: 8,
      startTime: '09:00',
      endTime: '10:00',
    }).success,
    false,
  );
});

test('detectTimetableConflict flags batch, faculty, and classroom overlaps while allowing adjacent slots', () => {
  const existing: ClassSessionRecord[] = [
    {
      id: 'sess-1',
      batchId: UUID_A,
      batchName: 'JEE Alpha',
      subjectId: UUID_B,
      subjectName: 'Physics',
      facultyId: UUID_C,
      facultyName: 'Anees Ahmad',
      classroomId: UUID_D,
      roomName: 'Room 101',
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '10:30',
      topicNote: '',
      isActive: true,
    },
  ];

  // Adjacent end == start is non-overlapping
  assert.deepEqual(
    detectTimetableConflict(
      {
        batchId: UUID_A,
        facultyId: UUID_C,
        classroomId: UUID_D,
        dayOfWeek: 1,
        startTime: '10:30',
        endTime: '12:00',
      },
      existing,
    ),
    { conflict: false },
  );

  // Batch overlap
  const batchOverlap = detectTimetableConflict(
    {
      batchId: UUID_A,
      facultyId: '55555555-5555-4555-8555-555555555555',
      classroomId: null,
      dayOfWeek: 1,
      startTime: '09:30',
      endTime: '11:00',
    },
    existing,
  );
  assert.equal(batchOverlap.conflict, true);

  // Faculty double booking across batches
  const facultyOverlap = detectTimetableConflict(
    {
      batchId: '66666666-6666-4666-8666-666666666666',
      facultyId: UUID_C,
      classroomId: null,
      dayOfWeek: 1,
      startTime: '08:30',
      endTime: '09:30',
    },
    existing,
  );
  assert.equal(facultyOverlap.conflict, true);

  // Classroom double booking
  const roomOverlap = detectTimetableConflict(
    {
      batchId: '66666666-6666-4666-8666-666666666666',
      facultyId: '55555555-5555-4555-8555-555555555555',
      classroomId: UUID_D,
      dayOfWeek: 1,
      startTime: '10:00',
      endTime: '11:00',
    },
    existing,
  );
  assert.equal(roomOverlap.conflict, true);

  // Editing self does not conflict with itself
  assert.deepEqual(
    detectTimetableConflict(
      {
        id: 'sess-1',
        batchId: UUID_A,
        facultyId: UUID_C,
        classroomId: UUID_D,
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '10:30',
      },
      existing,
    ),
    { conflict: false },
  );
});

test('sortClassSessions and formatTimeDisplay format and order deterministically', () => {
  assert.equal(parseTimeMinutes('14:30:00'), 870);
  assert.equal(formatTimeDisplay('09:00'), '9:00 AM');
  assert.equal(formatTimeDisplay('14:30'), '2:30 PM');

  const sorted = sortClassSessions([
    { dayOfWeek: 3, startTime: '09:00' },
    { dayOfWeek: 1, startTime: '14:00' },
    { dayOfWeek: 1, startTime: '08:30' },
  ]);
  assert.deepEqual(sorted, [
    { dayOfWeek: 1, startTime: '08:30' },
    { dayOfWeek: 1, startTime: '14:00' },
    { dayOfWeek: 3, startTime: '09:00' },
  ]);
});

test('Phase 3 portal sub-routes are registered with noindex while /faculty stays public', () => {
  assert.equal(isKnownRoute('/faculty'), true);
  assert.equal(Boolean(getRouteMeta('/faculty').noindex), false);

  const portalRoutes = [
    '/faculty/login',
    '/faculty/dashboard',
    '/faculty/profile',
    '/faculty/batches',
    '/faculty/students',
    '/faculty/timetable',
    '/faculty/notices',
    '/student/login',
    '/student/dashboard',
    '/student/profile',
    '/student/classes',
    '/student/notices',
  ];

  for (const r of portalRoutes) {
    assert.equal(isKnownRoute(r), true, `Missing route metadata for ${r}`);
    assert.equal(getRouteMeta(r).noindex, true, `Portal route ${r} must be noindex`);
  }
});
