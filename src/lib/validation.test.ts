import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnquiryWhatsAppMessage,
  buildWhatsAppUrl,
  computeAttendanceRate,
  computeEnquiryStats,
  computeTestSummary,
  enquirySchema,
  isHoneypotTriggered,
  isSafeHref,
  normalizeIndianPhone,
  resultCreateSchema,
  sanitizeCsvCell,
} from './validation';
import { getRouteMeta, isKnownRoute, normalizePath } from './routes';
import { INITIAL_COURSES, INITIAL_ENQUIRIES, INITIAL_FACULTY, INITIAL_RESULTS } from './seedData';

test('enquirySchema accepts valid JEE admission enquiry', () => {
  const parsed = enquirySchema.safeParse({
    studentName: 'Ayaan Siddiqui',
    parentName: 'Rashid Siddiqui',
    phone: '+91 98110 22334',
    program: 'JEE',
    currentClass: 'Class 11',
    preferredCallbackTime: 'Evening (4 PM – 7 PM)',
    consentToContact: true,
    sourcePage: '/courses/jee',
    website: '',
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.phone, '+919811022334');
    assert.equal(normalizeIndianPhone(parsed.data.phone), '9811022334');
  }
});

test('enquirySchema rejects missing consent and invalid phone numbers', () => {
  const noConsent = enquirySchema.safeParse({
    studentName: 'Sana Khan',
    phone: '9876543210',
    program: 'NEET',
    currentClass: 'Class 12',
    consentToContact: false,
  });
  assert.equal(noConsent.success, false);

  const badPhone = enquirySchema.safeParse({
    studentName: 'Sana Khan',
    phone: '12345',
    program: 'NEET',
    currentClass: 'Class 12',
    consentToContact: true,
  });
  assert.equal(badPhone.success, false);
});

test('isHoneypotTriggered catches filled spam trap', () => {
  assert.equal(isHoneypotTriggered(''), false);
  assert.equal(isHoneypotTriggered('   '), false);
  assert.equal(isHoneypotTriggered('https://spam.example'), true);
});

test('resultCreateSchema enforces student permission before publishing', () => {
  const blocked = resultCreateSchema.safeParse({
    studentDisplayName: 'Sample Student',
    program: 'NEET',
    examYear: 2026,
    achievement: 'Top Score',
    rankOrScore: '645 / 720',
    permissionConfirmed: false,
    isPublished: true,
  });
  assert.equal(blocked.success, false);

  const allowedDraft = resultCreateSchema.safeParse({
    studentDisplayName: 'Sample Student',
    program: 'NEET',
    examYear: 2026,
    achievement: 'Top Score',
    rankOrScore: '645 / 720',
    permissionConfirmed: false,
    isPublished: false,
  });
  assert.equal(allowedDraft.success, true);
});

test('computeEnquiryStats calculates totals, breakdown, and conversion rate', () => {
  const stats = computeEnquiryStats([
    { status: 'new', program: 'JEE' },
    { status: 'contacted', program: 'NEET' },
    { status: 'admitted', program: 'JEE' },
    { status: 'counselling', program: 'NEET' },
  ]);
  assert.equal(stats.total, 4);
  assert.equal(stats.byStatus.new, 1);
  assert.equal(stats.byStatus.admitted, 1);
  assert.equal(stats.byProgram.JEE, 2);
  assert.equal(stats.byProgram.NEET, 2);
  assert.equal(stats.conversionRate, 25);
});

test('computeAttendanceRate handles present, late, absent, and empty states', () => {
  assert.equal(computeAttendanceRate([]).rate, 0);
  const res = computeAttendanceRate([
    { status: 'present' },
    { status: 'present' },
    { status: 'late' },
    { status: 'absent' },
  ]);
  assert.equal(res.total, 4);
  assert.equal(res.presentCount, 2);
  assert.equal(res.lateCount, 1);
  assert.equal(res.absentCount, 1);
  assert.equal(res.rate, 75);
});

