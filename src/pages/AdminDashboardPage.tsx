import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  Download,
  Inbox,
  LayoutDashboard,
  LogOut,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { computeEnquiryStats, sanitizeCsvCell } from '../lib/validation';
import { BrandMark, FilterTabs } from '../components/ui/Primitives';
import type { AdminOverviewData, Enquiry, EnquiryStatus, ProgramType } from '../lib/types';

type AdminTab = 'overview' | 'enquiries' | 'courses' | 'faculty' | 'results' | 'notices' | 'audit';

interface AdminDashboardPageProps {
  currentPath: string;
  token: string | null;
  onAuthChange: (token: string | null) => void;
  onPublicDataRefresh: () => void;
  onNavigate: (path: string) => void;
}

export function AdminDashboardPage({
  currentPath,
  token,
  onAuthChange,
  onPublicDataRefresh,
  onNavigate,
}: AdminDashboardPageProps) {
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [supabaseAuthEnabled, setSupabaseAuthEnabled] = useState(false);
  const [passcodeEnabled, setPasscodeEnabled] = useState(true);
  const [authMode, setAuthMode] = useState<'passcode' | 'email'>('passcode');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [cookieAuthenticated, setCookieAuthenticated] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');

  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Enquiry filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EnquiryStatus>('ALL');
  const [selectedEnquiry, setSelectedEnquiry] = useState<Enquiry | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  // Inline create forms state
  const [newResult, setNewResult] = useState({
    studentDisplayName: '',
    program: 'JEE' as 'JEE' | 'NEET',
    examYear: 2026,
    achievement: '',
    rankOrScore: '',
    streamNote: 'Classroom Program',
    permissionConfirmed: false,
    isPublished: false,
  });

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

  const [newFaculty, setNewFaculty] = useState({
    displayName: '',
    subject: 'Physics',
    qualification: '',
    experienceText: '',
    bio: '',
  });

  const isAuthenticated = Boolean(token) || cookieAuthenticated;
  const activeToken = token || '';

  const loadOverview = useCallback(async (tok: string) => {
    setLoading(true);
    try {
      const overview = await api.getAdminOverview(tok);
      setData(overview);
    } catch (err) {
      const e = err as Error & { status?: number };
      if (e.status === 401 || e.status === 403) {
        setCookieAuthenticated(false);
        setAdminEmail('');
        onAuthChange(null);
        onNavigate('/admin/login');
      } else {
        setFeedback(e.message || 'Failed to load admin data.');
      }
    } finally {
      setLoading(false);
    }
  }, [onAuthChange, onNavigate]);

  // Restore valid HttpOnly cookie session on mount/refresh & protect /admin/dashboard
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const session = await api.getAdminSession(token);
        if (!active) return;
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
        if (currentPath === '/admin/dashboard') {
          onNavigate('/admin/login');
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
    if (!checkingSession && !isAuthenticated && currentPath === '/admin/dashboard') {
      onNavigate('/admin/login');
    }
  }, [checkingSession, isAuthenticated, currentPath, onNavigate]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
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

    setAuthBusy(true);
    try {
      const res = setupRequired
        ? await api.setupAdminPassword(password)
        : authMode === 'email'
          ? await api.loginAdmin(password, email.trim())
          : await api.loginAdmin(password);
      setPassword('');
      setConfirmPassword('');
      setCookieAuthenticated(true);
      setAdminEmail(res.email || '');
      onAuthChange(res.token);
      void loadOverview(res.token);
      onNavigate('/admin/dashboard');
    } catch (err) {
      const apiErr = err as Error & { status?: number };
      if (apiErr.status === 404) {
        setAuthError('Login service returned 404. Please ensure the /api/admin endpoint is deployed.');
      } else if (apiErr.status === 401) {
        setAuthError(apiErr.message || 'Incorrect administrator credentials.');
      } else if (apiErr.status === 403) {
        setAuthError(apiErr.message || 'This account is not authorized to access the admin portal.');
      } else if (apiErr.status === 429) {
        setAuthError('Too many login attempts. Please wait a minute and try again.');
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
    setPassword('');
    setAuthError('');
    onAuthChange(null);
    onNavigate('/admin/login');
  };

  const stats = useMemo(() => computeEnquiryStats(data?.enquiries || []), [data]);

  const filteredEnquiries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.enquiries || []).filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.phone.includes(q) ||
        item.program.toLowerCase().includes(q) ||
        item.currentClass.toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter]);

  const exportCsv = () => {
    if (!data) return;
    const headers = ['ID', 'Student Name', 'Parent Name', 'Phone', 'Program', 'Class', 'Status', 'Created At', 'Notes'];
    const rows = data.enquiries.map((e) =>
      [
        e.id,
        e.studentName,
        e.parentName,
        e.phone,
        e.program,
        e.currentClass,
        e.status,
        e.createdAt,
        e.adminNotes,
      ]
        .map(sanitizeCsvCell)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sahar-enquiries.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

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
          <div className="flex items-center gap-2.5 mb-5">
            <BrandMark className="h-7 w-7" />
            <span className="font-display text-base font-extrabold text-[#171321]">
              Admin Portal
            </span>
          </div>

          <h1 className="font-display text-2xl font-bold text-[#171321]">
            {setupRequired ? 'Claim Admin Password' : 'Admin Sign In'}
          </h1>
          <p className="mt-1.5 text-sm text-[#6B6675] leading-relaxed">
            {setupRequired
              ? 'First-run setup: choose a strong password (8+ characters) to secure the admissions and content dashboard. This setup locks automatically once claimed.'
              : 'Sign in with your authorized administrator credentials to manage enquiries, courses, faculty, results, and notices.'}
          </p>

          {!setupRequired && supabaseAuthEnabled && passcodeEnabled && (
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-[#F7F3FF] p-1 border border-[#E8E3EF]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('passcode');
                  setAuthError('');
                }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  authMode === 'passcode'
                    ? 'bg-[#5420B8] text-white'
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
                    ? 'bg-[#5420B8] text-white'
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
            {!setupRequired && authMode === 'email' && (
              <div>
                <label htmlFor="admin-email" className="block text-sm font-medium text-[#171321] mb-1.5">
                  Administrator Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@saharinstitute.in"
                  className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-pw" className="block text-sm font-medium text-[#171321] mb-1.5">
                {setupRequired
                  ? 'New Admin Password'
                  : authMode === 'email'
                    ? 'Password'
                    : 'Admin Passcode'}
              </label>
              <input
                id="admin-pw"
                type="password"
                autoComplete={setupRequired ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={setupRequired ? 'At least 8 characters' : 'Enter admin password'}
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

            <button
              type="submit"
              disabled={authBusy || setupRequired === null}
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
    { id: 'enquiries', label: 'Enquiries', icon: Inbox },
    { id: 'courses', label: 'Courses', icon: BookOpen },
    { id: 'faculty', label: 'Faculty', icon: Users },
    { id: 'results', label: 'Results', icon: ShieldCheck },
    { id: 'notices', label: 'Notices', icon: Bell },
    { id: 'audit', label: 'Audit Log', icon: Activity },
  ];

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3500);
  };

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
              Admin / <span className="text-[#171321] font-medium capitalize">{tab}</span>
            </p>
            <h1 className="font-display text-2xl font-bold text-[#171321] mt-1 capitalize">
              {tab === 'overview' ? 'Admissions & Content Overview' : tab}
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
            {tab === 'enquiries' && (
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:bg-[#F7F3FF] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        {loading && !data && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
            ))}
          </div>
        )}

        {/* OVERVIEW */}
        {data && tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Total Enquiries', stats.total],
                ['New Pending', stats.byStatus.new],
                ['Counselling Stage', stats.byStatus.counselling],
                ['Admitted Students', `${stats.byStatus.admitted} (${stats.conversionRate}%)`],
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
                  {data.enquiries.slice(0, 5).map((e) => (
                    <div key={e.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-[#171321] truncate">{e.studentName}</p>
                        <p className="text-xs text-[#6B6675]">
                          {e.program} · {e.currentClass} · <span className="font-mono tabular-nums">{e.phone}</span>
                        </p>
                      </div>
                      <span className="text-xs font-semibold capitalize text-[#5420B8] shrink-0">
                        {e.status}
                      </span>
                    </div>
                  ))}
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

        {/* ENQUIRIES */}
        {data && tab === 'enquiries' && (
          <div className="space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative max-w-sm w-full">
                <Search className="h-4 w-4 text-[#6B6675] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search student, phone, or track..."
                  aria-label="Search enquiries"
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white pl-9 pr-3.5 py-2 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
                />
              </div>

              <FilterTabs
                ariaLabel="Filter enquiries by status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'ALL', label: 'All' },
                  { value: 'new', label: 'New' },
                  { value: 'contacted', label: 'Contacted' },
                  { value: 'counselling', label: 'Counselling' },
                  { value: 'admitted', label: 'Admitted' },
                ]}
              />
            </div>

            <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E8E3EF] bg-[#FAF8FE] text-xs text-[#6B6675]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Program</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E3EF]">
                  {filteredEnquiries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#6B6675]">
                        No enquiries match your search or status filter.
                      </td>
                    </tr>
                  ) : (
                    filteredEnquiries.map((e) => (
                      <tr key={e.id} className="hover:bg-[#FAF8FE]/60">
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#171321]">{e.studentName}</p>
                          <p className="text-xs text-[#6B6675]">{e.currentClass} · {e.preferredCallbackTime}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#171321]">{e.phone}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#5420B8]">{e.program}</td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Status for ${e.studentName}`}
                            value={e.status}
                            onChange={async (ev) => {
                              const status = ev.target.value as EnquiryStatus;
                              try {
                                await api.updateEnquiry(activeToken, e.id, { status });
                                notify(`Updated ${e.studentName} to ${status}`);
                                await loadOverview(activeToken);
                              } catch (err) {
                                notify((err as Error).message || 'Failed to update status.');
                              }
                            }}
                            className="rounded-md border border-[#E8E3EF] bg-white px-2 py-1 text-xs font-medium text-[#171321]"
                          >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="counselling">Counselling</option>
                            <option value="admitted">Admitted</option>
                            <option value="closed">Closed</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEnquiry(e);
                              setNoteDraft(e.adminNotes);
                            }}
                            className="text-xs font-semibold text-[#5420B8] mr-3 cursor-pointer"
                          >
                            Notes
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete enquiry from ${e.studentName}`}
                            onClick={async () => {
                              try {
                                await api.deleteEnquiry(activeToken, e.id);
                                notify('Enquiry deleted');
                                await loadOverview(activeToken);
                              } catch (err) {
                                notify((err as Error).message || 'Failed to delete enquiry.');
                              }
                            }}
                            className="text-[#6B6675] hover:text-[#B42318] align-middle cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4 inline" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {selectedEnquiry && (
              <div className="rounded-xl border border-[#C4B5FD] bg-white p-5 max-w-2xl">
                <p className="text-xs font-semibold text-[#5420B8]">Internal Notes — {selectedEnquiry.studentName}</p>
                <textarea
                  rows={3}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#E8E3EF] p-3 text-sm focus:border-[#5420B8] focus:outline-none"
                  placeholder="Add counselling follow-up note..."
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.updateEnquiry(activeToken, selectedEnquiry.id, { adminNotes: noteDraft });
                        setSelectedEnquiry(null);
                        notify('Internal note saved');
                        await loadOverview(activeToken);
                      } catch (err) {
                        notify((err as Error).message || 'Failed to save note.');
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Note
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEnquiry(null)}
                    className="px-4 py-2 rounded-lg border border-[#E8E3EF] text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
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
              {data.courses.map((c) => (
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
              ))}
            </div>
          </div>
        )}

        {/* FACULTY */}
        {data && tab === 'faculty' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.createFaculty(activeToken, { ...newFaculty, isPublished: true });
                  setNewFaculty({ displayName: '', subject: 'Physics', qualification: '', experienceText: '', bio: '' });
                  notify('Faculty profile added');
                  await loadOverview(activeToken);
                  onPublicDataRefresh();
                } catch (err) {
                  notify((err as Error).message);
                }
              }}
              className="rounded-xl border border-[#E8E3EF] bg-white p-6 grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              <input required placeholder="Approved display name" value={newFaculty.displayName} onChange={(e) => setNewFaculty({ ...newFaculty, displayName: e.target.value })} className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <select value={newFaculty.subject} onChange={(e) => setNewFaculty({ ...newFaculty, subject: e.target.value })} className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm">
                <option value="Physics">Physics</option>
                <option value="Chemistry">Chemistry</option>
                <option value="Mathematics">Mathematics</option>
                <option value="Biology">Biology</option>
              </select>
              <input placeholder="Verified qualification" value={newFaculty.qualification} onChange={(e) => setNewFaculty({ ...newFaculty, qualification: e.target.value })} className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <input placeholder="Verified experience" value={newFaculty.experienceText} onChange={(e) => setNewFaculty({ ...newFaculty, experienceText: e.target.value })} className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <textarea required placeholder="Short biography (min 10 chars)" value={newFaculty.bio} onChange={(e) => setNewFaculty({ ...newFaculty, bio: e.target.value })} className="md:col-span-2 rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" rows={2} />
              <button type="submit" className="md:col-span-2 sm:w-fit px-5 py-2 rounded-lg bg-[#5420B8] text-white text-sm font-semibold cursor-pointer">Add Faculty Profile</button>
            </form>

            <div className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
              {data.faculty.map((f) => (
                <div key={f.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold text-[#171321]">{f.displayName}</p>
                    <p className="text-xs text-[#6B6675]">{f.subject} · {f.qualification}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.toggleFaculty(activeToken, f.id, !f.isPublished);
                        await loadOverview(activeToken);
                        onPublicDataRefresh();
                      } catch (err) {
                        notify((err as Error).message || 'Failed to update faculty profile.');
                      }
                    }}
                    className="text-xs font-semibold text-[#5420B8] cursor-pointer"
                  >
                    {f.isPublished ? 'Unpublish' : 'Publish'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RESULTS (with permission_confirmed gate) */}
        {data && tab === 'results' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.createResult(activeToken, newResult);
                  setNewResult({ ...newResult, studentDisplayName: '', achievement: '', rankOrScore: '', permissionConfirmed: false, isPublished: false });
                  notify('Result entry saved');
                  await loadOverview(activeToken);
                  onPublicDataRefresh();
                } catch (err) {
                  notify((err as Error).message);
                }
              }}
              className="rounded-xl border border-[#E8E3EF] bg-white p-6 grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              <input required placeholder="Student display name" value={newResult.studentDisplayName} onChange={(e) => setNewResult({ ...newResult, studentDisplayName: e.target.value })} className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <select value={newResult.program} onChange={(e) => setNewResult({ ...newResult, program: e.target.value as 'JEE' | 'NEET' })} className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm">
                <option value="JEE">JEE</option>
                <option value="NEET">NEET</option>
              </select>
              <input required placeholder="Verified Rank or Score" value={newResult.rankOrScore} onChange={(e) => setNewResult({ ...newResult, rankOrScore: e.target.value })} className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <input required type="number" min={2020} max={2030} value={newResult.examYear} onChange={(e) => setNewResult({ ...newResult, examYear: Number(e.target.value) })} className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums" />
              <input required placeholder="Achievement description" value={newResult.achievement} onChange={(e) => setNewResult({ ...newResult, achievement: e.target.value })} className="md:col-span-2 rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm" />
              <label className="md:col-span-2 flex items-center gap-2 text-xs text-[#171321] cursor-pointer">
                <input type="checkbox" checked={newResult.permissionConfirmed} onChange={(e) => setNewResult({ ...newResult, permissionConfirmed: e.target.checked })} />
                <span>I confirm supporting evidence and student/guardian permission are verified.</span>
              </label>
              <label className="md:col-span-2 flex items-center gap-2 text-xs text-[#6B6675] cursor-pointer">
                <input type="checkbox" checked={newResult.isPublished} onChange={(e) => setNewResult({ ...newResult, isPublished: e.target.checked })} />
                <span>Publish immediately on public Results page (requires permission checked above)</span>
              </label>
              <button type="submit" className="md:col-span-2 sm:w-fit px-5 py-2 rounded-lg bg-[#5420B8] text-white text-sm font-semibold cursor-pointer">Save Result</button>
            </form>

            <div className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
              {data.results.map((r) => (
                <div key={r.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold text-[#171321]">
                      {r.studentDisplayName} · {r.rankOrScore}
                    </p>
                    <p className="text-xs text-[#6B6675]">
                      {r.program} {r.examYear} · {r.permissionConfirmed ? 'Permission confirmed' : 'Permission pending'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.updateResult(activeToken, r.id, { isPublished: !r.isPublished });
                        await loadOverview(activeToken);
                        onPublicDataRefresh();
                      } catch (err) {
                        notify((err as Error).message);
                      }
                    }}
                    className="text-xs font-semibold text-[#5420B8] cursor-pointer"
                  >
                    {r.isPublished ? 'Unpublish' : 'Publish'}
                  </button>
                </div>
              ))}
            </div>
          </div>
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
              {data.notices.map((n) => (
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
              ))}
            </div>
          </div>
        )}

        {/* AUDIT LOG */}
        {data && tab === 'audit' && (
          <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-x-auto">
            <div className="p-5 border-b border-[#E8E3EF]">
              <h2 className="font-display text-base font-bold text-[#171321]">
                Administrative Activity Log
              </h2>
              <p className="text-xs text-[#6B6675] mt-0.5">
                Recent sign-ins, enquiry updates, and deletions recorded server-side.
              </p>
            </div>
            {(data.auditLogs || []).length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">No administrative events recorded yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E8E3EF] bg-[#FAF8FE] text-xs text-[#6B6675]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Summary</th>
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E3EF]">
                  {(data.auditLogs || []).map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-mono text-xs text-[#5420B8] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-sm text-[#171321]">{log.summary}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#6B6675] tabular-nums whitespace-nowrap">
                        {log.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
