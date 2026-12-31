import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnquiryWhatsAppMessage,
  buildTelHref,
  buildWhatsAppUrl,
  computeAttendanceRate,
  computeEnquiryStats,
  computeMarqueeDurationSeconds,
  computeMarqueeRepeatCount,
  computeTestSummary,
  enquirySchema,
  externalImageUrlSchema,
  facultyCreateSchema,
  filterVerifiedAchievers,
  formatByteSize,
  getCleanFacultyDesignation,
  isHoneypotTriggered,
  isInstituteFounder,
  isSafeExternalImageUrlSyntax,
  isSafeHref,
  isUuid,
  isValidBlurDataUrl,
  isValidMediaUrl,
  normalizeIndianPhone,
  parseSelectedStudentId,
  resultCreateSchema,
  resultUpdateSchema,
  sanitizeCsvCell,
  sortFacultyList,
  sortResultsList,
} from './validation';
import { getRouteMeta, isKnownRoute, normalizePath } from './routes';
import {
  FAQ_CATEGORIES,
  INITIAL_COURSES,
  INITIAL_ENQUIRIES,
  INITIAL_FACULTY,
  INITIAL_RESULTS,
  INSTITUTE_FAQS,
  filterInstituteFaqs,
  getAdmissionsPreviewFaqs,
} from './seedData';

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