test('computeTestSummary computes average, best, and latest percentage', () => {
  const summary = computeTestSummary([
    { marksObtained: 240, maximumMarks: 300 },
    { marksObtained: 270, maximumMarks: 300 },
    { marksObtained: 180, maximumMarks: 300 },
  ]);
  assert.equal(summary.count, 3);
  assert.equal(summary.latestPercent, 80);
  assert.equal(summary.bestPercent, 90);
  assert.equal(summary.averagePercent, 77);
});

test('sanitizeCsvCell neutralizes formula injection and escapes quotes', () => {
  assert.equal(sanitizeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(sanitizeCsvCell('Regular Note'), '"Regular Note"');
});

test('isSafeHref and buildWhatsAppUrl block unsafe URL schemes', () => {
  assert.equal(isSafeHref('/admissions'), true);
  assert.equal(isSafeHref('https://saharinstitute.in'), true);
  assert.equal(isSafeHref('javascript:alert(1)'), false);
  assert.equal(isSafeHref('data:text/html,hi'), false);
  assert.equal(
    buildWhatsAppUrl('+91 98765-43210', 'Hello Sahar'),
    'https://wa.me/919876543210?text=Hello%20Sahar',
  );
  assert.equal(
    buildWhatsAppUrl('9876543210', 'Hi'),
    'https://wa.me/919876543210?text=Hi',
  );
  assert.equal(buildWhatsAppUrl('', 'Hello'), '');
});

test('buildEnquiryWhatsAppMessage formats complete counselling enquiry cleanly', () => {
  const msg = buildEnquiryWhatsAppMessage({
    studentName: 'Ayaan Siddiqui',
    parentName: 'Rashid Siddiqui',
    phone: '9811022334',
    program: 'JEE',
    currentClass: 'Class 11',
    preferredCallbackTime: 'Evening (4 PM – 7 PM)',
    sourcePage: '/contact',
  });
  assert.match(msg, /SAHAR INSTITUTE/);
  assert.match(msg, /Student Name: Ayaan Siddiqui/);
  assert.match(msg, /Parent \/ Guardian: Rashid Siddiqui/);
  assert.match(msg, /Mobile Number: 9811022334/);
  assert.match(msg, /Program: IIT-JEE \(Main & Advanced\)/);
  assert.match(msg, /Current Class: Class 11/);
  assert.match(msg, /Preferred Callback: Evening \(4 PM – 7 PM\)/);
  assert.match(msg, /Enquiry Page: \/contact/);

  const url = buildWhatsAppUrl('917990097502', msg);
  assert.equal(url.startsWith('https://wa.me/917990097502?text='), true);
});

test('route table identifies valid routes and flags unknown or removed paths for 404', () => {
  assert.equal(normalizePath('/courses/jee/'), '/courses/jee');
  assert.equal(normalizePath('/about?ref=home#top'), '/about');
  assert.equal(isKnownRoute('/'), true);
  assert.equal(isKnownRoute('/courses/neet'), true);
  assert.equal(isKnownRoute('/courses/foundation'), false);
  assert.equal(isKnownRoute('/contact'), true);
  assert.equal(isKnownRoute('/this-page-does-not-exist'), false);

  const notFound = getRouteMeta('/this-page-does-not-exist');
  assert.match(notFound.title, /Not Found/i);
  assert.equal(notFound.noindex, true);

  const home = getRouteMeta('/');
  assert.equal(Boolean(home.noindex), false);
});

test('default seed data has official faculty, JEE/NEET only courses, and no sample results or enquiries', () => {
  assert.deepEqual(
    INITIAL_FACULTY.map((f) => f.displayName),
    ['Anees Ahmad', 'Sanjay Sir', 'Ayubi Sir', 'Asim Sir'],
  );
  assert.equal(INITIAL_FACULTY.every((f) => f.isPublished && !f.isSample), true);
  assert.equal(INITIAL_RESULTS.length, 0);
  assert.equal(INITIAL_ENQUIRIES.length, 0);
  assert.equal(
    INITIAL_COURSES.every((c) => c.isSample !== true && (c.program === 'JEE' || c.program === 'NEET')),
    true,
  );
});

