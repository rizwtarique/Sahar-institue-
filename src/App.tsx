import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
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

// Code-split the admin workspace so public visitors never download dashboard JS
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);

function filterPublicContent(data: PublicSiteData): PublicSiteData {
  return {
    courses: (data.courses || []).filter((c) => c.isPublished && !c.isSample),
    faculty: sortFacultyList(
      (data.faculty || []).filter((f) => f.isPublished && !f.isArchived && !f.isSample),
    ),
    results: sortResultsList(
      (data.results || []).filter(
        (r) => r.isPublished && r.permissionConfirmed && !r.isArchived && !r.isSample,
      ),
    ),
    notices: (data.notices || []).filter((n) => n.isPublished && n.audience === 'all'),
  };
}

export default function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [siteData, setSiteData] = useState<PublicSiteData>(() =>
    filterPublicContent({
      courses: INITIAL_COURSES,
      faculty: INITIAL_FACULTY,
      results: INITIAL_RESULTS,
      notices: INITIAL_NOTICES,
    }),
  );

  // Admin session token stays strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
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
    api
      .getPublicSite()
      .then((res) => setSiteData(filterPublicContent(res)))
      .catch(() => {
        // Keep safe verified baseline content if API is temporarily unavailable
      });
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
    const onPopState = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const normalized = normalizePath(nextPath);
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setPath(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const isAdminWorkspace = path === '/admin' || path.startsWith('/admin/');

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
        return <ResultsPage results={siteData.results} onNavigate={navigate} />;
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
      case '/admin':
      case '/admin/login':
      case '/admin/dashboard':
        return (
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center bg-[#FAF8FE] px-4">
                <div className="w-full max-w-md space-y-3" aria-label="Loading admin workspace">
                  <div className="h-6 w-40 rounded bg-[#EDE5FF] animate-pulse" />
                  <div className="h-32 rounded-xl bg-[#EDE5FF]/60 animate-pulse" />
                </div>
              </div>
            }
          >
            <AdminDashboardPage
              currentPath={path}
              token={adminToken}
              onAuthChange={setAdminToken}
              onPublicDataRefresh={refreshPublicData}
              onNavigate={navigate}
            />
          </Suspense>
        );
      default:
        return <NotFoundPage path={path} onNavigate={navigate} />;
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-white text-[#171321]">
        <SiteHeader currentPath={path} onNavigate={navigate} />

        <div className="flex-1">
          <ErrorBoundary onReset={() => navigate('/')}>
            <AnimatePresence mode="wait">
              <motion.div
                key={path}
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

        {!isAdminWorkspace && <SiteFooter onNavigate={navigate} />}

        {!isAdminWorkspace && waUrl && (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat with admissions on WhatsApp"
            className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full bg-[#15803D] text-white px-4 py-3 text-sm font-semibold shadow-lg hover:opacity-95 transition-opacity"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            <span className="hidden sm:inline">WhatsApp</span>
          </a>
        )}
      </div>
    </MotionConfig>
  );
}
