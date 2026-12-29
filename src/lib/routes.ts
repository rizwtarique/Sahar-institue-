export interface RouteMeta {
  title: string;
  description: string;
  noindex?: boolean;
}

const SITE_SUFFIX = 'SAHAR INSTITUTE';

export const ROUTE_META: Record<string, RouteMeta> = {
  '/': {
    title: 'SAHAR INSTITUTE — JEE & NEET Coaching in Batla House, Okhla',
    description:
      'SAHAR INSTITUTE offers offline classroom coaching for IIT-JEE and NEET-UG students (Classes 11, 12 & Droppers) in Batla House, Okhla, Delhi. Explore programs and book counselling.',
  },
  '/about': {
    title: `About Us — ${SITE_SUFFIX}`,
    description:
      'Learn about SAHAR INSTITUTE’s disciplined offline classroom teaching approach for JEE and NEET aspirants in Batla House, Okhla, Delhi.',
  },
  '/courses': {
    title: `JEE & NEET Courses — ${SITE_SUFFIX}`,
    description:
      'Compare offline IIT-JEE, NEET-UG, and Dropper classroom programs for Classes 11 & 12 at SAHAR INSTITUTE in Okhla, Delhi.',
  },
  '/courses/jee': {
    title: `IIT-JEE Coaching in Okhla, Delhi — ${SITE_SUFFIX}`,
    description:
      'Two-year and one-year offline IIT-JEE (Main & Advanced) classroom coaching for Classes 11, 12 & Droppers with daily practice sheets and periodic mock tests in Batla House, Okhla.',
  },
  '/courses/neet': {
    title: `NEET-UG Coaching in Batla House, Delhi — ${SITE_SUFFIX}`,
    description:
      'NCERT-first offline NEET-UG medical entrance preparation for Classes 11, 12 & Droppers with Botany, Zoology, Chemistry, Physics, and OMR mock tests in Batla House, Okhla.',
  },
  '/faculty': {
    title: `Faculty & Departments — ${SITE_SUFFIX}`,
    description:
      'Explore Physics, Chemistry, Mathematics, and Biology academic departments supporting offline JEE and NEET classrooms at SAHAR INSTITUTE.',
  },
  '/results': {
    title: `Verified Results & Policy — ${SITE_SUFFIX}`,
    description:
      'Review SAHAR INSTITUTE’s evidence-and-consent result publishing policy and verified student achievements for JEE and NEET.',
  },
  '/success-stories': {
    title: `Student Success Stories — ${SITE_SUFFIX}`,
    description:
      'Explore verified JEE and NEET student success stories, achievements, and consented video testimonials from SAHAR INSTITUTE, Batla House.',
  },
  '/admissions': {
    title: `Admissions & Counselling — ${SITE_SUFFIX}`,
    description:
      'Book free admission counselling for JEE and NEET offline batches (Classes 11, 12 & Droppers) at SAHAR INSTITUTE, Batla House, Okhla, Delhi.',
  },
  '/gallery': {
    title: `Campus Gallery — ${SITE_SUFFIX}`,
    description:
      'View the offline learning environment at SAHAR INSTITUTE in Batla House, Okhla, Delhi.',
  },
  '/contact': {
    title: `Contact Batla House Campus — ${SITE_SUFFIX}`,
    description:
      'Call, email, or WhatsApp SAHAR INSTITUTE in Batla House, Okhla, Delhi for batch details and campus visit scheduling.',
  },
  '/privacy-policy': {
    title: `Privacy Policy — ${SITE_SUFFIX}`,
    description:
      'Read how SAHAR INSTITUTE handles enquiry form submissions, portal records, Supabase/Vercel/WhatsApp processing, parental consent, and deletion requests.',
  },
  '/terms-and-conditions': {
    title: `Terms & Conditions — ${SITE_SUFFIX}`,
    description:
      'Review admission rules, fee and refund disclosures, attendance expectations, student conduct, study material usage, and no rank-guarantee terms at SAHAR INSTITUTE.',
  },
  '/admin': {
    title: `Admin Console — ${SITE_SUFFIX}`,
    description: 'Internal institute administration dashboard.',
    noindex: true,
  },
  '/admin/login': {
    title: `Admin Sign In — ${SITE_SUFFIX}`,
    description: 'Internal institute administration sign in.',
    noindex: true,
  },
  '/admin/dashboard': {
    title: `Admin Dashboard — ${SITE_SUFFIX}`,
    description: 'Internal institute administration dashboard.',
    noindex: true,
  },
  '/faculty/login': {
    title: `Faculty Portal Sign In — ${SITE_SUFFIX}`,
    description: 'Authorized faculty sign in for SAHAR INSTITUTE classroom portal.',
    noindex: true,
  },
  '/faculty/dashboard': {
    title: `Faculty Dashboard — ${SITE_SUFFIX}`,
    description: 'SAHAR INSTITUTE Faculty Portal workspace.',
    noindex: true,
  },
  '/faculty/profile': {
    title: `Faculty Profile — ${SITE_SUFFIX}`,
    description: 'SAHAR INSTITUTE Faculty account and security profile.',
    noindex: true,
  },
  '/faculty/batches': {
    title: `Assigned Batches — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'View assigned classroom batches and subjects in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/faculty/students': {
    title: `Student Roster — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'View assigned batch student rosters in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/faculty/timetable': {
    title: `Teaching Timetable — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'Weekly classroom teaching timetable in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/faculty/attendance': {
    title: `Mark Attendance — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'Mark classroom session attendance for assigned batches in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/faculty/materials': {
    title: `Study Materials — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'Publish Google Drive notes and study resources to assigned batches in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/faculty/assignments': {
    title: `Assignments — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'Create and manage batch homework assignments in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/faculty/evaluation': {
    title: `Evaluate Submissions — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'Review student homework submissions, assign marks, and provide feedback in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/faculty/tests': {
    title: `Online CBT & Examinations — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'Manage batch exam templates, author custom CBT tests and questions, and schedule offline examinations in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/faculty/results': {
    title: `Examination Marks Entry — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'Review CBT scores and enter offline examination marks for administrative approval in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/faculty/notices': {
    title: `Announcements — Faculty Portal — ${SITE_SUFFIX}`,
    description: 'Institute and batch notices in SAHAR INSTITUTE Faculty Portal.',
    noindex: true,
  },
  '/student': {
    title: `Student Portal — ${SITE_SUFFIX}`,
    description: 'SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
  '/student/login': {
    title: `Student Portal Sign In — ${SITE_SUFFIX}`,
    description: 'Student sign in for SAHAR INSTITUTE academic portal.',
    noindex: true,
  },
  '/student/dashboard': {
    title: `Student Dashboard — ${SITE_SUFFIX}`,
    description: 'SAHAR INSTITUTE Student Portal workspace.',
    noindex: true,
  },
  '/student/profile': {
    title: `Student Profile — ${SITE_SUFFIX}`,
    description: 'SAHAR INSTITUTE Student academic profile and password security.',
    noindex: true,
  },
  '/student/classes': {
    title: `Classes & Timetable — Student Portal — ${SITE_SUFFIX}`,
    description: 'Weekly physical classroom schedule and subject mentors in SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
  '/student/attendance': {
    title: `Attendance History — Student Portal — ${SITE_SUFFIX}`,
    description: 'View daily and monthly classroom attendance records in SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
  '/student/materials': {
    title: `Study Materials — Student Portal — ${SITE_SUFFIX}`,
    description: 'Access batch-scoped Google Drive notes, question papers, and recorded lectures in SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
  '/student/assignments': {
    title: `Assignments — Student Portal — ${SITE_SUFFIX}`,
    description: 'View homework assignments, submit work, and review faculty feedback in SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
  '/student/tests': {
    title: `Online CBT & Tests — Student Portal — ${SITE_SUFFIX}`,
    description: 'Attempt live server-timed online CBT tests and view upcoming offline test schedules in SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
  '/student/results': {
    title: `Examination Results — Student Portal — ${SITE_SUFFIX}`,
    description: 'View online CBT scores and subject-wise examination results in SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
  '/student/report-cards': {
    title: `QR Report Cards — Student Portal — ${SITE_SUFFIX}`,
    description: 'Download official QR-verified PDF report cards in SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
  '/student/fees': {
    title: `Fee Ledger & Receipts — Student Portal — ${SITE_SUFFIX}`,
    description: 'View course fee structures, installment schedules, and payment receipts in SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
  '/student/notices': {
    title: `Announcements — Student Portal — ${SITE_SUFFIX}`,
    description: 'Batch and institute notices in SAHAR INSTITUTE Student Portal.',
    noindex: true,
  },
};

const VERIFY_RESULT_META: RouteMeta = {
  title: `Verify Official Result — ${SITE_SUFFIX}`,
  description: 'Public cryptographic verification of official SAHAR INSTITUTE PDF report cards.',
  noindex: true,
};

export const NOT_FOUND_META: RouteMeta = {
  title: `Page Not Found — ${SITE_SUFFIX}`,
  description: 'The requested page could not be found on SAHAR INSTITUTE.',
  noindex: true,
};

export function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split('?')[0].split('#')[0];
  const clean = withoutQuery.replace(/\/+$/, '');
  return clean || '/';
}

function isVerifyResultPath(normalized: string): boolean {
  if (!normalized.startsWith('/verify/result/')) return false;
  const token = normalized.slice('/verify/result/'.length).trim();
  return token.length > 0 && !token.includes('/');
}

export function isKnownRoute(pathname: string): boolean {
  const normalized = normalizePath(pathname);
  return normalized in ROUTE_META || isVerifyResultPath(normalized);
}

export function getRouteMeta(pathname: string): RouteMeta {
  const normalized = normalizePath(pathname);
  if (isVerifyResultPath(normalized)) return VERIFY_RESULT_META;
  return ROUTE_META[normalized] || NOT_FOUND_META;
}
