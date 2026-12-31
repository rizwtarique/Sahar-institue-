import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
import { ThemeProvider } from './lib/theme';
import { SiteHeader } from './components/layout/SiteHeader';
import { SiteFooter } from './components/layout/SiteFooter';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { HomePage } from './pages/HomePage';
import { CoursesPage } from './pages/CoursesPage';
import { FacultyPage } from './pages/FacultyPage';
import { ResultsPage } from './pages/ResultsPage';
import { SuccessStoriesPage } from './pages/SuccessStoriesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import {
  AboutPage,
  AdmissionsPage,
  ContactPage,
  GalleryPage,
} from './pages/SecondaryPages';
import { PrivacyPolicyPage, TermsConditionsPage } from './pages/LegalPages';
import { api } from './lib/api';
import { INSTITUTE_CONFIG } from './lib/config';
import { normalizePath } from './lib/routes';
import { applyRouteSeo } from './lib/seo';
import {
  INITIAL_COURSES,
  INITIAL_FACULTY,
  INITIAL_NOTICES,
  INITIAL_RESULTS,
} from './lib/seedData';
import { buildWhatsAppUrl, sortFacultyList, sortResultsList } from './lib/validation';
import { EASE_SETTLE } from './components/ui/Primitives';
import type { PublicSiteData } from './lib/types';
import type { PublicExtrasData } from './lib/advancedTypes';

// Code-split portal workspaces so public visitors never download dashboard JS
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const StudentPortalPage = lazy(() =>
  import('./pages/StudentPortalPage').then((m) => ({ default: m.StudentPortalPage })),
);
const FacultyPortalPage = lazy(() =>
  import('./pages/FacultyPortalPage').then((m) => ({ default: m.FacultyPortalPage })),
);
const VerifyResultPage = lazy(() =>
  import('./pages/VerifyResultPage').then((m) => ({ default: m.VerifyResultPage })),
);

function filterPublicContent(data: PublicSiteData): PublicSiteData {
  return {
    courses: (data.courses || []).filter((c) => c.isPublished && !c.isSample),
    faculty: sortFacultyList(
      (data.faculty || []).filter((f) => f.isPublished && !f.isArchived && !f.isSample),
    ),
    results: sortResultsList(
      (data.results || []).filter(
        (r) => r.isPublished && !r.isArchived && !r.isSample,
      ),
    ),
    notices: (data.notices || []).filter((n) => n.isPublished && n.audience === 'all'),
  };
}

function getRouteAnimationKey(pathname: string): string {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'workspace:admin';
  if (pathname === '/student' || pathname.startsWith('/student/')) return 'workspace:student';
  if (pathname === '/faculty' || pathname.startsWith('/faculty/')) return 'workspace:faculty';
  return pathname;
}

