import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  FolderOpen,
  Inbox,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Phone,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  UserCog,
  Users,
  Video,
} from 'lucide-react';
import { api } from '../lib/api';
import { portalApi, type LoginSuccessResponse } from '../lib/portalApi';
import { buildTelHref, computeEnquiryStats } from '../lib/validation';
import { isEnquiryDone } from '../lib/advancedUtils';
import { FacultyManager } from '../components/admin/FacultyManager';
import { ResultsManager } from '../components/admin/ResultsManager';
import { StudentAchieversManager } from '../components/admin/StudentAchieversManager';
import { AdminCaptcha } from '../components/admin/AdminCaptcha';
import { AnalyticsPanel } from '../components/admin/AnalyticsPanel';
import { EnquiriesManager } from '../components/admin/EnquiriesManager';
import { AppointmentsManager } from '../components/admin/AppointmentsManager';
import { SuccessStoriesManager } from '../components/admin/SuccessStoriesManager';
import { FacultyVideosManager } from '../components/admin/FacultyVideosManager';
import { GrowthToolsPanel } from '../components/admin/GrowthToolsPanel';
import { AdminUsersManager } from '../components/admin/AdminUsersManager';
import { AdminAcademicsManager } from '../components/admin/AdminAcademicsManager';
import { AdminAttendanceManager } from '../components/admin/AdminAttendanceManager';
import { AdminMaterialsManager } from '../components/admin/AdminMaterialsManager';
import { AdminAssignmentsManager } from '../components/admin/AdminAssignmentsManager';
import { AdminExamsManager } from '../components/admin/AdminExamsManager';
import { AdminReportCardsManager } from '../components/admin/AdminReportCardsManager';
import { AdminFeesManager } from '../components/admin/AdminFeesManager';
import { InstituteAnalyticsPanel } from '../components/admin/InstituteAnalyticsPanel';
import { DawnLoginSplit } from '../components/portal/DawnLoginSplit';
import { PortalShell, type PortalNavItem } from '../components/portal/PortalShell';
import {
  Badge,
  Button,
  Card,
  DawnBackground,
  ErrorState,
  Skeleton,
  StatTile,
  ToastBanner,
} from '../components/ui/DawnUI';
import type { AdminOverviewData, ProgramType } from '../lib/types';
import type { AdminCrmPayload } from '../lib/advancedTypes';
import type { AdminLoginRoleOption } from '../lib/portalTypes';

type AdminTab =
  | 'overview'
  | 'enquiries'
  | 'appointments'
  | 'stories'
  | 'faculty'
  | 'faculty_videos'
  | 'achievers'
  | 'results'
  | 'notices'
  | 'courses'
  | 'prospectus'
  | 'reviews'
  | 'analytics'
  | 'academics'
  | 'timetables'
  | 'attendance'
  | 'materials'
  | 'assignments'
  | 'examinations'
  | 'report_cards'
  | 'fees'
  | 'users'
  | 'settings'
  | 'audit';

interface AdminDashboardPageProps {
  currentPath: string;
  token: string | null;
  onAuthChange: (token: string | null) => void;
  onFacultyAuthSuccess?: (session: LoginSuccessResponse) => void;
  onPublicDataRefresh: () => void;
  onNavigate: (path: string) => void;
}

