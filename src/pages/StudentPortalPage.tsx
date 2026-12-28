import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileCheck2,
  FolderOpen,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Search,
  User,
} from 'lucide-react';
import { ForcePasswordChangeCard } from '../components/portal/ForcePasswordChangeCard';
import { PortalLoginCard } from '../components/portal/PortalLoginCard';
import { StudentAssignmentsPanel } from '../components/portal/StudentAssignmentsPanel';
import { StudentAttendancePanel } from '../components/portal/StudentAttendancePanel';
import { StudentFeesPanel } from '../components/portal/StudentFeesPanel';
import { StudentMaterialsPanel } from '../components/portal/StudentMaterialsPanel';
import { StudentReportCardsPanel } from '../components/portal/StudentReportCardsPanel';
import { StudentTestsPanel } from '../components/portal/StudentTestsPanel';
import {
  DAY_SHORT_NAMES,
  formatTimeDisplay,
  getDayLabel,
  getDayShortLabel,
  getIsoWeekday,
  sortClassSessions,
} from '../lib/academicValidation';
import { portalApi, type LoginSuccessResponse } from '../lib/portalApi';
import type {
  ClassSessionRecord,
  ScopedNoticeRecord,
  StudentBatchSummary,
  StudentPortalOverview,
  StudentSubjectMentor,
} from '../lib/portalTypes';

type StudentSection =
  | 'overview'
  | 'classes'
  | 'attendance'
  | 'materials'
  | 'assignments'
  | 'tests'
  | 'results'
  | 'report-cards'
  | 'fees'
  | 'notices'
  | 'profile';

interface StudentPortalPageProps {
  currentPath: string;
  token: string | null;
  onAuthChange: (token: string | null) => void;
  onNavigate: (path: string) => void;
}

function getSectionFromPath(pathname: string): StudentSection {
  if (pathname === '/student/classes') return 'classes';
  if (pathname === '/student/attendance') return 'attendance';
  if (pathname === '/student/materials') return 'materials';
  if (pathname === '/student/assignments') return 'assignments';
  if (pathname === '/student/tests') return 'tests';
  if (pathname === '/student/results') return 'results';
  if (pathname === '/student/report-cards') return 'report-cards';
  if (pathname === '/student/fees') return 'fees';
  if (pathname === '/student/notices') return 'notices';
  if (pathname === '/student/profile') return 'profile';
  return 'overview';
}

function getPriorityTextClass(priority?: 'normal' | 'important' | 'urgent'): string {
  if (priority === 'urgent') return 'text-[#B42318] font-semibold';
  if (priority === 'important') return 'text-[#B45309] font-semibold';
  return 'text-[#5420B8] font-medium';
}

function getPriorityLabel(priority?: 'normal' | 'important' | 'urgent'): string {
  if (priority === 'urgent') return 'Urgent';
  if (priority === 'important') return 'Important';
  return 'General';
}

