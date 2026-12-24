import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  BookOpen,
  CalendarCheck,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  UserCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { computeAttendanceRate, computeTestSummary } from '../lib/validation';
import { BrandMark, FilterTabs } from '../components/ui/Primitives';
import type { AttendanceStatus, StudentPortalData } from '../lib/types';

type StudentTab = 'overview' | 'attendance' | 'results' | 'assignments' | 'notices' | 'profile';

interface StudentPortalPageProps {
  token: string | null;
  onAuthChange: (token: string | null) => void;
  onNavigate: (path: string) => void;
  initialView: 'login' | 'dashboard';
}

export function StudentPortalPage({
  token,
  onAuthChange,
  onNavigate,
  initialView,
}: StudentPortalPageProps) {
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [demoMode, setDemoMode] = useState(false);
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState<StudentTab>('overview');
  const [attFilter, setAttFilter] = useState<'ALL' | AttendanceStatus>('ALL');

  const [phoneInput, setPhoneInput] = useState('');
  const [callbackInput, setCallbackInput] = useState('');
  const [profileMsg, setProfileMsg] = useState('');

  useEffect(() => {
    if (!token && !demoMode) {
      setData(null);
      return;
    }
    let active = true;
    setLoading(true);
    setLoadError('');
    const fetcher = token ? api.getStudentMe(token) : api.getStudentDemo();
    fetcher
      .then((res) => {
        if (!active) return;
        setData(res);
        setPhoneInput(res.student.phone);
        setCallbackInput(res.student.preferredCallbackTime);
      })
      .catch((err: Error) => {
        if (!active) return;
        setLoadError(err.message || 'Could not load student dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, demoMode]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!admissionNumber.trim() || !password) {
      setAuthError('Enter both your admission number and password.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await api.loginStudent(admissionNumber.trim(), password);
      setDemoMode(false);
      onAuthChange(res.token);
      onNavigate('/student/dashboard');
    } catch (err) {
      setAuthError((err as Error).message || 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    if (!token) {
      setProfileMsg('Read-only preview mode: sign in with an enrolled account to save changes.');
      return;
    }
    try {
      const res = await api.updateStudentProfile(token, {
        phone: phoneInput,
        preferredCallbackTime: callbackInput,
      });
      setData((prev) => (prev ? { ...prev, student: res.student } : prev));
      setProfileMsg('Profile preferences updated.');
    } catch (err) {
      setProfileMsg((err as Error).message || 'Unable to update profile.');
    }
  };

  const attSummary = useMemo(
    () => computeAttendanceRate(data?.attendance || []),
    [data],
  );
  const testSummary = useMemo(
    () => computeTestSummary(data?.testResults || []),
    [data],
  );

  const visibleAttendance = useMemo(() => {
    const items = data?.attendance || [];
    return attFilter === 'ALL' ? items : items.filter((a) => a.status === attFilter);
  }, [data, attFilter]);

  if ((!token && !demoMode) || (initialView === 'login' && !token && !demoMode)) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F7F3FF] hero-grid-surface flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-2xl border border-[#E8E3EF] bg-white p-7 sm:p-8 shadow-xs">
          <div className="flex items-center gap-2.5 mb-5">
            <BrandMark className="h-7 w-7" />
            <span className="font-display text-base font-extrabold text-[#171321]">
              Student Portal
            </span>
          </div>

          <h1 className="font-display text-2xl font-bold text-[#171321]">Sign in to your account</h1>
          <p className="mt-1.5 text-sm text-[#6B6675]">
            Access your own attendance log, test results, assignments, and notices.
          </p>

          {authError && (
            <div role="alert" className="mt-4 rounded-lg border border-[#B42318]/30 bg-[#B42318]/5 px-3.5 py-2.5 text-sm text-[#B42318]">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label htmlFor="stu-adm" className="block text-sm font-medium text-[#171321] mb-1.5">
                Admission Number
              </label>
              <input
                id="stu-adm"
                type="text"
                value={admissionNumber}
                onChange={(e) => setAdmissionNumber(e.target.value)}
                placeholder="e.g. SAHAR-2026-001"
                className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm font-mono uppercase placeholder:normal-case focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
              />
            </div>

            <div>
              <label htmlFor="stu-pw" className="block text-sm font-medium text-[#171321] mb-1.5">
                Password
              </label>
              <input
                id="stu-pw"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
              />
            </div>

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-2.5 px-4 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {authBusy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E8E3EF] text-center">
            <p className="text-xs text-[#6B6675] mb-3">
              Want to explore the student dashboard before enrolling?
            </p>
            <button
              type="button"
              onClick={() => {
                setDemoMode(true);
                onNavigate('/student/dashboard');
              }}
              className="w-full py-2 px-4 rounded-lg border border-[#E8E3EF] text-sm font-semibold text-[#5420B8] hover:bg-[#F7F3FF] transition-colors cursor-pointer"
            >
              Open Read-Only Sample Preview
            </button>
          </div>
        </div>
      </div>
    );
  }

  const NAV_ITEMS: Array<{ id: StudentTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'results', label: 'Test Results', icon: FileSpreadsheet },
    { id: 'assignments', label: 'Assignments', icon: BookOpen },
    { id: 'notices', label: 'Notices', icon: Bell },
    { id: 'profile', label: 'Profile', icon: UserCircle },
  ];

  const signOut = () => {
    setDemoMode(false);
    onAuthChange(null);
    setData(null);
    onNavigate('/student/login');
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FAF8FE] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-60 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E8E3EF] p-4 flex flex-col">
        <div className="mb-4 px-2">
          <p className="text-xs font-medium text-[#5420B8]">Student Workspace</p>
          <p className="font-display text-sm font-bold text-[#171321] truncate mt-0.5">
            {data?.student.fullName || 'Loading...'}
          </p>
          <p className="font-mono text-[11px] text-[#6B6675] tabular-nums">
            {data?.student.admissionNumber || ''}
          </p>
        </div>

        <nav aria-label="Student portal navigation" className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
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
          onClick={signOut}
          className="mt-4 lg:mt-auto inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-[#6B6675] hover:text-[#B42318] hover:bg-[#B42318]/5 transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{demoMode ? 'Exit Preview' : 'Sign Out'}</span>
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8 max-w-6xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[#E8E3EF] mb-6">
          <div>
            <p className="text-xs text-[#6B6675]">
              Student Portal / <span className="text-[#171321] font-medium capitalize">{tab}</span>
            </p>
            <h1 className="font-display text-2xl font-bold text-[#171321] mt-1">
              {tab === 'overview' && 'Academic Overview'}
              {tab === 'attendance' && 'Attendance Log'}
              {tab === 'results' && 'Test Results'}
              {tab === 'assignments' && 'Assignments & DPPs'}
              {tab === 'notices' && 'Institute Notices'}
              {tab === 'profile' && 'Profile Preferences'}
            </h1>
          </div>
          {data?.isDemo && (
            <span className="text-xs font-medium text-[#5420B8]">
              Read-only illustrative preview
            </span>
          )}
        </div>

        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
            ))}
          </div>
        )}

        {loadError && (
          <div role="alert" className="rounded-xl border border-[#B42318]/30 bg-white p-5 text-sm text-[#B42318]">
            {loadError}
          </div>
        )}

        {!loading && data && tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                <p className="text-xs text-[#6B6675]">Attendance Rate</p>
                <p className="mt-1 font-display text-3xl font-bold text-[#171321] tabular-nums">
                  {attSummary.rate}%
                </p>
                <p className="mt-1 text-xs text-[#6B6675] tabular-nums">
                  {attSummary.presentCount + attSummary.lateCount} of {attSummary.total} classes
                </p>
              </div>
              <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                <p className="text-xs text-[#6B6675]">Latest Test Score</p>
                <p className="mt-1 font-display text-3xl font-bold text-[#171321] tabular-nums">
                  {testSummary.latestPercent}%
                </p>
                <p className="mt-1 text-xs text-[#6B6675] tabular-nums">
                  Average {testSummary.averagePercent}% · Best {testSummary.bestPercent}%
                </p>
              </div>
              <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                <p className="text-xs text-[#6B6675]">Pending Assignments</p>
                <p className="mt-1 font-display text-3xl font-bold text-[#171321] tabular-nums">
                  {data.assignments.filter((a) => a.status === 'pending').length}
                </p>
                <p className="mt-1 text-xs text-[#6B6675]">{data.student.batchName}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                <h2 className="font-display text-base font-bold text-[#171321] mb-4">
                  Score Progression
                </h2>
                {data.testResults.length === 0 ? (
                  <p className="text-sm text-[#6B6675]">No published test results yet.</p>
                ) : (
                  <div className="space-y-3">
                    {data.testResults.map((t) => {
                      const pct =
                        t.maximumMarks > 0
                          ? Math.min(100, Math.round((t.marksObtained / t.maximumMarks) * 100))
                          : 0;
                      return (
                        <div key={t.id}>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-medium text-[#171321] truncate pr-3">
                              {t.title}
                            </span>
                            <span className="font-mono text-[#5420B8] tabular-nums shrink-0">
                              {t.marksObtained}/{t.maximumMarks} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#F7F3FF] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#5420B8]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                <h2 className="font-display text-base font-bold text-[#171321] mb-4">
                  Recent Notices
                </h2>
                <div className="divide-y divide-[#E8E3EF]">
                  {data.notices.slice(0, 3).map((n) => (
                    <div key={n.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-sm font-semibold text-[#171321]">{n.title}</p>
                      <p className="mt-1 text-xs text-[#6B6675] line-clamp-2">{n.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {!loading && data && tab === 'attendance' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#6B6675] tabular-nums">
                Present: <strong className="text-[#171321]">{attSummary.presentCount}</strong> · Late:{' '}
                <strong className="text-[#171321]">{attSummary.lateCount}</strong> · Absent:{' '}
                <strong className="text-[#171321]">{attSummary.absentCount}</strong>
              </p>
              <FilterTabs
                ariaLabel="Filter attendance status"
                value={attFilter}
                onChange={setAttFilter}
                options={[
                  { value: 'ALL', label: 'All' },
                  { value: 'present', label: 'Present' },
                  { value: 'late', label: 'Late' },
                  { value: 'absent', label: 'Absent' },
                ]}
              />
            </div>

            <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E8E3EF] bg-[#FAF8FE] text-xs text-[#6B6675]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Subject</th>
                    <th className="px-4 py-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E3EF]">
                  {visibleAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-[#6B6675]">
                        No attendance records match this filter.
                      </td>
                    </tr>
                  ) : (
                    visibleAttendance.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[#FAF8FE]/60">
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#171321]">
                          {rec.classDate}
                        </td>
                        <td className="px-4 py-3 text-[#171321]">{rec.subject}</td>
                        <td className="px-4 py-3 text-right capitalize font-medium">
                          <span
                            className={
                              rec.status === 'present'
                                ? 'text-[#15803D]'
                                : rec.status === 'late'
                                  ? 'text-[#B45309]'
                                  : 'text-[#B42318]'
                            }
                          >
                            {rec.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && data && tab === 'results' && (
          <div className="space-y-4">
            {data.testResults.length === 0 ? (
              <div className="rounded-xl border border-[#E8E3EF] bg-white p-8 text-center text-sm text-[#6B6675]">
                No test scores have been published for your account yet.
              </div>
            ) : (
              data.testResults.map((t) => (
                <div key={t.id} className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs text-[#6B6675] tabular-nums">{t.testDate}</p>
                      <h2 className="font-display text-lg font-bold text-[#171321] mt-0.5">
                        {t.title}
                      </h2>
                    </div>
                    <p className="font-display text-2xl font-bold text-[#5420B8] tabular-nums">
                      {t.marksObtained} / {t.maximumMarks}
                    </p>
                  </div>
                  {Object.keys(t.breakdown).length > 0 && (
                    <div className="mt-4 pt-4 border-t border-[#E8E3EF] grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                      {Object.entries(t.breakdown).map(([sub, score]) => (
                        <div key={sub}>
                          <p className="text-xs text-[#6B6675]">{sub}</p>
                          <p className="font-mono font-semibold text-[#171321] tabular-nums">
                            {score.scored} / {score.max}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {t.remarks && (
                    <p className="mt-3 text-xs text-[#6B6675]">Faculty note: {t.remarks}</p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {!loading && data && tab === 'assignments' && (
          <div className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
            {data.assignments.map((a) => (
              <div key={a.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[#5420B8] font-medium">
                    {a.subject} · Due <span className="font-mono tabular-nums">{a.dueDate}</span>
                  </p>
                  <h2 className="mt-1 font-display text-base font-bold text-[#171321]">{a.title}</h2>
                  <p className="mt-1 text-sm text-[#6B6675]">{a.description}</p>
                </div>
                <span className="text-xs font-semibold capitalize text-[#171321] shrink-0">
                  {a.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {!loading && data && tab === 'notices' && (
          <div className="space-y-4">
            {data.notices.map((n) => (
              <article key={n.id} className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                <p className="font-mono text-xs text-[#6B6675] tabular-nums">
                  {n.publishedAt.slice(0, 10)} · {n.audience}
                </p>
                <h2 className="mt-1 font-display text-lg font-bold text-[#171321]">{n.title}</h2>
                <p className="mt-2 text-sm text-[#6B6675] leading-relaxed">{n.body}</p>
              </article>
            ))}
          </div>
        )}

        {!loading && data && tab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="max-w-lg rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm pb-4 border-b border-[#E8E3EF]">
              <div>
                <p className="text-xs text-[#6B6675]">Admission Number</p>
                <p className="font-mono font-semibold text-[#171321] mt-0.5 tabular-nums">
                  {data.student.admissionNumber}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#6B6675]">Program &amp; Class</p>
                <p className="font-semibold text-[#171321] mt-0.5">
                  {data.student.program} · {data.student.currentClass}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-sm font-medium text-[#171321] mb-1.5">
                Contact Mobile Number
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm tabular-nums focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
              />
            </div>

            <div>
              <label htmlFor="prof-cb" className="block text-sm font-medium text-[#171321] mb-1.5">
                Preferred Callback Time
              </label>
              <select
                id="prof-cb"
                value={callbackInput}
                onChange={(e) => setCallbackInput(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3.5 py-2.5 text-sm focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
              >
                <option value="Morning (10 AM – 1 PM)">Morning (10 AM – 1 PM)</option>
                <option value="Afternoon (1 PM – 4 PM)">Afternoon (1 PM – 4 PM)</option>
                <option value="Evening (4 PM – 7 PM)">Evening (4 PM – 7 PM)</option>
                <option value="Anytime (10 AM – 7 PM)">Anytime (10 AM – 7 PM)</option>
              </select>
            </div>

            {profileMsg && <p className="text-xs font-medium text-[#5420B8]">{profileMsg}</p>}

            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors cursor-pointer"
            >
              Save Preferences
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
