import test from 'node:test';
import assert from 'node:assert/strict';
import {
  changePasswordSchema,
  checkPortalRoleMatch,
  generateFacultyCode,
  generateStudentRegistrationCode,
  normalizeCodeIdentifier,
  provisionUserSchema,
} from './portalValidation';

test('provisionUserSchema validates student and faculty provisioning payloads', () => {
  const studentOk = provisionUserSchema.safeParse({
    fullName: 'Aarav Sharma',
    email: 'aarav.student@example.com',
    phone: '9876543210',
    role: 'student',
    temporaryPassword: 'TempPass123!',
    program: 'JEE',
    currentClass: 'Class 12',
    guardianName: 'Rajesh Sharma',
  });
  assert.equal(studentOk.success, true);

  const facultyMissingSubject = provisionUserSchema.safeParse({
    fullName: 'Prof. Tariq',
    email: 'tariq.faculty@example.com',
    role: 'faculty',
    temporaryPassword: 'TempPass123!',
  });
  assert.equal(facultyMissingSubject.success, false);

  const facultyWithExistingProfile = provisionUserSchema.safeParse({
    fullName: 'Prof. Tariq',
    email: 'tariq.faculty@example.com',
    role: 'faculty',
    temporaryPassword: 'TempPass123!',
    existingFacultyId: '11111111-1111-4111-8111-111111111111',
  });
  assert.equal(facultyWithExistingProfile.success, true);
});

test('changePasswordSchema enforces mismatch, length, and reuse rules', () => {
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'TempPass123!',
      newPassword: 'TempPass123!',
      confirmPassword: 'TempPass123!',
    }).success,
    false,
  );

  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'TempPass123!',
      newPassword: 'NewStrongPassword99',
      confirmPassword: 'DifferentPassword99',
    }).success,
    false,
  );

  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'TempPass123!',
      newPassword: 'NewStrongPassword99',
      confirmPassword: 'NewStrongPassword99',
    }).success,
    true,
  );
});

test('checkPortalRoleMatch strictly isolates roles and deactivated accounts', () => {
  assert.deepEqual(checkPortalRoleMatch('faculty', 'faculty', true), { allowed: true });

  const facTryingAdmin = checkPortalRoleMatch('faculty', 'admin', true);
  assert.equal(facTryingAdmin.allowed, false);
  if (!facTryingAdmin.allowed) {
    assert.equal(facTryingAdmin.status, 403);
    assert.match(facTryingAdmin.error, /Faculty option/i);
  }

  const studentTryingFaculty = checkPortalRoleMatch('student', 'faculty', true);
  assert.equal(studentTryingFaculty.allowed, false);

  const deactivated = checkPortalRoleMatch('student', 'student', false);
  assert.equal(deactivated.allowed, false);
  if (!deactivated.allowed) {
    assert.match(deactivated.error, /deactivated/i);
  }
});

test('code formatters produce clean registration and faculty codes', () => {
  assert.equal(normalizeCodeIdentifier(' sahar-2026_01! '), 'SAHAR-2026_01');
  assert.equal(generateStudentRegistrationCode('a1b2c3d4e5', 2026), 'SAHAR-2026-A1B2C');
  assert.equal(generateFacultyCode('f9e8d7'), 'FAC-F9E8');
});
