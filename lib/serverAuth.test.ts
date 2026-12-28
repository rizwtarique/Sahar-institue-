import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_COOKIE_NAME,
  FACULTY_COOKIE_NAME,
  STUDENT_COOKIE_NAME,
  extractRoleAuthToken,
  revokeSession,
  signPortalToken,
  verifyAdminToken,
  verifyPortalToken,
} from './serverAuth';

test('verifyAdminToken strictly rejects faculty and student tokens', () => {
  const facultyTok = signPortalToken({
    sub: 'fac-1',
    role: 'faculty',
    email: 'fac@sahar.edu',
    provider: 'supabase',
  }).token;
  const studentTok = signPortalToken({
    sub: 'stu-1',
    role: 'student',
    email: 'stu@sahar.edu',
    provider: 'supabase',
  }).token;
  const adminTok = signPortalToken({
    sub: 'adm-1',
    role: 'admin',
    email: 'adm@sahar.edu',
    provider: 'supabase',
  }).token;

  assert.equal(verifyAdminToken(facultyTok), null);
  assert.equal(verifyAdminToken(studentTok), null);
  assert.ok(verifyAdminToken(adminTok));

  assert.equal(verifyPortalToken(studentTok, ['faculty']), null);
  assert.equal(verifyPortalToken(facultyTok, ['student']), null);
  assert.equal(verifyPortalToken(facultyTok, ['faculty'])?.role, 'faculty');
});

test('revokeSession invalidates active portal tokens immediately', () => {
  const signed = signPortalToken({
    sub: 'stu-2',
    role: 'student',
    email: 'stu2@sahar.edu',
    provider: 'supabase',
  });
  assert.ok(verifyPortalToken(signed.token, ['student']));
  revokeSession(signed.payload.jti, signed.payload.exp);
  assert.equal(verifyPortalToken(signed.token, ['student']), null);
});

test('extractRoleAuthToken reads role-specific cookies without cross-portal leakage', () => {
  const cookieHeader = `${ADMIN_COOKIE_NAME}=admVal; ${FACULTY_COOKIE_NAME}=facVal; ${STUDENT_COOKIE_NAME}=stuVal`;
  assert.deepEqual(extractRoleAuthToken({ cookie: cookieHeader }, 'admin'), {
    token: 'admVal',
    source: 'cookie',
  });
  assert.deepEqual(extractRoleAuthToken({ cookie: cookieHeader }, 'faculty'), {
    token: 'facVal',
    source: 'cookie',
  });
  assert.deepEqual(extractRoleAuthToken({ cookie: cookieHeader }, 'student'), {
    token: 'stuVal',
    source: 'cookie',
  });
});
