import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  Calendar,
  ClipboardCheck,
  FileCheck2,
  FileText,
  FolderOpen,
  Inbox,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LogOut,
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
import { BrandMark } from '../components/ui/Primitives';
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

  if (checkingSession) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F7F3FF] hero-grid-surface flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-2xl border border-[#E8E3EF] bg-white p-8 space-y-3" aria-label="Checking session">
          <div className="h-6 w-36 rounded bg-[#EDE5FF] animate-pulse" />
          <div className="h-4 w-56 rounded bg-[#EDE5FF]/70 animate-pulse" />
          <div className="h-10 rounded-lg bg-[#EDE5FF]/50 animate-pulse mt-4" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F7F3FF] hero-grid-surface flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-2xl border border-[#E8E3EF] bg-white p-7 sm:p-8 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-7 w-7" />
              <span className="font-display text-base font-extrabold text-[#171321]">
                {loginRole === 'faculty' && !setupRequired ? 'Faculty & Admin Login' : 'Admin Portal'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/student/login')}
              className="text-xs font-medium text-[#5420B8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Student Login
            </button>
          </div>

          <h1 className="font-display text-2xl font-bold text-[#171321]">
            {setupRequired
              ? 'Claim Admin Password'
              : loginRole === 'faculty'
                ? 'Faculty Portal Sign In'
                : 'Admin Sign In'}
          </h1>
          <p className="mt-1.5 text-sm text-[#6B6675] leading-relaxed">
            {setupRequired
              ? 'First-run setup: choose a strong password (8+ characters) to secure the admissions and content dashboard. This setup locks automatically once claimed.'
              : loginRole === 'faculty'
                ? 'Sign in with your administrator-issued Faculty email and password to open the Faculty Portal.'
                : 'Sign in with your authorized administrator credentials to manage enquiries, accounts, courses, faculty, results, and notices.'}
          </p>

          {!setupRequired && (
            <div className="mt-5">
              <p className="text-xs font-medium text-[#6B6675] mb-1.5">Sign in as</p>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F7F3FF] p-1 border border-[#E8E3EF]">
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole('admin');
                    setAuthError('');
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    loginRole === 'admin'
                      ? 'bg-[#5420B8] text-white'
                      : 'text-[#6B6675] hover:text-[#171321]'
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
                      ? 'bg-[#5420B8] text-white'
                      : 'text-[#6B6675] hover:text-[#171321]'
                  }`}
                >
                  Faculty
                </button>
              </div>
            </div>
          )}

          {!setupRequired && loginRole === 'admin' && supabaseAuthEnabled && passcodeEnabled && (
            <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-[#FAF8FE] p-1 border border-[#E8E3EF]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('passcode');
                  setAuthError('');
                }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  authMode === 'passcode'
                    ? 'bg-white text-[#5420B8] shadow-xs'
                    : 'text-[#6B6675] hover:text-[#171321]'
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
                    ? 'bg-white text-[#5420B8] shadow-xs'
                    : 'text-[#6B6675] hover:text-[#171321]'
                }`}
              >
                Supabase Email
              </button>
            </div>
          )}

          {authError && (
            <div role="alert" className="mt-4 rounded-lg border border-[#B42318]/30 bg-[#B42318]/5 px-3.5 py-2.5 text-sm text-[#B42318]">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            {!setupRequired && (loginRole === 'faculty' || authMode === 'email') && (
              <div>
                <label htmlFor="admin-email" className="block text-sm font-medium text-[#171321] mb-1.5">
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
                  className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-pw" className="block text-sm font-medium text-[#171321] mb-1.5">
                {setupRequired
                  ? 'New Admin Password'
                  : loginRole === 'faculty' || authMode === 'email'
                    ? 'Password'
                    : 'Admin Passcode'}
              </label>
              <input
                id="admin-pw"
                type="password"
                autoComplete={setupRequired ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={setupRequired ? 'At least 8 characters' : 'Enter password'}
                className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
              />
            </div>

            {setupRequired && (
              <div>
                <label htmlFor="admin-pw-confirm" className="block text-sm font-medium text-[#171321] mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="admin-pw-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                />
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

            <button
              type="submit"
              disabled={authBusy || setupRequired === null || captchaLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {authBusy ? 'Verifying...' : setupRequired ? 'Save Password & Enter' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'users', label: 'Users & Accounts', icon: UserCog },
    { id: 'academics', label: 'Academics & Batches', icon: Layers },
    { id: 'timetables', label: 'Timetable', icon: CalendarClock },
    { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
    { id: 'materials', label: 'Study Materials', icon: FolderOpen },
    { id: 'assignments', label: 'Assignments', icon: FileCheck2 },
    { id: 'examinations', label: 'Examinations & CBT', icon: ClipboardCheck },
    { id: 'report_cards', label: 'Official Report Cards', icon: Award },
    { id: 'fees', label: 'Fee Ledger', icon: IndianRupee },
    { id: 'enquiries', label: 'Manage Enquiries', icon: Inbox },
    { id: 'appointments', label: 'Appointments', icon: Calendar },
    { id: 'stories', label: 'Success Stories', icon: Award },
    { id: 'faculty', label: 'Faculty', icon: Users },
    { id: 'faculty_videos', label: 'Faculty Videos', icon: Video },
    { id: 'achievers', label: 'Student Achievers', icon: Sparkles },
    { id: 'results', label: 'Results', icon: ShieldCheck },
    { id: 'notices', label: 'Notices', icon: Bell },
    { id: 'courses', label: 'Courses', icon: BookOpen },
    { id: 'prospectus', label: 'Prospectus', icon: FileText },
    { id: 'reviews', label: 'Google Reviews', icon: Star },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'audit', label: 'Audit Logs', icon: Activity },
  ];

  const activeNavLabel = NAV_ITEMS.find((item) => item.id === tab)?.label || tab;

  const notify = (msg: string, _type?: 'success' | 'error') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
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
    <div className="min-h-[calc(100vh-4rem)] bg-[#FAF8FE] flex flex-col lg:flex-row">
      <aside className="lg:w-60 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E8E3EF] p-4 flex flex-col">
        <div className="mb-4 px-2">
          <p className="text-xs font-medium text-[#5420B8]">Admin Workspace</p>
          <p className="font-display text-sm font-bold text-[#171321] mt-0.5">
            SAHAR INSTITUTE
          </p>
          {adminEmail && (
            <p className="text-[11px] text-[#6B6675] truncate mt-0.5">{adminEmail}</p>
          )}
        </div>

        <nav aria-label="Admin navigation" className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F7F3FF] text-[#5420B8]'
                    : 'text-[#6B6675] hover:text-[#171321] hover:bg-[#FAF8FE]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-4 lg:mt-auto inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-[#6B6675] hover:text-[#B42318] hover:bg-[#B42318]/5 transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </aside>

      <main className="flex-1 p-5 sm:p-8 max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[#E8E3EF] mb-6">
          <div>
            <p className="text-xs text-[#6B6675]">
              Admin / <span className="text-[#171321] font-medium">{activeNavLabel}</span>
            </p>
            <h1 className="font-display text-2xl font-bold text-[#171321] mt-1">
              {tab === 'overview' ? 'Admissions & Content Overview' : activeNavLabel}
            </h1>
            {data && tab === 'overview' && (
              <p className="mt-1 text-xs text-[#6B6675]">
                {data.storageMode === 'supabase'
                  ? 'Connected to Supabase PostgreSQL'
                  : 'Local storage active — connect your server database to sync across deployments.'}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            {feedback && (
              <span className="text-xs font-medium text-[#5420B8]" role="status">
                {feedback}
              </span>
            )}
          </div>
        </div>

        {crm?.migrationNote && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <strong>Database notice:</strong> {crm.migrationNote}
          </div>
        )}

        {overviewDependentTabs && loading && !data && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Loading dashboard overview">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
            ))}
          </div>
        )}

        {overviewDependentTabs && !loading && !data && (
          <div
            role="alert"
            className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <p className="text-sm font-semibold text-[#B42318]">
                Unable to load dashboard overview data
              </p>
              <p className="mt-1 text-xs text-[#6B6675]">
                {overviewError || 'The overview request did not complete. Please retry.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadOverview(activeToken)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {crmDependentTabs && loading && !crm && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-label="Loading CRM workspace">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-28 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
            ))}
          </div>
        )}

        {crmDependentTabs && !loading && !crm && (
          <div
            role="alert"
            className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <p className="text-sm font-semibold text-[#B42318]">
                Unable to load CRM module data
              </p>
              <p className="mt-1 text-xs text-[#6B6675]">
                {crmError || 'The CRM service did not return data. Please retry.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadOverview(activeToken)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* OVERVIEW */}
        {data && tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Total Enquiries', stats.total],
                ['Pending Calls', callQueueCounts.pending],
                ['Marked Done', callQueueCounts.done],
                ['JEE / NEET', `${stats.byProgram.JEE} / ${stats.byProgram.NEET}`],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                  <p className="text-xs text-[#6B6675]">{label}</p>
                  <p className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#171321] tabular-nums">
                    {val}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-xl border border-[#E8E3EF] bg-white p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-base font-bold text-[#171321]">Recent Enquiries</h2>
                  <button
                    type="button"
                    onClick={() => setTab('enquiries')}
                    className="text-xs font-semibold text-[#5420B8] cursor-pointer"
                  >
                    Manage all
                  </button>
                </div>
                <div className="divide-y divide-[#E8E3EF]">
                  {data.enquiries.length === 0 ? (
                    <p className="py-6 text-sm text-[#6B6675]">No enquiries received yet.</p>
                  ) : (
                    data.enquiries.slice(0, 5).map((e) => {
                    const done = isEnquiryDone(e.status);
                    const telHref = buildTelHref(e.phone);
                    return (
                      <div key={e.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-[#171321] truncate">{e.studentName}</p>
                          <p className="text-xs text-[#6B6675]">
                            {e.program} · {e.currentClass} · <span className="font-mono tabular-nums">{e.phone}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {telHref && (
                            <a
                              href={telHref}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E8E3EF] px-2.5 py-1 text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF]"
                            >
                              <Phone className="h-3 w-3" /> Call
                            </a>
                          )}
                          <span
                            className={`text-xs font-semibold ${
                              done ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {done ? 'Done' : 'Pending'}
                          </span>
                        </div>
                      </div>
                    );
                    })
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-[#E8E3EF] bg-white p-6">
                <h2 className="font-display text-base font-bold text-[#171321] mb-4">
                  Enquiries by Track
                </h2>
                <div className="space-y-4">
                  {(['JEE', 'NEET'] as const).map((prog) => {
                    const count = stats.byProgram[prog];
                    const pct = stats.total === 0 ? 0 : Math.round((count / stats.total) * 100);
                    return (
                      <div key={prog}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-[#171321]">{prog}</span>
                          <span className="font-mono text-[#6B6675] tabular-nums">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F7F3FF] overflow-hidden">
                          <div className="h-full rounded-full bg-[#5420B8]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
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
              className="inline-flex items-center gap-1 p-1 bg-white border border-[#E8E3EF] rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={analyticsScope === 'operations'}
                onClick={() => setAnalyticsScope('operations')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  analyticsScope === 'operations'
                    ? 'bg-[#F7F3FF] text-[#5420B8]'
                    : 'text-[#6B6675] hover:text-[#171321]'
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
                    ? 'bg-[#F7F3FF] text-[#5420B8]'
                    : 'text-[#6B6675] hover:text-[#171321]'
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
                  notify((err as Error).message);
                }
              }}
              className="rounded-xl border border-[#E8E3EF] bg-white p-6 grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              <input required placeholder="Course name" value={newCourse.name} onChange={(e) => setNewCourse({ ...newCourse, name: e.target.value })} className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <select value={newCourse.program} onChange={(e) => setNewCourse({ ...newCourse, program: e.target.value as ProgramType })} className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm">
                <option value="JEE">JEE</option>
                <option value="NEET">NEET</option>
              </select>
              <input required placeholder="Target class" value={newCourse.targetClass} onChange={(e) => setNewCourse({ ...newCourse, targetClass: e.target.value })} className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <input required placeholder="Duration" value={newCourse.duration} onChange={(e) => setNewCourse({ ...newCourse, duration: e.target.value })} className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <input required placeholder="Subjects (comma separated)" value={newCourse.subjectsText} onChange={(e) => setNewCourse({ ...newCourse, subjectsText: e.target.value })} className="md:col-span-2 rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <textarea required placeholder="Course description (min 10 chars)" value={newCourse.description} onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })} className="md:col-span-2 rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" rows={2} />
              <button type="submit" className="md:col-span-2 sm:w-fit px-5 py-2 rounded-lg bg-[#5420B8] text-white text-sm font-semibold cursor-pointer">Add Course</button>
            </form>

            <div className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
              {(data.courses || []).length === 0 ? (
                <p className="p-6 text-sm text-[#6B6675]">No courses published yet.</p>
              ) : (
                (data.courses || []).map((c) => (
                  <div key={c.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-[#171321]">{c.name}</p>
                      <p className="text-xs text-[#6B6675]">{c.program} · {c.targetClass} · {c.duration}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.toggleCourse(activeToken, c.id, !c.isPublished);
                          await loadOverview(activeToken);
                          onPublicDataRefresh();
                        } catch (err) {
                          notify((err as Error).message || 'Failed to update course.');
                        }
                      }}
                      className="text-xs font-semibold text-[#5420B8] cursor-pointer"
                    >
                      {c.isPublished ? 'Unpublish' : 'Publish'}
                    </button>
                  </div>
                ))
              )}
            </div>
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
                  notify((err as Error).message);
                }
              }}
              className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input required placeholder="Notice title" value={newNotice.title} onChange={(e) => setNewNotice({ ...newNotice, title: e.target.value })} className="md:col-span-2 rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
                <select value={newNotice.audience} onChange={(e) => setNewNotice({ ...newNotice, audience: e.target.value as 'all' | 'students' | 'faculty' })} className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm">
                  <option value="all">Public &amp; Students</option>
                  <option value="students">Students Only</option>
                  <option value="faculty">Faculty Only</option>
                </select>
              </div>
              <textarea required placeholder="Notice details" value={newNotice.body} onChange={(e) => setNewNotice({ ...newNotice, body: e.target.value })} className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" rows={3} />
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#5420B8] text-white text-sm font-semibold cursor-pointer">Publish Notice</button>
            </form>

            <div className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
              {(data.notices || []).length === 0 ? (
                <p className="p-6 text-sm text-[#6B6675]">No notices created yet.</p>
              ) : (
                (data.notices || []).map((n) => (
                  <div key={n.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-[#171321]">{n.title}</p>
                      <p className="text-xs text-[#6B6675]">Audience: {n.audience} · {n.publishedAt.slice(0, 10)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.toggleNotice(activeToken, n.id, !n.isPublished);
                          await loadOverview(activeToken);
                          onPublicDataRefresh();
                        } catch (err) {
                          notify((err as Error).message || 'Failed to update notice.');
                        }
                      }}
                      className="text-xs font-semibold text-[#5420B8] cursor-pointer"
                    >
                      {n.isPublished ? 'Unpublish' : 'Publish'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* AUDIT LOG */}
        {tab === 'audit' && (
          <InstituteAnalyticsPanel token={activeToken} mode="audit" />
        )}
      </main>
    </div>
  );
}