test('resultCreateSchema allows publishing directly without requiring permission verification', () => {
  const allowedPublished = resultCreateSchema.safeParse({
    studentDisplayName: 'Sample Student',
    program: 'NEET',
    examYear: 2026,
    achievement: 'Top Score',
    rankOrScore: '645 / 720',
    permissionConfirmed: false,
    isPublished: true,
  });
  assert.equal(allowedPublished.success, true);

  const allowedDraft = resultCreateSchema.safeParse({
    studentDisplayName: 'Sample Student',
    program: 'NEET',
    examYear: 2026,
    achievement: 'Top Score',
    rankOrScore: '645 / 720',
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
  assert.equal(buildTelHref('9811022334'), 'tel:+919811022334');
  assert.equal(buildTelHref('+91 98765-43210'), 'tel:+919876543210');
  assert.equal(buildTelHref(''), '');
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
  assert.equal(isKnownRoute('/privacy-policy'), true);
  assert.equal(isKnownRoute('/terms-and-conditions'), true);
  assert.equal(isKnownRoute('/this-page-does-not-exist'), false);

  const notFound = getRouteMeta('/this-page-does-not-exist');
  assert.match(notFound.title, /Not Found/i);
  assert.equal(notFound.noindex, true);

  const home = getRouteMeta('/');
  assert.equal(Boolean(home.noindex), false);

  for (const legalPath of ['/contact', '/privacy-policy', '/terms-and-conditions']) {
    const meta = getRouteMeta(legalPath);
    assert.equal(Boolean(meta.noindex), false);
    assert.equal(meta.title.includes('SAHAR INSTITUTE'), true);
  }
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

test('media URL, blur placeholder, and external URL syntax validators enforce HTTPS and safe formats', () => {
  assert.equal(isValidMediaUrl('/api/media/faculty/12345678-1234-1234-1234-1234567890ab/card.webp'), true);
  assert.equal(isValidMediaUrl('https://utbfokrqojltzrylefju.supabase.co/storage/v1/object/public/sahar-media/faculty/a/card.webp'), true);
  assert.equal(isValidMediaUrl('http://example.com/photo.jpg'), false);
  assert.equal(isValidMediaUrl('javascript:alert(1)'), false);
  assert.equal(isValidMediaUrl('/api/media/faculty/../../secret/card.webp'), false);

  assert.equal(isValidBlurDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
  assert.equal(isValidBlurDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);

  assert.equal(isSafeExternalImageUrlSyntax('https://i.ibb.co/sJXggJjC/photo.jpg'), true);
  assert.equal(isSafeExternalImageUrlSyntax('http://i.ibb.co/sJXggJjC/photo.jpg'), false);
  assert.equal(isSafeExternalImageUrlSyntax('https://localhost/a.png'), false);
  assert.equal(isSafeExternalImageUrlSyntax('https://127.0.0.1/a.png'), false);
  assert.equal(isSafeExternalImageUrlSyntax('https://192.168.1.5/a.png'), false);
  assert.equal(isSafeExternalImageUrlSyntax('https://169.254.169.254/a.png'), false);
  assert.equal(isSafeExternalImageUrlSyntax('https://user:pass@i.ibb.co/a.png'), false);
  assert.equal(isSafeExternalImageUrlSyntax('https://i.ibb.co:8443/a.png'), false);

  assert.equal(
    externalImageUrlSchema.safeParse({ url: 'https://i.ibb.co/sJXggJjC/photo.jpg', folder: 'faculty' }).success,
    true,
  );
  assert.equal(
    externalImageUrlSchema.safeParse({ url: 'http://127.0.0.1/photo.jpg', folder: 'faculty' }).success,
    false,
  );
});

test('faculty and result CMS schemas validate fields and reject invalid media URLs', () => {
  const validFaculty = facultyCreateSchema.safeParse({
    displayName: 'Dr. Test Mentor',
    subject: 'Physics',
    designation: 'Senior Faculty',
    qualification: 'M.Sc. Physics',
    experienceText: '10+ years',
    bio: 'Teaches conceptual mechanics and electromagnetism for JEE and NEET batches.',
    achievements: 'Guided top qualifiers',
    photoUrl: '/api/media/faculty/12345678-1234-1234-1234-1234567890ab/card.webp',
    displayOrder: 5,
    isPublished: true,
  });
  assert.equal(validFaculty.success, true);

  const badFaculty = facultyCreateSchema.safeParse({
    displayName: 'Dr. Test Mentor',
    subject: 'Physics',
    bio: 'Valid biography length here.',
    photoUrl: 'javascript:alert(1)',
    isPublished: true,
  });
  assert.equal(badFaculty.success, false);

  assert.equal(resultUpdateSchema.safeParse({ percentile: '99.4 %ile', photoUrl: null }).success, true);
});

test('formatByteSize, sortFacultyList, and sortResultsList behave deterministically', () => {
  assert.equal(formatByteSize(0), '0 B');
  assert.equal(formatByteSize(512), '512 B');
  assert.equal(formatByteSize(42 * 1024), '42 KB');
  assert.equal(formatByteSize(2 * 1024 * 1024), '2.00 MB');

  const sortedFaculty = sortFacultyList([
    { displayName: 'B', displayOrder: 2, createdAt: '2026-01-01' },
    { displayName: 'A', displayOrder: 1, createdAt: '2026-01-02' },
    { displayName: 'C', displayOrder: 2, createdAt: '2026-01-03' },
  ]);
  assert.deepEqual(sortedFaculty.map((f) => f.displayName), ['A', 'B', 'C']);

  const sortedResults = sortResultsList([
    { id: 'r1', examYear: 2025, displayOrder: 1, createdAt: '2025-07-01' },
    { id: 'r2', examYear: 2026, displayOrder: 2, createdAt: '2026-07-01' },
    { id: 'r3', examYear: 2026, displayOrder: 1, createdAt: '2026-07-02' },
  ]);
  assert.deepEqual(sortedResults.map((r) => r.id), ['r3', 'r2', 'r1']);
});

test('INSTITUTE_FAQS covers timings, fees, scholarship tests, and Batla House hostels with clean filtering', () => {
  assert.equal(FAQ_CATEGORIES.length, 5);
  assert.equal(INSTITUTE_FAQS.length, 12);

  const uniqueIds = new Set(INSTITUTE_FAQS.map((f) => f.id));
  assert.equal(uniqueIds.size, INSTITUTE_FAQS.length);

  for (const cat of ['timings', 'fees', 'scholarship', 'hostel'] as const) {
    const items = filterInstituteFaqs(INSTITUTE_FAQS, cat);
    assert.equal(items.length, 3);
    assert.equal(
      items.every((item) => item.question.length > 10 && item.answer.length > 40 && item.highlight.length > 10),
      true,
    );
  }

  assert.equal(filterInstituteFaqs(INSTITUTE_FAQS, 'all').length, INSTITUTE_FAQS.length);
  const hostelText = filterInstituteFaqs(INSTITUTE_FAQS, 'hostel')
    .map((i) => `${i.question} ${i.answer}`)
    .join(' ');
  assert.match(hostelText, /Batla House/i);

  const preview = getAdmissionsPreviewFaqs(INSTITUTE_FAQS);
  assert.deepEqual(
    preview.map((f) => f.category),
    ['timings', 'fees', 'scholarship', 'hostel'],
  );
});

test('Student Achievers showcase helpers filter verified records, calibrate marquee gaps/speed, and validate UUIDs', () => {
  assert.equal(isUuid('12345678-1234-1234-1234-1234567890ab'), true);
  assert.equal(isUuid('fac-1'), false);
  assert.equal(isUuid(''), false);

  const filtered = filterVerifiedAchievers([
    { id: '1', isPublished: true, permissionConfirmed: true, isArchived: false, isSample: false },
    { id: '2', isPublished: true, permissionConfirmed: false, isArchived: false, isSample: false },
    { id: '3', isPublished: false, permissionConfirmed: true, isArchived: false, isSample: false },
    { id: '4', isPublished: true, permissionConfirmed: true, isArchived: true, isSample: false },
    { id: '5', isPublished: true, permissionConfirmed: true, isArchived: false, isSample: true },
  ]);
  assert.deepEqual(filtered.map((r) => r.id), ['1', '2']);

  assert.equal(computeMarqueeRepeatCount(0), 0);
  assert.equal(computeMarqueeRepeatCount(1, 6), 6);
  assert.equal(computeMarqueeRepeatCount(3, 6), 2);
  assert.equal(computeMarqueeRepeatCount(8, 6), 1);

  for (const count of [1, 4, 6, 12, 20]) {
    const dur = computeMarqueeDurationSeconds(count);
    assert.equal(dur >= 35 && dur <= 45, true);
  }

  assert.equal(
    parseSelectedStudentId('?student=12345678-1234-1234-1234-1234567890ab'),
    '12345678-1234-1234-1234-1234567890ab',
  );
  assert.equal(parseSelectedStudentId(''), '');

  const richResult = resultCreateSchema.safeParse({
    studentDisplayName: 'Zaid Khan',
    program: 'NEET',
    examYear: 2026,
    rankOrScore: '665 / 720',
    percentile: '99.78 percentile',
    course: 'Target NEET Classroom',
    academicSession: '2025–2026',
    achievementBadge: 'NEET Topper',
    achievementTitle: 'Consistent NCERT mastery & test discipline',
    successStory: 'Consistent mentorship in Batla House helped stabilize Physics.',
    preparationJourney: 'Completed 45 full-syllabus mocks with error logs.',
    permissionConfirmed: true,
    isPublished: true,
  });
  assert.equal(richResult.success, true);

  assert.equal(
    resultUpdateSchema.safeParse({
      course: 'Arjuna JEE',
      academicSession: '2025–2026',
      achievementBadge: 'JEE Qualifier',
    }).success,
    true,
  );
});

test('faculty founder helper identifies Anees Ahmad and avoids duplicate Founder designation text', () => {
  assert.equal(
    isInstituteFounder({
      id: 'fac-anees-ahmad',
      displayName: 'Anees Ahmad',
      designation: 'Senior Physics Faculty',
    }),
    true,
  );
  assert.equal(
    isInstituteFounder({
      id: 'fac-sanjay-sir',
      displayName: 'Sanjay Sir',
      designation: 'Senior Chemistry Faculty',
    }),
    false,
  );
  assert.equal(
    getCleanFacultyDesignation({
      designation: 'Founder of Sahar · Senior Physics Faculty',
      experienceText: 'Magician of Physics',
    }),
    'Senior Physics Faculty',
  );
  assert.equal(
    getCleanFacultyDesignation({
      designation: 'Senior Physics Faculty',
      experienceText: 'Magician of Physics',
    }),
    'Senior Physics Faculty',
  );
});
