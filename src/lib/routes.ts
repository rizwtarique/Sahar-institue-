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

export function isKnownRoute(pathname: string): boolean {
  return normalizePath(pathname) in ROUTE_META;
}

export function getRouteMeta(pathname: string): RouteMeta {
  const normalized = normalizePath(pathname);
  return ROUTE_META[normalized] || NOT_FOUND_META;
}