export default function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [locationSearch, setLocationSearch] = useState<string>(() => window.location.search || '');
  const [siteData, setSiteData] = useState<PublicSiteData>(() =>
    filterPublicContent({
      courses: INITIAL_COURSES,
      faculty: INITIAL_FACULTY,
      results: INITIAL_RESULTS,
      notices: INITIAL_NOTICES,
    }),
  );
  const [siteLoading, setSiteLoading] = useState<boolean>(true);
  const [siteError, setSiteError] = useState<string>('');

  // Portal session tokens stay strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [facultyToken, setFacultyToken] = useState<string | null>(null);
  const [studentToken, setStudentToken] = useState<string | null>(null);
  const [extras, setExtras] = useState<PublicExtrasData>({
    successStories: [],
    prospectus: null,
    googleReviews: {
      configured: false,
      visible: true,
      status: 'unconfigured',
      reviewsUrl: INSTITUTE_CONFIG.mapsUrl,
      rating: null,
      totalReviews: null,
      reviews: [],
    },
  });
  const [extrasLoading, setExtrasLoading] = useState(true);

  const refreshPublicData = useCallback(() => {
    setSiteError('');
    api
      .getPublicSite()
      .then((res) => {
        setSiteData(filterPublicContent(res));
        setSiteError('');
      })
      .catch((err) => {
        setSiteError(
          (err as Error)?.message || 'Unable to load latest achiever records right now.',
        );
      })
      .finally(() => setSiteLoading(false));
    api
      .getPublicExtras()
      .then((res) => setExtras(res))
      .catch(() => {
        // Keep honest empty/unconfigured fallback
      })
      .finally(() => setExtrasLoading(false));
  }, []);

  useEffect(() => {
    refreshPublicData();
  }, [refreshPublicData]);

  useEffect(() => {
    applyRouteSeo(path);
  }, [path]);

  useEffect(() => {
    const onPopState = () => {
      setPath(normalizePath(window.location.pathname));
      setLocationSearch(window.location.search || '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const hashIdx = nextPath.indexOf('#');
    const withoutHash = hashIdx >= 0 ? nextPath.slice(0, hashIdx) : nextPath;
    const hashPart = hashIdx >= 0 ? nextPath.slice(hashIdx) : '';
    const qIdx = withoutHash.indexOf('?');
    const searchPart = qIdx >= 0 ? withoutHash.slice(qIdx) : '';
    const normalized = normalizePath(withoutHash);
    const fullTarget = `${normalized}${searchPart}${hashPart}`;

    if (
      window.location.pathname !== normalized ||
      window.location.search !== searchPart ||
      window.location.hash !== hashPart
    ) {
      window.history.pushState({}, '', fullTarget);
    }
    setPath(normalized);
    setLocationSearch(searchPart);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const isPortalWorkspace =
    path === '/admin' ||
    path.startsWith('/admin/') ||
    path === '/student' ||
    path.startsWith('/student/') ||
    path === '/faculty/login' ||
    path === '/faculty/dashboard' ||
    path === '/faculty/profile' ||
    path === '/faculty/batches' ||
    path === '/faculty/students' ||
    path === '/faculty/timetable' ||
    path === '/faculty/attendance' ||
    path === '/faculty/materials' ||
    path === '/faculty/assignments' ||
    path === '/faculty/evaluation' ||
    path === '/faculty/tests' ||
    path === '/faculty/results' ||
    path === '/faculty/notices';

  const waUrl = INSTITUTE_CONFIG.whatsapp
    ? buildWhatsAppUrl(
        INSTITUTE_CONFIG.whatsapp,
        'Hello Sahar Institute, I would like information about JEE / NEET classroom coaching.',
      )
    : '';

  const renderPage = () => {
    switch (path) {
      case '/':
        return (
          <HomePage
            faculty={siteData.faculty}
            results={siteData.results}
            resultsLoading={siteLoading}
            resultsError={siteError}
            notices={siteData.notices}
            prospectus={extras.prospectus}
            googleReviews={extras.googleReviews}
            onNavigate={navigate}
          />
        );
      case '/about':
        return <AboutPage onNavigate={navigate} />;
      case '/courses':
        return <CoursesPage courses={siteData.courses} initialProgram="ALL" onNavigate={navigate} />;
      case '/courses/jee':
        return <CoursesPage courses={siteData.courses} initialProgram="JEE" onNavigate={navigate} />;
      case '/courses/neet':
        return <CoursesPage courses={siteData.courses} initialProgram="NEET" onNavigate={navigate} />;
      case '/faculty':
        return <FacultyPage faculty={siteData.faculty} onNavigate={navigate} />;
      case '/results':
        return (
          <ResultsPage
            results={siteData.results}
            loading={siteLoading}
            locationSearch={locationSearch}
            onNavigate={navigate}
          />
        );
      case '/success-stories':
        return (
          <SuccessStoriesPage
            stories={extras.successStories}
            loading={extrasLoading}
            onNavigate={navigate}
          />
        );
      case '/admissions':
        return <AdmissionsPage prospectus={extras.prospectus} />;
      case '/gallery':
        return <GalleryPage onNavigate={navigate} />;
      case '/contact':
        return <ContactPage />;
      case '/privacy-policy':
        return <PrivacyPolicyPage onNavigate={navigate} />;
      case '/terms-and-conditions':
        return <TermsConditionsPage onNavigate={navigate} />;
      case '/admin':
      case '/admin/login':
      case '/admin/dashboard':
        return (
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center bg-[var(--bg)] px-4">
                <div className="w-full max-w-md space-y-3" aria-label="Loading admin workspace">
                  <div className="h-6 w-40 rounded bg-[var(--surface-raised)] animate-pulse" />
                  <div className="h-32 rounded-xl bg-[var(--surface-raised)] animate-pulse" />
                </div>
              </div>
            }
          >
            <AdminDashboardPage
              currentPath={path}
              token={adminToken}
              onAuthChange={setAdminToken}
              onFacultyAuthSuccess={(fac) => setFacultyToken(fac.token)}
              onPublicDataRefresh={refreshPublicData}
              onNavigate={navigate}
            />
          </Suspense>
        );
      case '/faculty/login':
      case '/faculty/dashboard':
      case '/faculty/profile':
      case '/faculty/batches':
      case '/faculty/students':
      case '/faculty/timetable':
      case '/faculty/attendance':
      case '/faculty/materials':
      case '/faculty/assignments':
      case '/faculty/evaluation':
      case '/faculty/tests':
      case '/faculty/results':
      case '/faculty/notices':
        return (
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center bg-[var(--bg)] px-4">
                <div className="w-full max-w-md space-y-3" aria-label="Loading faculty portal">
                  <div className="h-6 w-40 rounded bg-[var(--surface-raised)] animate-pulse" />
                  <div className="h-32 rounded-xl bg-[var(--surface-raised)] animate-pulse" />
                </div>
              </div>
            }
          >
            <FacultyPortalPage
              currentPath={path}
              token={facultyToken}
              onAuthChange={setFacultyToken}
              onNavigate={navigate}
            />
          </Suspense>
        );
      case '/student':
      case '/student/login':
      case '/student/dashboard':
      case '/student/profile':
      case '/student/classes':
      case '/student/attendance':
      case '/student/materials':
      case '/student/assignments':
      case '/student/tests':
      case '/student/results':
      case '/student/report-cards':
      case '/student/fees':
      case '/student/notices':
        return (
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center bg-[var(--bg)] px-4">
                <div className="w-full max-w-md space-y-3" aria-label="Loading student portal">
                  <div className="h-6 w-40 rounded bg-[var(--surface-raised)] animate-pulse" />
                  <div className="h-32 rounded-xl bg-[var(--surface-raised)] animate-pulse" />
                </div>
              </div>
            }
          >
            <StudentPortalPage
              currentPath={path}
              token={studentToken}
              onAuthChange={setStudentToken}
              onNavigate={navigate}
            />
          </Suspense>
        );
      default: {
        if (path.startsWith('/verify/result/')) {
          const verifyToken = path.slice('/verify/result/'.length);
          if (verifyToken.trim().length > 0 && !verifyToken.includes('/')) {
            return (
              <Suspense
                fallback={
                  <div className="min-h-[60vh] flex items-center justify-center bg-[var(--bg)] px-4">
                    <div className="w-full max-w-md space-y-3" aria-label="Loading verification view">
                      <div className="h-6 w-44 rounded bg-[var(--surface-raised)] animate-pulse" />
                      <div className="h-32 rounded-xl bg-[var(--surface-raised)] animate-pulse" />
                    </div>
                  </div>
                }
              >
                <VerifyResultPage token={verifyToken} onNavigate={navigate} />
              </Suspense>
            );
          }
        }
        return <NotFoundPage path={path} onNavigate={navigate} />;
      }
    }
  };

  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)] transition-colors">
          <SiteHeader currentPath={path} onNavigate={navigate} />

          <div className="flex-1">
            <ErrorBoundary onReset={() => navigate('/')}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={getRouteAnimationKey(path)}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18, ease: EASE_SETTLE }}
                >
                  {renderPage()}
                </motion.div>
              </AnimatePresence>
            </ErrorBoundary>
          </div>

          {!isPortalWorkspace && <SiteFooter onNavigate={navigate} />}

          {!isPortalWorkspace && waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat with admissions on WhatsApp"
              className="btn-press safe-float-bottom fixed z-30 inline-flex items-center justify-center gap-2 min-h-[44px] min-w-[44px] rounded-full bg-[#15803D] text-white px-4 py-3 text-sm font-semibold shadow-lg hover:opacity-95 no-print"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              <span className="hidden sm:inline">WhatsApp</span>
            </a>
          )}
        </div>
      </MotionConfig>
    </ThemeProvider>
  );
}
