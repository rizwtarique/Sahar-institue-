import { useCallback, useEffect, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
import { SiteHeader } from './components/layout/SiteHeader';
import { SiteFooter } from './components/layout/SiteFooter';
import { HomePage } from './pages/HomePage';
import { CoursesPage } from './pages/CoursesPage';
import { FacultyPage } from './pages/FacultyPage';
import { ResultsPage } from './pages/ResultsPage';
import {
  AboutPage,
  AdmissionsPage,
  ContactPage,
  GalleryPage,
  PortalsHubPage,
} from './pages/SecondaryPages';
import { StudentPortalPage } from './pages/StudentPortalPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { api } from './lib/api';
import { INSTITUTE_CONFIG } from './lib/config';
import {
  INITIAL_COURSES,
  INITIAL_FACULTY,
  INITIAL_NOTICES,
  INITIAL_RESULTS,
} from './lib/seedData';
import { buildWhatsAppUrl } from './lib/validation';
import { EASE_SETTLE } from './components/ui/Primitives';
import type { PublicSiteData } from './lib/types';

function normalizePath(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '');
  return clean || '/';
}

export default function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [siteData, setSiteData] = useState<PublicSiteData>({
    courses: INITIAL_COURSES,
    faculty: INITIAL_FACULTY,
    results: INITIAL_RESULTS,
    notices: INITIAL_NOTICES.filter((n) => n.audience === 'all'),
  });

  // Session tokens stay strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [studentToken, setStudentToken] = useState<string | null>(null);

  const refreshPublicData = useCallback(() => {
    api
      .getPublicSite()
      .then((res) => setSiteData(res))
      .catch(() => {
        // Keep initial safe preview content if API is unavailable (e.g., static preview deploy)
      });
  }, []);

  useEffect(() => {
    refreshPublicData();
  }, [refreshPublicData]);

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

  const isPortalWorkspace =
    path.startsWith('/admin') || path.startsWith('/student');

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
            courses={siteData.courses}
            faculty={siteData.faculty}
            results={siteData.results}
            notices={siteData.notices}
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
      case '/courses/foundation':
        return (
          <CoursesPage
            courses={siteData.courses}
            initialProgram="FOUNDATION"
            onNavigate={navigate}
          />
        );
      case '/faculty':
        return <FacultyPage faculty={siteData.faculty} onNavigate={navigate} />;
      case '/results':
        return <ResultsPage results={siteData.results} onNavigate={navigate} />;
      case '/admissions':
        return <AdmissionsPage />;
      case '/gallery':
        return <GalleryPage onNavigate={navigate} />;
      case '/contact':
        return <ContactPage />;
      case '/portals':
        return <PortalsHubPage onNavigate={navigate} />;
      case '/student':
      case '/student/login':
        return (
          <StudentPortalPage
            token={studentToken}
            onAuthChange={setStudentToken}
            onNavigate={navigate}
            initialView="login"
          />
        );
      case '/student/dashboard':
        return (
          <StudentPortalPage
            token={studentToken}
            onAuthChange={setStudentToken}
            onNavigate={navigate}
            initialView="dashboard"
          />
        );
      case '/admin':
      case '/admin/login':
      case '/admin/dashboard':
        return (
          <AdminDashboardPage
            token={adminToken}
            onAuthChange={setAdminToken}
            onPublicDataRefresh={refreshPublicData}
            onNavigate={navigate}
          />
        );
      default:
        return (
          <HomePage
            courses={siteData.courses}
            faculty={siteData.faculty}
            results={siteData.results}
            notices={siteData.notices}
            onNavigate={navigate}
          />
        );
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-white text-[#171321]">
        <SiteHeader currentPath={path} onNavigate={navigate} />

        <div className="flex-1">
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
        </div>

        {!isPortalWorkspace && <SiteFooter onNavigate={navigate} />}

        {!isPortalWorkspace && waUrl && (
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