export function AdminDashboardPage({
  currentPath,
  token,
  onAuthChange,
  onFacultyAuthSuccess,
  onPublicDataRefresh,
  onNavigate,
}: AdminDashboardPageProps) {
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [supabaseAuthEnabled, setSupabaseAuthEnabled] = useState(false);
  const [passcodeEnabled, setPasscodeEnabled] = useState(true);
  const [loginRole, setLoginRole] = useState<AdminLoginRoleOption>('admin');
  const [authMode, setAuthMode] = useState<'passcode' | 'email'>('passcode');
  const [email, setEmail] = useState('');
  const [facultyEmail, setFacultyEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [cookieAuthenticated, setCookieAuthenticated] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaImage, setCaptchaImage] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [analyticsScope, setAnalyticsScope] = useState<'operations' | 'admissions'>('operations');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [crm, setCrm] = useState<AdminCrmPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const [crmError, setCrmError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'info' | 'success' | 'danger'>('success');
  const toastTimerRef = useRef<number | null>(null);

  const [newNotice, setNewNotice] = useState({
    title: '',
    body: '',
    audience: 'all' as 'all' | 'students' | 'faculty',
  });

  const [newCourse, setNewCourse] = useState({
    name: '',
    program: 'JEE' as ProgramType,
    targetClass: 'Class 11',
    duration: '1 Academic Year',
    weeklyHours: '18 hrs / week',
    description: '',
    subjectsText: 'Physics, Chemistry, Mathematics',
  });

  const isAuthenticated = Boolean(token) || cookieAuthenticated;
  const activeToken = token || '';

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    setCaptchaAnswer('');
    try {
      const challenge = await api.getAdminCaptcha();
      setCaptchaToken(challenge.captchaToken);
      setCaptchaImage(challenge.imageDataUrl);
    } catch {
      setCaptchaToken('');
      setCaptchaImage('');
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  const loadOverview = useCallback(async (tok: string) => {
    setLoading(true);
    setOverviewError('');
    setCrmError('');
    try {
      const [overviewRes, crmRes] = await Promise.allSettled([
        api.getAdminOverview(tok),
        api.getAdminCrm(tok),
      ]);

      const unauthorized =
        (overviewRes.status === 'rejected' &&
          ((overviewRes.reason as { status?: number })?.status === 401 ||
            (overviewRes.reason as { status?: number })?.status === 403)) ||
        (crmRes.status === 'rejected' &&
          ((crmRes.reason as { status?: number })?.status === 401 ||
            (crmRes.reason as { status?: number })?.status === 403));

      if (unauthorized) {
        setCookieAuthenticated(false);
        setAdminEmail('');
        onAuthChange(null);
        onNavigate('/admin/login');
        return;
      }

      if (overviewRes.status === 'fulfilled') {
        setData(overviewRes.value);
      } else {
        setOverviewError(
          (overviewRes.reason as Error)?.message || 'Failed to load admin overview.',
        );
      }

      if (crmRes.status === 'fulfilled') {
        setCrm(crmRes.value);
      } else {
        setCrmError(
          (crmRes.reason as Error)?.message || 'Failed to load CRM workspace data.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [onAuthChange, onNavigate]);

  // Restore valid HttpOnly cookie session on mount/refresh & protect /admin/dashboard
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      let sessionRestored = false;
      try {
        const status = await api.getAdminAuthStatus();
        if (!active) return;
        setSetupRequired(status.setupRequired);
        setSupabaseAuthEnabled(Boolean(status.supabaseAuthEnabled));
        setPasscodeEnabled(Boolean(status.envConfigured));
        if (status.adminEmailHint) {
          setEmail((prev) => prev || status.adminEmailHint || '');
        }
        if (status.supabaseAuthEnabled && !status.envConfigured) {
          setAuthMode('email');
        } else {
          setAuthMode('passcode');
        }

        if (status.authenticated || token) {
          try {
            const session = await api.getAdminSession(token);
            if (!active) return;
            sessionRestored = true;
            setCookieAuthenticated(true);
            setAdminEmail(session.email || '');
            setCheckingSession(false);
            void loadOverview(token || '');
            if (currentPath === '/admin' || currentPath === '/admin/login') {
              onNavigate('/admin/dashboard');
            }
            return;
          } catch {
            if (!active) return;
            setCookieAuthenticated(false);
            setAdminEmail('');
            if (token) onAuthChange(null);
          }
        }
      } catch (err) {
        if (!active) return;
        setSetupRequired(false);
        const e = err as Error & { status?: number };
        setAuthError(
          e.status === 404
            ? 'Admin authentication endpoint is unavailable (404). Redeploy with /api/admin.ts and vercel.json rewrites enabled.'
            : 'Unable to reach the authentication server. Check your connection and try again.',
        );
      } finally {
        if (!active) return;
        setCheckingSession(false);
        if (!sessionRestored) {
          void loadCaptcha();
          if (currentPath === '/admin/dashboard') {
            onNavigate('/admin/login');
          }
        }
      }
    };

    void bootstrap();
    return () => {
      active = false;
    };
    // Run session bootstrap once on mount/refresh; login/logout update state explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!checkingSession && !isAuthenticated && currentPath === '/admin/dashboard') {
      onNavigate('/admin/login');
    }
  }, [checkingSession, isAuthenticated, currentPath, onNavigate]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (loginRole === 'faculty' && !setupRequired) {
      if (!facultyEmail.trim() || !password) {
        setAuthError('Enter your registered faculty email and password.');
        return;
      }
      if (!captchaToken || !captchaAnswer.trim()) {
        setAuthError('Enter the security verification code shown below.');
        return;
      }
      setAuthBusy(true);
      try {
        const facRes = await portalApi.loginFacultyViaAdminPortal({
          email: facultyEmail.trim(),
          password,
          captchaToken,
          captchaAnswer: captchaAnswer.trim(),
        });
        setPassword('');
        setCaptchaAnswer('');
        onFacultyAuthSuccess?.(facRes);
        onNavigate('/faculty/dashboard');
      } catch (err) {
        const apiErr = err as Error & { status?: number };
        void loadCaptcha();
        setAuthError(
          apiErr.message || 'Faculty sign in failed. Check your credentials and try again.',
        );
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    if (setupRequired) {
      if (password.length < 8) {
        setAuthError('Choose an admin password with at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    } else if (authMode === 'email' && !email.trim()) {
      setAuthError('Enter your administrator email address.');
      return;
    } else if (!password) {
      setAuthError('Enter your admin password.');
      return;
    }
    if (!captchaToken || !captchaAnswer.trim()) {
      setAuthError('Enter the security verification code shown below.');
      return;
    }

    setAuthBusy(true);
    try {
      const res = setupRequired
        ? await api.setupAdminPassword(password, captchaToken, captchaAnswer.trim())
        : authMode === 'email'
          ? await api.loginAdmin(password, captchaToken, captchaAnswer.trim(), email.trim())
          : await api.loginAdmin(password, captchaToken, captchaAnswer.trim());
      setPassword('');
      setConfirmPassword('');
      setCaptchaAnswer('');
      setOverviewError('');
      setCrmError('');
      setCookieAuthenticated(true);
      setAdminEmail(res.email || '');
      onAuthChange(res.token);
      void loadOverview(res.token);
      onNavigate('/admin/dashboard');
    } catch (err) {
      const apiErr = err as Error & { status?: number };
      void loadCaptcha();
      if (apiErr.status === 404) {
        setAuthError('Login service returned 404. Please ensure the /api/admin endpoint is deployed.');
      } else if (apiErr.status === 401) {
        setAuthError(apiErr.message || 'Incorrect administrator credentials.');
      } else if (apiErr.status === 403) {
        setAuthError(apiErr.message || 'This account is not authorized to access the admin portal.');
      } else if (apiErr.status === 429) {
        setAuthError(apiErr.message || 'Too many login attempts. Please wait a minute and try again.');
      } else {
        setAuthError(apiErr.message || 'Authentication failed. Check your connection and try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logoutAdmin(activeToken);
    } catch {
      // Proceed to clear local session state even if server is briefly unreachable
    }
    setCookieAuthenticated(false);
    setAdminEmail('');
    setData(null);
    setCrm(null);
    setOverviewError('');
    setCrmError('');
    setPassword('');
    setAuthError('');
    onAuthChange(null);
    void loadCaptcha();
    onNavigate('/admin/login');
  };

  const stats = useMemo(() => computeEnquiryStats(data?.enquiries || []), [data]);

  const callQueueCounts = useMemo(() => {
    const list = data?.enquiries || [];
    let pending = 0;
    let done = 0;
    for (const item of list) {
      if (isEnquiryDone(item.status)) done += 1;
      else pending += 1;
    }
    return { pending, done };
  }, [data]);

  const pendingAppointmentsCount = useMemo(() => {
    const list = crm?.appointments || [];
    return list.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length;
  }, [crm]);

  if (checkingSession) {
    return (
      <DawnBackground className="min-h-[calc(100vh-4rem)] bg-[var(--bg)] flex items-center justify-center px-4 py-14">
        <Card className="w-full max-w-md p-8 space-y-3" aria-label="Checking session">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-10 mt-4" />
        </Card>
      </DawnBackground>
    );
  }

  if (!isAuthenticated) {
    return (
      <DawnLoginSplit
        portalBadge={loginRole === 'faculty' && !setupRequired ? 'Faculty & Admin Login' : 'Admin Command Portal'}
        headline={
          setupRequired
            ? 'Claim your institute command password.'
            : 'Admissions, batches, exams, and public CMS.'
        }
        subheadline={
          setupRequired
            ? 'First-run administrator setup locks automatically once claimed.'
            : 'Sign in with authorized credentials to manage student accounts, counselling calls, CBT exams, fees ledger, and homepage updates.'
        }
        highlights={[
          'Role-scoped authentication & live audit trail',
          'Full Batla House CRM, batches & fee ledger',
          'Instant homepage CMS publishing & achievers showcase',
        ]}
        backLabel="Institute Home"
        onBack={() => onNavigate('/')}
        footerNote="Protected administrator & faculty gateway."
        switchLabel="Student Portal Login"
        onSwitch={() => onNavigate('/student/login')}
      >
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[var(--text)] tracking-tight">
            {setupRequired
              ? 'Claim Admin Password'
              : loginRole === 'faculty'
                ? 'Faculty Portal Sign In'
                : 'Admin Sign In'}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-relaxed">
            {setupRequired
              ? 'First-run setup: choose a strong password (8+ characters) to secure the admissions and content dashboard.'
              : loginRole === 'faculty'
                ? 'Sign in with your administrator-issued Faculty email and password to open the Faculty Portal.'
                : 'Sign in with your authorized administrator credentials to manage enquiries, accounts, courses, faculty, results, and notices.'}
          </p>

          {!setupRequired && (
            <div className="mt-5">
              <p className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">Sign in as</p>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface-raised)] p-1 border border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole('admin');
                    setAuthError('');
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    loginRole === 'admin'
                      ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  Administrator
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole('faculty');
                    setAuthError('');
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    loginRole === 'faculty'
                      ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  Faculty
                </button>
              </div>
            </div>
          )}

          {!setupRequired && loginRole === 'admin' && supabaseAuthEnabled && passcodeEnabled && (
            <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface-raised)] p-1 border border-[var(--border)]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('passcode');
                  setAuthError('');
                }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  authMode === 'passcode'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs border border-[var(--border)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Admin Passcode
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('email');
                  setAuthError('');
                }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  authMode === 'email'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs border border-[var(--border)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Supabase Email
              </button>
            </div>
          )}

          {authError && (
            <div className="mt-4">
              <ErrorState message={authError} />
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            {!setupRequired && (loginRole === 'faculty' || authMode === 'email') && (
              <div>
                <label htmlFor="admin-email" className="block text-sm font-medium text-[var(--text)] mb-1.5">
                  {loginRole === 'faculty' ? 'Faculty Email' : 'Administrator Email'}
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={loginRole === 'faculty' ? facultyEmail : email}
                  onChange={(e) =>
                    loginRole === 'faculty'
                      ? setFacultyEmail(e.target.value)
                      : setEmail(e.target.value)
                  }
                  placeholder={loginRole === 'faculty' ? 'faculty@saharinstitute.in' : 'admin@saharinstitute.in'}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-pw" className="block text-sm font-medium text-[var(--text)] mb-1.5">
                {setupRequired
                  ? 'New Admin Password'
                  : loginRole === 'faculty' || authMode === 'email'
                    ? 'Password'
                    : 'Admin Passcode'}
              </label>
              <div className="relative">
                <input
                  id="admin-pw"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={setupRequired ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={setupRequired ? 'At least 8 characters' : 'Enter password'}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-3.5 pr-10 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            {setupRequired && (
              <div>
                <label htmlFor="admin-pw-confirm" className="block text-sm font-medium text-[var(--text)] mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="admin-pw-confirm"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-3.5 pr-10 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((p) => !p)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>
            )}

            <AdminCaptcha
              imageDataUrl={captchaImage}
              answer={captchaAnswer}
              loading={captchaLoading}
              onAnswerChange={setCaptchaAnswer}
              onRefresh={() => void loadCaptcha()}
              disabled={authBusy}
            />

            <Button
              type="submit"
              variant="primary"
              disabled={authBusy || setupRequired === null || captchaLoading}
              className="w-full"
            >
              {authBusy ? 'Verifying...' : setupRequired ? 'Save Password & Enter' : 'Sign In'}
            </Button>
          </form>
        </div>
      </DawnLoginSplit>
    );
  }

  const NAV_ITEMS: Array<PortalNavItem<AdminTab>> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'Command' },
    { id: 'enquiries', label: 'Manage Enquiries', icon: Inbox, group: 'Admissions & CRM', badge: callQueueCounts.pending || undefined },
    { id: 'appointments', label: 'Appointments', icon: Calendar, group: 'Admissions & CRM', badge: pendingAppointmentsCount || undefined },
    { id: 'stories', label: 'Success Stories', icon: Award, group: 'Admissions & CRM' },
    { id: 'users', label: 'Users & Accounts', icon: UserCog, group: 'Academics & Operations' },
    { id: 'academics', label: 'Academics & Batches', icon: Layers, group: 'Academics & Operations' },
    { id: 'timetables', label: 'Timetable', icon: CalendarClock, group: 'Academics & Operations' },
    { id: 'attendance', label: 'Attendance', icon: ClipboardCheck, group: 'Academics & Operations' },
    { id: 'materials', label: 'Study Materials', icon: FolderOpen, group: 'Academics & Operations' },
    { id: 'assignments', label: 'Assignments', icon: FileCheck2, group: 'Academics & Operations' },
    { id: 'examinations', label: 'Examinations & CBT', icon: ClipboardCheck, group: 'Exams & Finance' },
    { id: 'report_cards', label: 'Official Report Cards', icon: Award, group: 'Exams & Finance' },
    { id: 'fees', label: 'Fee Ledger', icon: IndianRupee, group: 'Exams & Finance' },
    { id: 'faculty', label: 'Faculty', icon: Users, group: 'Public Website CMS' },
    { id: 'faculty_videos', label: 'Faculty Videos', icon: Video, group: 'Public Website CMS' },
    { id: 'achievers', label: 'Student Achievers', icon: Sparkles, group: 'Public Website CMS' },
    { id: 'results', label: 'Results', icon: ShieldCheck, group: 'Public Website CMS' },
    { id: 'notices', label: 'Notices', icon: Bell, group: 'Public Website CMS' },
    { id: 'courses', label: 'Courses', icon: BookOpen, group: 'Public Website CMS' },
    { id: 'prospectus', label: 'Prospectus', icon: FileText, group: 'Public Website CMS' },
    { id: 'reviews', label: 'Google Reviews', icon: Star, group: 'Public Website CMS' },
    { id: 'analytics', label: 'Analytics', icon: BarChart3, group: 'Insights & System' },
    { id: 'settings', label: 'Settings', icon: Settings, group: 'Insights & System' },
    { id: 'audit', label: 'Audit Logs', icon: Activity, group: 'Insights & System' },
  ];

  const activeNavLabel = NAV_ITEMS.find((item) => item.id === tab)?.label || tab;

  const notify = (msg: string, type?: 'success' | 'error') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setFeedbackTone(type === 'error' ? 'danger' : 'success');
    setFeedback(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setFeedback('');
      toastTimerRef.current = null;
    }, 3500);
  };

  const overviewDependentTabs =
    tab === 'overview' ||
    tab === 'enquiries' ||
    tab === 'faculty_videos' ||
    tab === 'courses' ||
    tab === 'faculty' ||
    tab === 'achievers' ||
    tab === 'results' ||
    tab === 'notices';

  const crmDependentTabs =
    tab === 'appointments' ||
    tab === 'stories' ||
    tab === 'prospectus' ||
    tab === 'reviews' ||
    tab === 'settings';

  return (
    <PortalShell
      portalLabel="Admin Workspace"
      userName="SAHAR INSTITUTE"
      userSubtext={adminEmail || 'Administrator'}
      navItems={NAV_ITEMS}
      activeId={tab}
      onSelect={setTab}
      onSignOut={() => void handleLogout()}
      breadcrumbs={[
        { label: 'Admin', onClick: () => setTab('overview') },
        { label: activeNavLabel },
      ]}
      pageTitle={tab === 'overview' ? 'Admissions & Content Overview' : activeNavLabel}
      pageSubtitle={
        data && tab === 'overview'
          ? data.storageMode === 'supabase'
            ? 'Connected to Supabase PostgreSQL'
            : 'Local storage active — connect your server database to sync across deployments.'
          : undefined
      }
      headerActions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadOverview(activeToken)}
          disabled={loading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      }
    >
      <div className="space-y-6">
        {feedback && (
          <ToastBanner
            message={feedback}
            tone={feedbackTone}
            onDismiss={() => setFeedback('')}
          />
        )}

        {crm?.migrationNote && (
          <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)]">
            <strong>Database notice:</strong> {crm.migrationNote}
          </div>
        )}

        {overviewDependentTabs && loading && !data && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Loading dashboard overview">
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} className="h-24" />
            ))}
          </div>
        )}

        {overviewDependentTabs && !loading && !data && (
          <ErrorState
            message={overviewError || 'Unable to load dashboard overview data. Please retry.'}
            onRetry={() => void loadOverview(activeToken)}
          />
        )}

        {crmDependentTabs && loading && !crm && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-label="Loading CRM workspace">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-28" />
            ))}
          </div>
        )}

        {crmDependentTabs && !loading && !crm && (
          <ErrorState
            message={crmError || 'Unable to load CRM module data. Please retry.'}
            onRetry={() => void loadOverview(activeToken)}
          />
        )}

        {/* OVERVIEW */}
        {data && tab === 'overview' && (
          <div className="space-y-6">
            {/* Compact Real-Data "Needs attention today" Strip */}
            {(callQueueCounts.pending > 0 || pendingAppointmentsCount > 0) && (
              <Card raised className="p-4 border-[var(--sun-500)]/50">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                    <span className="inline-flex items-center gap-1.5 font-display font-bold text-[var(--text)]">
                      <span className="h-2 w-2 rounded-full bg-[var(--sun-500)]" aria-hidden="true" />
                      Needs attention today:
                    </span>
                    {callQueueCounts.pending > 0 && (
                      <button
                        type="button"
                        onClick={() => setTab('enquiries')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)] cursor-pointer"
                      >
                        <Clock className="h-3.5 w-3.5 text-[var(--warning)]" aria-hidden="true" />
                        <span>{callQueueCounts.pending} pending call{callQueueCounts.pending === 1 ? '' : 's'}</span>
                      </button>
                    )}
                    {pendingAppointmentsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setTab('appointments')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)] cursor-pointer"
                      >
                        <Calendar className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                        <span>{pendingAppointmentsCount} booked counselling slot{pendingAppointmentsCount === 1 ? '' : 's'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatTile label="Total Enquiries" value={stats.total} tone="sun" />
              <StatTile
                label="Pending Calls"
                value={callQueueCounts.pending}
                tone={callQueueCounts.pending > 0 ? 'warning' : 'default'}
              />
              <StatTile label="Marked Done" value={callQueueCounts.done} tone="success" />
              <StatTile label="JEE / NEET" value={`${stats.byProgram.JEE} / ${stats.byProgram.NEET}`} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-7 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-base font-bold text-[var(--text)]">Recent Enquiries</h2>
                  <button
                    type="button"
                    onClick={() => setTab('enquiries')}
                    className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    Manage all
                  </button>
                </div>
                <div className="divide-y divide-[var(--border)]">
                  {data.enquiries.length === 0 ? (
                    <p className="py-6 text-sm text-[var(--text-muted)]">No enquiries received yet.</p>
                  ) : (
                    data.enquiries.slice(0, 5).map((e) => {
                      const done = isEnquiryDone(e.status);
                      const telHref = buildTelHref(e.phone);
                      return (
                        <div key={e.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium text-[var(--text)] truncate">{e.studentName}</p>
                            <p className="text-xs text-[var(--text-muted)]">
                              {e.program} · {e.currentClass} · <span className="font-mono tabular-nums">{e.phone}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {telHref && (
                              <a
                                href={telHref}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)]"
                              >
                                <Phone className="h-3 w-3" aria-hidden="true" /> Call
                              </a>
                            )}
                            <Badge
                              tone={done ? 'success' : 'warning'}
                              icon={
                                done ? (
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                ) : (
                                  <Clock className="h-3 w-3" aria-hidden="true" />
                                )
                              }
                            >
                              {done ? 'Done' : 'Pending'}
                            </Badge>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>

              <Card className="lg:col-span-5 p-6">
                <h2 className="font-display text-base font-bold text-[var(--text)] mb-4">
                  Enquiries by Track
                </h2>
                <div className="space-y-4">
                  {(['JEE', 'NEET'] as const).map((prog) => {
                    const count = stats.byProgram[prog];
                    const pct = stats.total === 0 ? 0 : Math.round((count / stats.total) * 100);
                    return (
                      <div key={prog}>
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="font-medium text-[var(--text)]">{prog}</span>
                          <span className="font-mono text-[var(--text-muted)] tabular-nums">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[var(--surface-raised)] overflow-hidden border border-[var(--border)]">
                          <div className="h-full rounded-full bg-[var(--sun-500)]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* MANAGE ENQUIRIES */}
        {data && tab === 'enquiries' && (
          <EnquiriesManager
            token={activeToken}
            enquiries={data.enquiries || []}
            onRefresh={() => loadOverview(activeToken)}
            onToast={notify}
          />
        )}

        {/* COUNSELLING APPOINTMENTS */}
        {crm && tab === 'appointments' && (
          <AppointmentsManager
            token={activeToken}
            appointments={crm.appointments || []}
            counsellors={crm.siteSettings?.counsellors || []}
            onRefresh={() => loadOverview(activeToken)}
            onToast={notify}
          />
        )}

        {/* STUDENT SUCCESS STORIES */}
        {crm && tab === 'stories' && (
          <SuccessStoriesManager
            token={activeToken}
            stories={crm.successStories || []}
            onRefresh={async () => {
              await loadOverview(activeToken);
              onPublicDataRefresh();
            }}
            onToast={notify}
          />
        )}

        {/* FACULTY VIDEOS */}
        {data && tab === 'faculty_videos' && (
          <FacultyVideosManager
            token={activeToken}
            faculty={data.faculty || []}
            onRefresh={async () => {
              await loadOverview(activeToken);
              onPublicDataRefresh();
            }}
            onToast={notify}
          />
        )}

        {/* PROSPECTUS, GOOGLE REVIEWS, SETTINGS */}
        {crm && (tab === 'prospectus' || tab === 'reviews' || tab === 'settings') && (
          <GrowthToolsPanel
            key={tab}
            mode={tab}
            token={activeToken}
            prospectuses={crm.prospectuses || []}
            siteSettings={crm.siteSettings}
            googleReviewsStatus={crm.googleReviewsStatus}
            onRefresh={async () => {
              await loadOverview(activeToken);
              onPublicDataRefresh();
            }}
            onToast={notify}
          />
        )}

        {/* PORTAL USERS & ACCOUNTS */}
        {tab === 'users' && (
          <AdminUsersManager token={activeToken} onNotify={notify} />
        )}

        {/* ACADEMICS, BATCHES & TIMETABLES */}
        {(tab === 'academics' || tab === 'timetables') && (
          <AdminAcademicsManager
            token={activeToken}
            initialView={tab === 'timetables' ? 'timetable' : 'batches'}
            onNotify={notify}
          />
        )}

        {/* ATTENDANCE OVERSIGHT & CORRECTIONS */}
        {tab === 'attendance' && (
          <AdminAttendanceManager token={activeToken} onNotify={notify} />
        )}

        {/* STUDY MATERIALS */}
        {tab === 'materials' && (
          <AdminMaterialsManager token={activeToken} onNotify={notify} />
        )}

        {/* ASSIGNMENTS & SUBMISSIONS */}
        {tab === 'assignments' && (
          <AdminAssignmentsManager token={activeToken} onNotify={notify} />
        )}

        {/* EXAMINATIONS, CBT & RESULT APPROVALS */}
        {tab === 'examinations' && (
          <AdminExamsManager token={activeToken} onNotify={notify} />
        )}

        {/* OFFICIAL REPORT CARDS & QR VERIFICATION */}
        {tab === 'report_cards' && (
          <AdminReportCardsManager token={activeToken} onNotify={notify} />
        )}

        {/* FEE TRACKING & PAYMENT LEDGER */}
        {tab === 'fees' && (
          <AdminFeesManager token={activeToken} onNotify={notify} />
        )}

        {/* ANALYTICS & REPORTS */}
        {tab === 'analytics' && (
          <div className="space-y-6">
            <div
              role="tablist"
              aria-label="Analytics view mode"
              className="inline-flex items-center gap-1 p-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={analyticsScope === 'operations'}
                onClick={() => setAnalyticsScope('operations')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  analyticsScope === 'operations'
                    ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Institute Operations
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={analyticsScope === 'admissions'}
                onClick={() => setAnalyticsScope('admissions')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  analyticsScope === 'admissions'
                    ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Admissions Intelligence
              </button>
            </div>
            {analyticsScope === 'operations' ? (
              <InstituteAnalyticsPanel token={activeToken} mode="analytics" />
            ) : (
              <AnalyticsPanel token={activeToken} />
            )}
          </div>
        )}

        {/* COURSES */}
        {data && tab === 'courses' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.createCourse(activeToken, {
                    ...newCourse,
                    subjects: newCourse.subjectsText.split(',').map((s) => s.trim()).filter(Boolean),
                    isPublished: true,
                  });
                  setNewCourse({ ...newCourse, name: '', description: '' });
                  notify('Course added');
                  await loadOverview(activeToken);
                  onPublicDataRefresh();
                } catch (err) {
                  notify((err as Error).message, 'error');
                }
              }}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              <input
                required
                placeholder="Course name"
                value={newCourse.name}
                onChange={(e) => setNewCourse({ ...newCourse, name: e.target.value })}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
              />
              <select
                value={newCourse.program}
                onChange={(e) => setNewCourse({ ...newCourse, program: e.target.value as ProgramType })}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
              >
                <option value="JEE">JEE</option>
                <option value="NEET">NEET</option>
              </select>
              <input
                required
                placeholder="Target class"
                value={newCourse.targetClass}
                onChange={(e) => setNewCourse({ ...newCourse, targetClass: e.target.value })}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
              />
              <input
                required
                placeholder="Duration"
                value={newCourse.duration}
                onChange={(e) => setNewCourse({ ...newCourse, duration: e.target.value })}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
              />
              <input
                required
                placeholder="Subjects (comma separated)"
                value={newCourse.subjectsText}
                onChange={(e) => setNewCourse({ ...newCourse, subjectsText: e.target.value })}
                className="md:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
              />
              <textarea
                required
                placeholder="Course description (min 10 chars)"
                value={newCourse.description}
                onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })}
                className="md:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                rows={2}
              />
              <div className="md:col-span-2">
                <Button type="submit" variant="primary" size="sm">
                  Add Course
                </Button>
              </div>
            </form>

            <Card className="divide-y divide-[var(--border)] overflow-hidden">
              {(data.courses || []).length === 0 ? (
                <p className="p-6 text-sm text-[var(--text-muted)]">No courses published yet.</p>
              ) : (
                (data.courses || []).map((c) => (
                  <div key={c.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-[var(--text)]">{c.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">{c.program} · {c.targetClass} · {c.duration}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          await api.toggleCourse(activeToken, c.id, !c.isPublished);
                          await loadOverview(activeToken);
                          onPublicDataRefresh();
                        } catch (err) {
                          notify((err as Error).message || 'Failed to update course.', 'error');
                        }
                      }}
                    >
                      {c.isPublished ? 'Unpublish' : 'Publish'}
                    </Button>
                  </div>
                ))
              )}
            </Card>
          </div>
        )}

        {/* FACULTY CMS */}
        {data && tab === 'faculty' && (
          <FacultyManager
            token={activeToken}
            faculty={data.faculty || []}
            onRefresh={() => loadOverview(activeToken)}
            onPublicRefresh={onPublicDataRefresh}
            onNotify={notify}
          />
        )}

        {/* STUDENT ACHIEVERS SHOWCASE CMS */}
        {data && tab === 'achievers' && (
          <StudentAchieversManager
            token={activeToken}
            results={data.results || []}
            onRefresh={() => loadOverview(activeToken)}
            onPublicRefresh={onPublicDataRefresh}
            onNavigate={onNavigate}
            onNotify={notify}
          />
        )}

        {/* RESULTS CMS */}
        {data && tab === 'results' && (
          <ResultsManager
            token={activeToken}
            results={data.results || []}
            onRefresh={() => loadOverview(activeToken)}
            onPublicRefresh={onPublicDataRefresh}
            onNavigate={onNavigate}
            onNotify={notify}
          />
        )}

        {/* NOTICES */}
        {data && tab === 'notices' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.createNotice(activeToken, { ...newNotice, isPublished: true });
                  setNewNotice({ title: '', body: '', audience: 'all' });
                  notify('Notice published');
                  await loadOverview(activeToken);
                  onPublicDataRefresh();
                } catch (err) {
                  notify((err as Error).message, 'error');
                }
              }}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  required
                  placeholder="Notice title"
                  value={newNotice.title}
                  onChange={(e) => setNewNotice({ ...newNotice, title: e.target.value })}
                  className="md:col-span-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                />
                <select
                  value={newNotice.audience}
                  onChange={(e) => setNewNotice({ ...newNotice, audience: e.target.value as 'all' | 'students' | 'faculty' })}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                >
                  <option value="all">Public &amp; Students</option>
                  <option value="students">Students Only</option>
                  <option value="faculty">Faculty Only</option>
                </select>
              </div>
              <textarea
                required
                placeholder="Notice details"
                value={newNotice.body}
                onChange={(e) => setNewNotice({ ...newNotice, body: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                rows={3}
              />
              <Button type="submit" variant="primary" size="sm">
                Publish Notice
              </Button>
            </form>

            <Card className="divide-y divide-[var(--border)] overflow-hidden">
              {(data.notices || []).length === 0 ? (
                <p className="p-6 text-sm text-[var(--text-muted)]">No notices created yet.</p>
              ) : (
                (data.notices || []).map((n) => (
                  <div key={n.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-[var(--text)]">{n.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">Audience: {n.audience} · {n.publishedAt.slice(0, 10)}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          await api.toggleNotice(activeToken, n.id, !n.isPublished);
                          await loadOverview(activeToken);
                          onPublicDataRefresh();
                        } catch (err) {
                          notify((err as Error).message || 'Failed to update notice.', 'error');
                        }
                      }}
                    >
                      {n.isPublished ? 'Unpublish' : 'Publish'}
                    </Button>
                  </div>
                ))
              )}
            </Card>
          </div>
        )}

        {/* AUDIT LOG */}
        {tab === 'audit' && (
          <InstituteAnalyticsPanel token={activeToken} mode="audit" />
        )}
      </div>
    </PortalShell>
  );
}