export function StudentPortalPage({
  currentPath,
  token,
  onAuthChange,
  onNavigate,
}: StudentPortalPageProps) {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(false);

  const [overview, setOverview] = useState<StudentPortalOverview | null>(null);
  const [classesData, setClassesData] = useState<{
    batches: StudentBatchSummary[];
    mentors: StudentSubjectMentor[];
    sessions: ClassSessionRecord[];
    todayWeekday: number;
    migrationPending?: boolean;
  } | null>(null);
  const [noticesList, setNoticesList] = useState<ScopedNoticeRecord[] | null>(null);

  const [loadingOverview, setLoadingOverview] = useState(false);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [loadingNotices, setLoadingNotices] = useState(false);
  const [error, setError] = useState('');

  // Timetable & notices interactive filters
  const [selectedDay, setSelectedDay] = useState<number | 'all'>('all');
  const [classSearch, setClassSearch] = useState('');
  const [noticeFilter, setNoticeFilter] = useState<'all' | 'batch' | 'institute'>('all');

  const section = getSectionFromPath(currentPath);

  const handleAuthError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      const e = err as Error & { status?: number; code?: string };
      if (e.code === 'PASSWORD_CHANGE_REQUIRED') {
        setMustChangePassword(true);
      } else if (e.status === 401 || e.status === 403) {
        setAuthenticated(false);
        onAuthChange(null);
        onNavigate('/student/login');
      } else {
        setError(e.message || fallbackMessage);
      }
    },
    [onAuthChange, onNavigate],
  );

  const loadOverview = useCallback(
    async (tok: string | null) => {
      setLoadingOverview(true);
      setError('');
      try {
        const data = await portalApi.student.getOverview(tok);
        setOverview(data);
      } catch (err) {
        handleAuthError(err, 'Unable to load student dashboard overview.');
      } finally {
        setLoadingOverview(false);
      }
    },
    [handleAuthError],
  );

  const loadClasses = useCallback(
    async (tok: string | null) => {
      setLoadingClasses(true);
      setError('');
      try {
        const data = await portalApi.student.getClasses(tok);
        setClassesData(data);
      } catch (err) {
        handleAuthError(err, 'Unable to load weekly classroom timetable.');
      } finally {
        setLoadingClasses(false);
      }
    },
    [handleAuthError],
  );

  const loadNotices = useCallback(
    async (tok: string | null) => {
      setLoadingNotices(true);
      setError('');
      try {
        const data = await portalApi.student.getNotices(tok);
        setNoticesList(data.notices);
      } catch (err) {
        handleAuthError(err, 'Unable to load student announcements.');
      } finally {
        setLoadingNotices(false);
      }
    },
    [handleAuthError],
  );

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const status = await portalApi.student.getStatus(token);
        if (!active) return;
        if (!status.authenticated && !token) {
          setAuthenticated(false);
          setChecking(false);
          return;
        }
        const session = await portalApi.student.getSession(token);
        if (!active) return;
        setAuthenticated(true);
        setEmail(session.email);
        setFullName(session.fullName);
        setMustChangePassword(session.mustChangePassword);
        setChecking(false);
        if (!session.mustChangePassword) {
          void loadOverview(token);
        }
        if (currentPath === '/student' || currentPath === '/student/login') {
          onNavigate('/student/dashboard');
        }
        return;
      } catch {
        if (!active) return;
        setAuthenticated(false);
        if (token) onAuthChange(null);
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
    // Run initial session probe once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!checking && !authenticated && currentPath !== '/student/login') {
      onNavigate('/student/login');
    }
  }, [checking, authenticated, currentPath, onNavigate]);

  // Fetch section-specific data when visiting routes directly
  useEffect(() => {
    if (!authenticated || mustChangePassword) return;
    if (section === 'classes' && !classesData && !loadingClasses) {
      void loadClasses(token);
    } else if (section === 'notices' && !noticesList && !loadingNotices) {
      void loadNotices(token);
    } else if ((section === 'overview' || section === 'profile') && !overview && !loadingOverview) {
      void loadOverview(token);
    }
  }, [
    authenticated,
    mustChangePassword,
    section,
    classesData,
    loadingClasses,
    noticesList,
    loadingNotices,
    overview,
    loadingOverview,
    loadClasses,
    loadNotices,
    loadOverview,
    token,
  ]);

  const handleLoginSuccess = (session: LoginSuccessResponse) => {
    setAuthenticated(true);
    setEmail(session.email);
    setFullName(session.fullName);
    setMustChangePassword(session.mustChangePassword);
    onAuthChange(session.token);
    if (!session.mustChangePassword) {
      void loadOverview(session.token);
    }
    onNavigate('/student/dashboard');
  };

  const handleLogout = async () => {
    try {
      await portalApi.student.logout(token);
    } catch {
      // Clear local session cleanly even if request fails
    }
    setAuthenticated(false);
    setOverview(null);
    setClassesData(null);
    setNoticesList(null);
    setMustChangePassword(false);
    onAuthChange(null);
    onNavigate('/student/login');
  };

  const handleRefresh = () => {
    if (section === 'classes') {
      void loadClasses(token);
    } else if (section === 'notices') {
      void loadNotices(token);
    } else {
      void loadOverview(token);
    }
  };

  const filteredSessions = useMemo(() => {
    const raw = sortClassSessions(classesData?.sessions || []);
    const q = classSearch.trim().toLowerCase();
    return raw.filter((s) => {
      if (selectedDay !== 'all' && s.dayOfWeek !== selectedDay) return false;
      if (!q) return true;
      return (
        s.subjectName.toLowerCase().includes(q) ||
        s.facultyName.toLowerCase().includes(q) ||
        s.batchName.toLowerCase().includes(q) ||
        s.roomName.toLowerCase().includes(q) ||
        s.topicNote.toLowerCase().includes(q)
      );
    });
  }, [classesData?.sessions, selectedDay, classSearch]);

  const resolvedNotices = noticesList ?? overview?.notices ?? [];

  const filteredNotices = useMemo(() => {
    return resolvedNotices.filter((n) => {
      if (noticeFilter === 'batch') return Boolean(n.batchId);
      if (noticeFilter === 'institute') return !n.batchId;
      return true;
    });
  }, [resolvedNotices, noticeFilter]);

  if (checking) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F7F3FF] hero-grid-surface flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-2xl border border-[#E8E3EF] bg-white p-8 space-y-3" aria-label="Checking student session">
          <div className="h-6 w-36 rounded bg-[#EDE5FF] animate-pulse" />
          <div className="h-4 w-56 rounded bg-[#EDE5FF]/70 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <PortalLoginCard
        role="student"
        onLoginSuccess={handleLoginSuccess}
        onNavigate={onNavigate}
      />
    );
  }

  if (mustChangePassword) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F7F3FF] hero-grid-surface flex items-center justify-center px-4 py-14">
        <ForcePasswordChangeCard
          role="student"
          token={token}
          email={email}
          forced
          onSuccess={(freshToken) => {
            onAuthChange(freshToken);
            setMustChangePassword(false);
            void loadOverview(freshToken);
          }}
          onLogout={() => void handleLogout()}
        />
      </div>
    );
  }

  const NAV_ITEMS: Array<{
    id: StudentSection;
    path: string;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'overview', path: '/student/dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'classes', path: '/student/classes', label: 'Classes & Timetable', icon: CalendarDays },
    { id: 'attendance', path: '/student/attendance', label: 'Attendance', icon: ClipboardCheck },
    { id: 'materials', path: '/student/materials', label: 'Study Materials', icon: FolderOpen },
    { id: 'assignments', path: '/student/assignments', label: 'Assignments', icon: FileCheck2 },
    { id: 'tests', path: '/student/tests', label: 'Online Tests & CBT', icon: ClipboardCheck },
    { id: 'results', path: '/student/results', label: 'Exam Results', icon: BookOpen },
    { id: 'report-cards', path: '/student/report-cards', label: 'Report Cards', icon: Award },
    { id: 'fees', path: '/student/fees', label: 'Fees & Receipts', icon: IndianRupee },
    { id: 'notices', path: '/student/notices', label: 'Announcements', icon: Bell },
    { id: 'profile', path: '/student/profile', label: 'Profile & Security', icon: User },
  ];

  const activeNav = NAV_ITEMS.find((i) => i.id === section) || NAV_ITEMS[0];
  const todayLabel = getDayLabel(classesData?.todayWeekday || getIsoWeekday());
  const isRefreshing = loadingOverview || loadingClasses || loadingNotices;
  const migrationPending = Boolean(overview?.migrationPending || classesData?.migrationPending);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FAF8FE] flex flex-col lg:flex-row">
      <aside className="lg:w-64 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E8E3EF] p-4 flex flex-col">
        <div className="mb-4 px-2">
          <p className="text-xs font-medium text-[#5420B8]">Student Portal</p>
          <p className="font-display text-sm font-bold text-[#171321] mt-0.5 truncate">
            {overview?.profile.fullName || fullName || 'SAHAR Student'}
          </p>
          <p className="text-xs text-[#6B6675] truncate mt-0.5">{email}</p>
        </div>

        <nav aria-label="Student portal navigation" className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {NAV_ITEMS.map(({ id, path, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(path)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
          onClick={() => void handleLogout()}
          className="mt-4 lg:mt-auto inline-flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-[#6B6675] hover:text-[#B42318] hover:bg-[#B42318]/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </aside>

      <main className="flex-1 min-w-0 p-5 sm:p-8 max-w-6xl">
        <div className="pb-5 border-b border-[#E8E3EF] mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[#6B6675]">
              Student Portal / <span className="text-[#171321] font-medium">{activeNav.label}</span>
            </p>
            <h1 className="font-display text-2xl font-bold text-[#171321] mt-1">
              {section === 'overview'
                ? `Welcome, ${overview?.profile.fullName || fullName || 'Student'}`
                : activeNav.label}
            </h1>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318] flex items-center justify-between gap-4"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={handleRefresh}
              className="text-xs font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {migrationPending && (
          <div className="mb-6 rounded-xl border border-[#E8E3EF] bg-white px-4 py-3 text-xs text-[#6B6675]">
            Timetable and batch schedule tables await database activation by the institute administrator. Your core student profile remains active below.
          </div>
        )}

        {section === 'overview' && (
          <>
            {loadingOverview && !overview ? (
              <div className="space-y-6" aria-label="Loading student workspace">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
                  ))}
                </div>
                <div className="h-48 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
              </div>
            ) : overview ? (
              <div className="space-y-6">
                {/* 4-column KPI strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                    <p className="text-xs text-[#6B6675]">Program &amp; Class</p>
                    <p className="mt-1 font-display text-lg font-bold text-[#171321] truncate">
                      {overview.student.program}
                      {overview.student.currentClass ? ` · ${overview.student.currentClass}` : ''}
                    </p>
                    <p className="mt-1 text-xs font-mono text-[#6B6675] tabular-nums truncate">
                      {overview.student.admissionNumber}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                    <p className="text-xs text-[#6B6675]">Enrolled Batches</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                      {overview.batches.length}
                    </p>
                    <p className="mt-1 text-xs text-[#6B6675] truncate">
                      {overview.student.batchName || 'Pending batch assignment'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                    <p className="text-xs text-[#6B6675]">Classes Today</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                      {overview.todaySessions.length}
                    </p>
                    <p className="mt-1 text-xs text-[#6B6675]">{todayLabel}</p>
                  </div>

                  <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                    <p className="text-xs text-[#6B6675]">Attendance Rate</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                      {overview.attendanceSummary?.percentage === null ||
                      overview.attendanceSummary?.percentage === undefined
                        ? 'Not Marked'
                        : `${overview.attendanceSummary.percentage}%`}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('/student/attendance')}
                      className="mt-1 text-xs font-semibold text-[#5420B8] hover:underline cursor-pointer"
                    >
                      {overview.attendanceSummary?.total
                        ? `${overview.attendanceSummary.total} sessions recorded`
                        : 'View attendance log'}
                    </button>
                  </div>
                </div>

                {/* Today's schedule */}
                <section className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#171321]">
                        Today&apos;s Classroom Schedule
                      </h2>
                      <p className="text-xs text-[#6B6675] mt-0.5">
                        {todayLabel} offline sessions across your enrolled batches
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/student/classes')}
                      className="text-xs font-semibold text-[#5420B8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open Weekly Timetable
                    </button>
                  </div>

                  {overview.todaySessions.length === 0 ? (
                    <div className="py-6 border-t border-[#E8E3EF] flex flex-wrap items-center justify-between gap-4">
                      <p className="text-sm text-[#6B6675]">
                        No classes are scheduled for {todayLabel}. Review your full weekly timetable for upcoming sessions.
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate('/student/classes')}
                        className="px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        View Weekly Timetable
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E8E3EF] border-t border-[#E8E3EF]">
                      {overview.todaySessions.map((sess) => (
                        <div
                          key={sess.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#171321] truncate">
                              {sess.subjectName}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
                              <span>{sess.batchName}</span>
                              <span aria-hidden="true">·</span>
                              <span>{sess.facultyName}</span>
                              <span aria-hidden="true">·</span>
                              <span>{sess.roomName}</span>
                              {sess.topicNote && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{sess.topicNote}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="font-mono text-xs font-semibold text-[#171321] tabular-nums whitespace-nowrap shrink-0">
                            {formatTimeDisplay(sess.startTime)} – {formatTimeDisplay(sess.endTime)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Batches + Subject Mentors */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <section className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                    <h2 className="font-display text-base font-bold text-[#171321] mb-3">
                      My Enrolled Batches
                    </h2>
                    {overview.batches.length === 0 ? (
                      <p className="text-sm text-[#6B6675]">
                        No active batch enrollments assigned yet. Contact institute administration for batch placement.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E8E3EF]">
                        {overview.batches.map((b) => (
                          <div key={b.id} className="py-3 first:pt-0 last:pb-0">
                            <div className="flex items-baseline justify-between gap-3">
                              <p className="text-sm font-semibold text-[#171321]">{b.name}</p>
                              {b.batchCode && (
                                <span className="font-mono text-xs text-[#6B6675] tabular-nums whitespace-nowrap">
                                  {b.batchCode}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
                              <span>{b.courseName || b.program}</span>
                              {b.sessionName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{b.sessionName}</span>
                                </>
                              )}
                              {b.roomDefault && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{b.roomDefault}</span>
                                </>
                              )}
                              {b.schedule && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{b.schedule}</span>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                    <h2 className="font-display text-base font-bold text-[#171321] mb-3">
                      Subject Faculty Mentors
                    </h2>
                    {overview.mentors.length === 0 ? (
                      <p className="text-sm text-[#6B6675]">
                        Subject mentor assignments will appear once linked to your batch.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E8E3EF]">
                        {overview.mentors.map((m, idx) => (
                          <div
                            key={`${m.batchName}-${m.subjectId}-${m.facultyId}-${idx}`}
                            className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#171321] truncate">
                                {m.subjectName}
                              </p>
                              <p className="text-xs text-[#6B6675] truncate mt-0.5">
                                {m.facultyName}
                                {m.designation ? ` · ${m.designation}` : ''}
                              </p>
                            </div>
                            <span className="text-xs text-[#6B6675] whitespace-nowrap shrink-0">
                              {m.batchName}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>

                {/* Recent Announcements Preview */}
                <section className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <h2 className="font-display text-base font-bold text-[#171321]">
                      Recent Announcements
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('/student/notices')}
                      className="text-xs font-semibold text-[#5420B8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View All Notices
                    </button>
                  </div>
                  {overview.notices.length === 0 ? (
                    <p className="text-sm text-[#6B6675]">No published notices at this time.</p>
                  ) : (
                    <div className="divide-y divide-[#E8E3EF]">
                      {overview.notices.slice(0, 4).map((n) => (
                        <div key={n.id} className="py-3.5 last:pb-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="text-sm font-semibold text-[#171321]">{n.title}</p>
                            <div className="flex items-center gap-2 text-xs text-[#6B6675] whitespace-nowrap">
                              <span className={getPriorityTextClass(n.priority)}>
                                {getPriorityLabel(n.priority)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{n.batchName || 'Institute'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{n.publishedAt.slice(0, 10)}</span>
                            </div>
                          </div>
                          <p className="text-xs text-[#6B6675] mt-1 leading-relaxed">{n.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            ) : null}
          </>
        )}

        {section === 'classes' && (
          <div className="space-y-6">
            {loadingClasses && !classesData ? (
              <div className="space-y-4" aria-label="Loading weekly timetable">
                <div className="h-12 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
                <div className="h-64 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
              </div>
            ) : classesData ? (
              <>
                {/* Enrolled Batch strip */}
                {classesData.batches.length > 0 && (
                  <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                    <p className="text-xs text-[#6B6675] mb-2">Active Enrolled Batches</p>
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                      {classesData.batches.map((b) => (
                        <div key={b.id} className="flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-[#5420B8] shrink-0" aria-hidden="true" />
                          <span className="font-semibold text-[#171321]">{b.name}</span>
                          {b.roomDefault && (
                            <span className="text-xs text-[#6B6675]">({b.roomDefault})</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Day Filter Bar & Search */}
                <div className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div
                      role="tablist"
                      aria-label="Filter timetable by weekday"
                      className="flex flex-wrap items-center gap-1 p-1 bg-[#FAF8FE] border border-[#E8E3EF] rounded-lg"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedDay === 'all'}
                        onClick={() => setSelectedDay('all')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selectedDay === 'all'
                            ? 'bg-white text-[#5420B8] border border-[#E8E3EF]'
                            : 'text-[#6B6675] hover:text-[#171321]'
                        }`}
                      >
                        All Days
                      </button>
                      {[1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
                        const active = selectedDay === dayNum;
                        return (
                          <button
                            key={dayNum}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setSelectedDay(dayNum)}
                            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              active
                                ? 'bg-white text-[#5420B8] border border-[#E8E3EF]'
                                : 'text-[#6B6675] hover:text-[#171321]'
                            }`}
                          >
                            {DAY_SHORT_NAMES[dayNum]}
                            {classesData.todayWeekday === dayNum ? ' · Today' : ''}
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-full md:w-64">
                      <Search
                        className="h-4 w-4 text-[#6B6675] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={classSearch}
                        onChange={(e) => setClassSearch(e.target.value)}
                        placeholder="Filter subject, faculty, room..."
                        aria-label="Filter timetable sessions"
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E8E3EF] bg-white text-[#171321] placeholder:text-[#6B6675] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/30 focus:border-[#5420B8]"
                      />
                    </div>
                  </div>

                  {filteredSessions.length === 0 ? (
                    <div className="py-10 text-center space-y-2 border-t border-[#E8E3EF]">
                      <p className="text-sm font-medium text-[#171321]">
                        No classes match the selected day or filter
                      </p>
                      <p className="text-xs text-[#6B6675]">
                        {classesData.sessions.length === 0
                          ? 'Your classroom timetable has not been published yet.'
                          : 'Switch to All Days or clear the search filter to see your weekly sessions.'}
                      </p>
                      {(selectedDay !== 'all' || classSearch) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDay('all');
                            setClassSearch('');
                          }}
                          className="mt-2 px-3.5 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
                        >
                          Show All Days
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="overflow-x-auto border-t border-[#E8E3EF]">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                            <th className="py-3 pr-4 font-medium">Day</th>
                            <th className="py-3 px-4 font-medium">Time</th>
                            <th className="py-3 px-4 font-medium">Subject</th>
                            <th className="py-3 px-4 font-medium">Batch</th>
                            <th className="py-3 px-4 font-medium">Faculty</th>
                            <th className="py-3 pl-4 font-medium">Classroom</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8E3EF]">
                          {filteredSessions.map((sess) => (
                            <tr key={sess.id} className="hover:bg-[#FAF8FE]/70 transition-colors">
                              <td className="py-3 pr-4 whitespace-nowrap font-medium text-[#171321]">
                                {getDayShortLabel(sess.dayOfWeek)}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-[#171321] tabular-nums">
                                {formatTimeDisplay(sess.startTime)} – {formatTimeDisplay(sess.endTime)}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-semibold text-[#171321]">{sess.subjectName}</p>
                                {sess.topicNote && (
                                  <p className="text-xs text-[#6B6675] mt-0.5">{sess.topicNote}</p>
                                )}
                              </td>
                              <td className="py-3 px-4 text-[#6B6675] whitespace-nowrap">
                                {sess.batchName}
                              </td>
                              <td className="py-3 px-4 text-[#171321] whitespace-nowrap">
                                {sess.facultyName}
                              </td>
                              <td className="py-3 pl-4 text-[#6B6675] whitespace-nowrap">
                                {sess.roomName}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Subject Mentors Breakdown */}
                <section className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                  <h2 className="font-display text-base font-bold text-[#171321] mb-3">
                    Subject Mentors
                  </h2>
                  {classesData.mentors.length === 0 ? (
                    <p className="text-sm text-[#6B6675]">No faculty subject assignments listed yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E8E3EF]">
                      {classesData.mentors.map((m, idx) => (
                        <div
                          key={`${m.subjectId}-${m.facultyId}-${idx}`}
                          className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-sm"
                        >
                          <div>
                            <span className="font-semibold text-[#171321]">{m.subjectName}</span>
                            <span className="mx-2 text-[#6B6675]" aria-hidden="true">·</span>
                            <span className="text-[#171321]">{m.facultyName}</span>
                            {m.designation && (
                              <span className="text-xs text-[#6B6675]"> ({m.designation})</span>
                            )}
                          </div>
                          <span className="text-xs text-[#6B6675]">{m.batchName}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            ) : null}
          </div>
        )}

        {section === 'attendance' && (
          <StudentAttendancePanel
            token={token}
            onAuthError={handleAuthError}
            onNavigate={onNavigate}
          />
        )}

        {section === 'materials' && (
          <StudentMaterialsPanel token={token} onAuthError={handleAuthError} />
        )}

        {section === 'assignments' && (
          <StudentAssignmentsPanel token={token} onAuthError={handleAuthError} />
        )}

        {(section === 'tests' || section === 'results') && (
          <StudentTestsPanel
            mode={section === 'results' ? 'results' : 'tests'}
            token={token}
            onAuthError={handleAuthError}
          />
        )}

        {section === 'report-cards' && (
          <StudentReportCardsPanel token={token} onAuthError={handleAuthError} />
        )}

        {section === 'fees' && (
          <StudentFeesPanel token={token} onAuthError={handleAuthError} />
        )}

        {section === 'notices' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter notices by scope"
                className="inline-flex items-center gap-1 p-1 bg-white border border-[#E8E3EF] rounded-lg"
              >
                {[
                  { id: 'all' as const, label: 'All Notices' },
                  { id: 'batch' as const, label: 'My Batch Notices' },
                  { id: 'institute' as const, label: 'Institute-Wide' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={noticeFilter === opt.id}
                    onClick={() => setNoticeFilter(opt.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      noticeFilter === opt.id
                        ? 'bg-[#F7F3FF] text-[#5420B8]'
                        : 'text-[#6B6675] hover:text-[#171321]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#6B6675] tabular-nums">
                Showing {filteredNotices.length} notice{filteredNotices.length === 1 ? '' : 's'}
              </p>
            </div>

            {loadingNotices && !noticesList ? (
              <div className="space-y-3" aria-label="Loading announcements">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
                {filteredNotices.length === 0 ? (
                  <p className="p-6 text-sm text-[#6B6675]">
                    No announcements match this filter right now.
                  </p>
                ) : (
                  filteredNotices.map((n) => (
                    <article key={n.id} className="p-5">
                      <div className="flex flex-wrap items-baseline justify-between gap-3">
                        <h2 className="font-display text-sm font-bold text-[#171321]">{n.title}</h2>
                        <div className="flex items-center gap-2 text-xs text-[#6B6675] whitespace-nowrap">
                          <span className={getPriorityTextClass(n.priority)}>
                            {getPriorityLabel(n.priority)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{n.batchName || 'Institute-Wide'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{n.publishedAt.slice(0, 10)}</span>
                        </div>
                      </div>
                      <p className="mt-1.5 text-sm text-[#6B6675] leading-relaxed">{n.body}</p>
                    </article>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {section === 'profile' && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            {overview && (
              <div className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-[#171321]">
                  Student Academic Profile
                </h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-[#6B6675]">Full Name</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">{overview.profile.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Email Address</dt>
                    <dd className="font-medium text-[#171321] mt-0.5 break-all">{overview.profile.email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Registration ID</dt>
                    <dd className="font-mono text-[#171321] tabular-nums mt-0.5">
                      {overview.student.admissionNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Course &amp; Program</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">
                      {overview.student.courseName || overview.student.program}
                      {overview.student.currentClass ? ` · ${overview.student.currentClass}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Primary Batch</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">
                      {overview.student.batchName || 'Pending batch assignment'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Academic Session</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">
                      {overview.student.sessionName || 'Current Session'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Guardian Name</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">
                      {overview.student.guardianName || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Admission Date</dt>
                    <dd className="font-mono text-[#171321] tabular-nums mt-0.5">
                      {overview.student.admissionDate || '—'}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            <ForcePasswordChangeCard
              role="student"
              token={token}
              email={email}
              forced={false}
              onSuccess={(freshToken) => onAuthChange(freshToken)}
            />
          </div>
        )}
      </main>
    </div>
  );
}
