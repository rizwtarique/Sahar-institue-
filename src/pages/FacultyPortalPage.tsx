import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  FileCheck2,
  FolderOpen,
  Layers,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Search,
  User,
  Users,
} from 'lucide-react';
import { FacultyAssignmentsPanel } from '../components/portal/FacultyAssignmentsPanel';
import { FacultyAttendancePanel } from '../components/portal/FacultyAttendancePanel';
import { FacultyMaterialsPanel } from '../components/portal/FacultyMaterialsPanel';
import { FacultyTestsPanel } from '../components/portal/FacultyTestsPanel';
import { ForcePasswordChangeCard } from '../components/portal/ForcePasswordChangeCard';
import { PortalLoginCard } from '../components/portal/PortalLoginCard';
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
  FacultyBatchSummary,
  FacultyPortalOverview,
  FacultyStudentRosterRow,
  ScopedNoticeRecord,
} from '../lib/portalTypes';

type FacultySection =
  | 'overview'
  | 'batches'
  | 'students'
  | 'timetable'
  | 'attendance'
  | 'materials'
  | 'assignments'
  | 'evaluation'
  | 'tests'
  | 'results'
  | 'notices'
  | 'profile';

interface FacultyPortalPageProps {
  currentPath: string;
  token: string | null;
  onAuthChange: (token: string | null) => void;
  onNavigate: (path: string) => void;
}

function getSectionFromPath(pathname: string): FacultySection {
  if (pathname === '/faculty/batches') return 'batches';
  if (pathname === '/faculty/students') return 'students';
  if (pathname === '/faculty/timetable') return 'timetable';
  if (pathname === '/faculty/attendance') return 'attendance';
  if (pathname === '/faculty/materials') return 'materials';
  if (pathname === '/faculty/assignments') return 'assignments';
  if (pathname === '/faculty/evaluation') return 'evaluation';
  if (pathname === '/faculty/tests') return 'tests';
  if (pathname === '/faculty/results') return 'results';
  if (pathname === '/faculty/notices') return 'notices';
  if (pathname === '/faculty/profile') return 'profile';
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

export function FacultyPortalPage({
  currentPath,
  token,
  onAuthChange,
  onNavigate,
}: FacultyPortalPageProps) {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(false);

  const [overview, setOverview] = useState<FacultyPortalOverview | null>(null);
  const [batchesList, setBatchesList] = useState<FacultyBatchSummary[] | null>(null);
  const [rosterData, setRosterData] = useState<{
    batches: FacultyBatchSummary[];
    students: FacultyStudentRosterRow[];
    migrationPending?: boolean;
  } | null>(null);
  const [timetableData, setTimetableData] = useState<{
    sessions: ClassSessionRecord[];
    todayWeekday: number;
    migrationPending?: boolean;
  } | null>(null);
  const [noticesList, setNoticesList] = useState<ScopedNoticeRecord[] | null>(null);

  const [loadingOverview, setLoadingOverview] = useState(false);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [loadingTimetable, setLoadingTimetable] = useState(false);
  const [loadingNotices, setLoadingNotices] = useState(false);
  const [error, setError] = useState('');

  // Interactive filters
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedDay, setSelectedDay] = useState<number | 'all'>('all');
  const [timetableBatchId, setTimetableBatchId] = useState<string>('all');
  const [attendanceSessionId, setAttendanceSessionId] = useState<string>('');
  const [noticeFilter, setNoticeFilter] = useState<'all' | 'batch' | 'general'>('all');

  const section = getSectionFromPath(currentPath);

  const handleAuthError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      const e = err as Error & { status?: number; code?: string };
      if (e.code === 'PASSWORD_CHANGE_REQUIRED') {
        setMustChangePassword(true);
      } else if (e.status === 401 || e.status === 403) {
        if (e.status === 403 && section === 'students' && selectedBatchId) {
          setError(e.message || 'Access denied for unassigned batch.');
          return;
        }
        setAuthenticated(false);
        onAuthChange(null);
        onNavigate('/faculty/login');
      } else {
        setError(e.message || fallbackMessage);
      }
    },
    [onAuthChange, onNavigate, section, selectedBatchId],
  );

  const loadOverview = useCallback(
    async (tok: string | null) => {
      setLoadingOverview(true);
      setError('');
      try {
        const data = await portalApi.faculty.getOverview(tok);
        setOverview(data);
      } catch (err) {
        handleAuthError(err, 'Unable to load faculty workspace overview.');
      } finally {
        setLoadingOverview(false);
      }
    },
    [handleAuthError],
  );

  const loadBatches = useCallback(
    async (tok: string | null) => {
      setLoadingBatches(true);
      setError('');
      try {
        const data = await portalApi.faculty.getBatches(tok);
        setBatchesList(data.batches);
      } catch (err) {
        handleAuthError(err, 'Unable to load assigned batches.');
      } finally {
        setLoadingBatches(false);
      }
    },
    [handleAuthError],
  );

  const loadStudents = useCallback(
    async (tok: string | null, batchId?: string) => {
      setLoadingRoster(true);
      setError('');
      try {
        const data = await portalApi.faculty.getStudents(tok, batchId || undefined);
        setRosterData(data);
      } catch (err) {
        handleAuthError(err, 'Unable to load student roster.');
      } finally {
        setLoadingRoster(false);
      }
    },
    [handleAuthError],
  );

  const loadTimetable = useCallback(
    async (tok: string | null) => {
      setLoadingTimetable(true);
      setError('');
      try {
        const data = await portalApi.faculty.getTimetable(tok);
        setTimetableData(data);
      } catch (err) {
        handleAuthError(err, 'Unable to load teaching timetable.');
      } finally {
        setLoadingTimetable(false);
      }
    },
    [handleAuthError],
  );

  const loadNotices = useCallback(
    async (tok: string | null) => {
      setLoadingNotices(true);
      setError('');
      try {
        const data = await portalApi.faculty.getNotices(tok);
        setNoticesList(data.notices);
      } catch (err) {
        handleAuthError(err, 'Unable to load announcements.');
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
        const status = await portalApi.faculty.getStatus(token);
        if (!active) return;
        if (!status.authenticated && !token) {
          setAuthenticated(false);
          setChecking(false);
          return;
        }
        const session = await portalApi.faculty.getSession(token);
        if (!active) return;
        setAuthenticated(true);
        setEmail(session.email);
        setFullName(session.fullName);
        setMustChangePassword(session.mustChangePassword);
        setChecking(false);
        if (!session.mustChangePassword) {
          void loadOverview(token);
        }
        if (currentPath === '/faculty/login') {
          onNavigate('/faculty/dashboard');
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
    // Initial session probe once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!checking && !authenticated && currentPath !== '/faculty/login') {
      onNavigate('/faculty/login');
    }
  }, [checking, authenticated, currentPath, onNavigate]);

  // Load route-specific resource when navigating directly or clicking tabs
  useEffect(() => {
    if (!authenticated || mustChangePassword) return;
    if (section === 'batches' && !batchesList && !loadingBatches) {
      void loadBatches(token);
    } else if (section === 'students' && !rosterData && !loadingRoster) {
      void loadStudents(token, selectedBatchId || undefined);
    } else if (section === 'timetable' && !timetableData && !loadingTimetable) {
      void loadTimetable(token);
    } else if (section === 'notices' && !noticesList && !loadingNotices) {
      void loadNotices(token);
    } else if ((section === 'overview' || section === 'profile') && !overview && !loadingOverview) {
      void loadOverview(token);
    }
  }, [
    authenticated,
    mustChangePassword,
    section,
    batchesList,
    loadingBatches,
    rosterData,
    loadingRoster,
    selectedBatchId,
    timetableData,
    loadingTimetable,
    noticesList,
    loadingNotices,
    overview,
    loadingOverview,
    loadBatches,
    loadStudents,
    loadTimetable,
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
    onNavigate('/faculty/dashboard');
  };

  const handleLogout = async () => {
    try {
      await portalApi.faculty.logout(token);
    } catch {
      // Clear local session state cleanly
    }
    setAuthenticated(false);
    setOverview(null);
    setBatchesList(null);
    setRosterData(null);
    setTimetableData(null);
    setNoticesList(null);
    setMustChangePassword(false);
    onAuthChange(null);
    onNavigate('/faculty/login');
  };

  const handleRefresh = () => {
    if (section === 'batches') {
      void loadBatches(token);
    } else if (section === 'students') {
      void loadStudents(token, selectedBatchId || undefined);
    } else if (section === 'timetable') {
      void loadTimetable(token);
    } else if (section === 'notices') {
      void loadNotices(token);
    } else {
      void loadOverview(token);
    }
  };

  const openBatchRoster = (batchId: string) => {
    setSelectedBatchId(batchId);
    onNavigate('/faculty/students');
    void loadStudents(token, batchId || undefined);
  };

  const openSessionAttendance = (sessId: string) => {
    setAttendanceSessionId(sessId);
    onNavigate('/faculty/attendance');
  };

  const filteredStudents = useMemo(() => {
    const list = rosterData?.students || [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        s.batchName.toLowerCase().includes(q) ||
        s.program.toLowerCase().includes(q),
    );
  }, [rosterData?.students, studentSearch]);

  const filteredSessions = useMemo(() => {
    const list = sortClassSessions(timetableData?.sessions || []);
    return list.filter((s) => {
      if (selectedDay !== 'all' && s.dayOfWeek !== selectedDay) return false;
      if (timetableBatchId !== 'all' && s.batchId !== timetableBatchId) return false;
      return true;
    });
  }, [timetableData?.sessions, selectedDay, timetableBatchId]);

  const resolvedNotices = noticesList ?? overview?.notices ?? [];
  const filteredNotices = useMemo(() => {
    return resolvedNotices.filter((n) => {
      if (noticeFilter === 'batch') return Boolean(n.batchId);
      if (noticeFilter === 'general') return !n.batchId;
      return true;
    });
  }, [resolvedNotices, noticeFilter]);

  if (checking) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F7F3FF] hero-grid-surface flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-2xl border border-[#E8E3EF] bg-white p-8 space-y-3" aria-label="Checking faculty session">
          <div className="h-6 w-36 rounded bg-[#EDE5FF] animate-pulse" />
          <div className="h-4 w-56 rounded bg-[#EDE5FF]/70 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <PortalLoginCard
        role="faculty"
        onLoginSuccess={handleLoginSuccess}
        onNavigate={onNavigate}
      />
    );
  }

  if (mustChangePassword) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F7F3FF] hero-grid-surface flex items-center justify-center px-4 py-14">
        <ForcePasswordChangeCard
          role="faculty"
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
    id: FacultySection;
    path: string;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'overview', path: '/faculty/dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'batches', path: '/faculty/batches', label: 'Assigned Batches', icon: Layers },
    { id: 'students', path: '/faculty/students', label: 'Student Roster', icon: Users },
    { id: 'timetable', path: '/faculty/timetable', label: 'Teaching Timetable', icon: CalendarDays },
    { id: 'attendance', path: '/faculty/attendance', label: 'Mark Attendance', icon: ClipboardCheck },
    { id: 'materials', path: '/faculty/materials', label: 'Study Materials', icon: FolderOpen },
    { id: 'assignments', path: '/faculty/assignments', label: 'Assignments', icon: FileCheck2 },
    { id: 'evaluation', path: '/faculty/evaluation', label: 'Evaluate Submissions', icon: CheckSquare },
    { id: 'tests', path: '/faculty/tests', label: 'Online CBT & Tests', icon: ClipboardCheck },
    { id: 'results', path: '/faculty/results', label: 'Enter Exam Marks', icon: FileCheck2 },
    { id: 'notices', path: '/faculty/notices', label: 'Announcements', icon: Bell },
    { id: 'profile', path: '/faculty/profile', label: 'Profile & Security', icon: User },
  ];

  const activeNav = NAV_ITEMS.find((i) => i.id === section) || NAV_ITEMS[0];
  const todayLabel = getDayLabel(timetableData?.todayWeekday || getIsoWeekday());
  const isRefreshing =
    loadingOverview || loadingBatches || loadingRoster || loadingTimetable || loadingNotices;
  const migrationPending = Boolean(
    overview?.migrationPending || rosterData?.migrationPending || timetableData?.migrationPending,
  );
  const availableBatches = batchesList ?? overview?.assignedBatches ?? rosterData?.batches ?? [];

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FAF8FE] flex flex-col lg:flex-row">
      <aside className="lg:w-64 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E8E3EF] p-4 flex flex-col">
        <div className="mb-4 px-2">
          <p className="text-xs font-medium text-[#5420B8]">Faculty Portal</p>
          <p className="font-display text-sm font-bold text-[#171321] mt-0.5 truncate">
            {overview?.faculty?.displayName || fullName || 'SAHAR Faculty'}
          </p>
          <p className="text-xs text-[#6B6675] truncate mt-0.5">{email}</p>
        </div>

        <nav aria-label="Faculty portal navigation" className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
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
              Faculty Portal / <span className="text-[#171321] font-medium">{activeNav.label}</span>
            </p>
            <h1 className="font-display text-2xl font-bold text-[#171321] mt-1">
              {section === 'overview'
                ? `Welcome, ${overview?.faculty?.displayName || fullName || 'Faculty'}`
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
            Academic batch and timetable tables await database activation by the institute administrator. Your faculty identity profile remains active.
          </div>
        )}

        {section === 'overview' && (
          <>
            {loadingOverview && !overview ? (
              <div className="space-y-6" aria-label="Loading faculty workspace">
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
                    <p className="text-xs text-[#6B6675]">Assigned Batches</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                      {overview.assignedBatches.length}
                    </p>
                    <p className="mt-1 text-xs text-[#6B6675] truncate">
                      {overview.faculty?.subject || 'Assigned Subject'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                    <p className="text-xs text-[#6B6675]">Assigned Students</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                      {overview.assignedStudentsCount}
                    </p>
                    <p className="mt-1 text-xs text-[#6B6675]">Across assigned batches</p>
                  </div>

                  <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                    <p className="text-xs text-[#6B6675]">Classes Today</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                      {overview.todaySessions.length}
                    </p>
                    <p className="mt-1 text-xs text-[#6B6675]">{todayLabel}</p>
                  </div>

                  <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                    <p className="text-xs text-[#6B6675]">Weekly Sessions</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                      {overview.weeklyClassesCount}
                    </p>
                    <p className="mt-1 font-mono text-xs text-[#6B6675] tabular-nums truncate">
                      {overview.faculty?.facultyCode || 'FACULTY'}
                    </p>
                  </div>
                </div>

                {/* Today's teaching schedule */}
                <section className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#171321]">
                        Today&apos;s Teaching Schedule
                      </h2>
                      <p className="text-xs text-[#6B6675] mt-0.5">
                        {todayLabel} physical classroom slots assigned to you
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/faculty/timetable')}
                      className="text-xs font-semibold text-[#5420B8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View Full Timetable
                    </button>
                  </div>

                  {overview.todaySessions.length === 0 ? (
                    <div className="py-6 border-t border-[#E8E3EF] flex flex-wrap items-center justify-between gap-4">
                      <p className="text-sm text-[#6B6675]">
                        No classes scheduled for {todayLabel}. Check your weekly timetable for upcoming sessions.
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate('/faculty/timetable')}
                        className="px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Open Teaching Timetable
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
                              <span>{sess.roomName}</span>
                              {sess.topicNote && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{sess.topicNote}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <div className="font-mono text-xs font-semibold text-[#171321] tabular-nums whitespace-nowrap">
                              {formatTimeDisplay(sess.startTime)} – {formatTimeDisplay(sess.endTime)}
                            </div>
                            <button
                              type="button"
                              onClick={() => openSessionAttendance(sess.id)}
                              className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Mark Attendance
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Assigned Batches Overview */}
                <section className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2 className="font-display text-base font-bold text-[#171321]">
                      Assigned Batches
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('/faculty/batches')}
                      className="text-xs font-semibold text-[#5420B8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View All Batches
                    </button>
                  </div>

                  {overview.assignedBatches.length === 0 ? (
                    <p className="text-sm text-[#6B6675]">
                      No batches have been assigned to your faculty profile yet. Contact Admin to assign your subject batches.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E8E3EF] border-t border-[#E8E3EF]">
                      {overview.assignedBatches.map((b) => (
                        <div
                          key={b.batchId}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#171321] truncate">
                              {b.batchName}
                              {b.batchCode ? (
                                <span className="ml-2 font-mono text-xs font-normal text-[#6B6675] tabular-nums">
                                  {b.batchCode}
                                </span>
                              ) : null}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
                              <span>{b.courseName || b.program}</span>
                              {b.subjects.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{b.subjects.map((s) => s.name).join(', ')}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {b.studentCount} student{b.studentCount === 1 ? '' : 's'}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => openBatchRoster(b.batchId)}
                            className="px-3.5 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                          >
                            View Students
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Announcements preview */}
                <section className="rounded-xl border border-[#E8E3EF] bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <h2 className="font-display text-base font-bold text-[#171321]">
                      Recent Faculty &amp; Batch Notices
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('/faculty/notices')}
                      className="text-xs font-semibold text-[#5420B8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View All Notices
                    </button>
                  </div>
                  {overview.notices.length === 0 ? (
                    <p className="text-sm text-[#6B6675]">No announcements available right now.</p>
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

        {section === 'batches' && (
          <>
            {loadingBatches && !batchesList ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Loading assigned batches">
                {[1, 2].map((n) => (
                  <div key={n} className="h-36 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
                ))}
              </div>
            ) : (batchesList || []).length === 0 ? (
              <div className="rounded-xl border border-[#E8E3EF] bg-white p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-[#171321]">No Assigned Batches</p>
                <p className="text-xs text-[#6B6675] max-w-md mx-auto">
                  Batches will appear here once an administrator assigns your faculty profile to one or more batches and subjects.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(batchesList || []).map((b) => (
                  <div
                    key={b.batchId}
                    className="rounded-xl border border-[#E8E3EF] bg-white p-6 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="font-display text-base font-bold text-[#171321]">
                          {b.batchName}
                        </h2>
                        {b.batchCode && (
                          <span className="font-mono text-xs text-[#6B6675] tabular-nums">
                            {b.batchCode}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6B6675] mt-1">
                        {b.courseName || b.program}
                        {b.sessionName ? ` · ${b.sessionName}` : ''}
                      </p>

                      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <dt className="text-[#6B6675]">Subjects Taught</dt>
                          <dd className="font-medium text-[#171321] mt-0.5">
                            {b.subjects.map((s) => s.name).join(', ') || '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#6B6675]">Enrolled Students</dt>
                          <dd className="font-mono font-semibold text-[#171321] tabular-nums mt-0.5">
                            {b.studentCount}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#6B6675]">Schedule</dt>
                          <dd className="font-medium text-[#171321] mt-0.5">{b.schedule || 'See Timetable'}</dd>
                        </div>
                        <div>
                          <dt className="text-[#6B6675]">Default Room</dt>
                          <dd className="font-medium text-[#171321] mt-0.5">{b.roomDefault || '—'}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="pt-3 border-t border-[#E8E3EF] flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => openBatchRoster(b.batchId)}
                        className="px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        View Student Roster
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {section === 'students' && (
          <div className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs text-[#6B6675] flex items-center gap-2">
                  <span>Batch:</span>
                  <select
                    value={selectedBatchId}
                    onChange={(e) => {
                      const nextBatch = e.target.value;
                      setSelectedBatchId(nextBatch);
                      void loadStudents(token, nextBatch || undefined);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs font-medium text-[#171321] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/30 focus:border-[#5420B8]"
                  >
                    <option value="">All Assigned Batches</option>
                    {availableBatches.map((b) => (
                      <option key={b.batchId} value={b.batchId}>
                        {b.batchName} ({b.studentCount})
                      </option>
                    ))}
                  </select>
                </label>
                <span className="text-xs text-[#6B6675] tabular-nums">
                  {filteredStudents.length} student{filteredStudents.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="relative w-full md:w-72">
                <Search
                  className="h-4 w-4 text-[#6B6675] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search name, registration ID..."
                  aria-label="Search assigned students"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E8E3EF] bg-white text-[#171321] placeholder:text-[#6B6675] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/30 focus:border-[#5420B8]"
                />
              </div>
            </div>

            {loadingRoster && !rosterData ? (
              <div className="space-y-2 border-t border-[#E8E3EF] pt-4" aria-label="Loading student roster">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-10 rounded bg-[#EDE5FF]/40 animate-pulse" />
                ))}
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="py-10 text-center space-y-2 border-t border-[#E8E3EF]">
                <p className="text-sm font-medium text-[#171321]">No Students Found</p>
                <p className="text-xs text-[#6B6675]">
                  {availableBatches.length === 0
                    ? 'You have no assigned batches yet, so only students in assigned batches appear here.'
                    : 'No enrolled students matched your current batch filter or search query.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border-t border-[#E8E3EF]">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                      <th className="py-3 pr-4 font-medium">Registration ID</th>
                      <th className="py-3 px-4 font-medium">Student Name</th>
                      <th className="py-3 px-4 font-medium">Program &amp; Class</th>
                      <th className="py-3 px-4 font-medium">Batch</th>
                      <th className="py-3 px-4 font-medium">Joined</th>
                      <th className="py-3 pl-4 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E3EF]">
                    {filteredStudents.map((stu) => (
                      <tr key={`${stu.id}-${stu.batchId}`} className="hover:bg-[#FAF8FE]/70 transition-colors">
                        <td className="py-3 pr-4 font-mono text-xs text-[#171321] tabular-nums whitespace-nowrap">
                          {stu.admissionNumber}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#171321] whitespace-nowrap">
                          {stu.fullName}
                        </td>
                        <td className="py-3 px-4 text-[#6B6675] whitespace-nowrap">
                          {stu.program}
                          {stu.currentClass ? ` · ${stu.currentClass}` : ''}
                        </td>
                        <td className="py-3 px-4 text-[#171321] whitespace-nowrap">
                          {stu.batchName}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#6B6675] tabular-nums whitespace-nowrap">
                          {stu.joinedAt}
                        </td>
                        <td className="py-3 pl-4 capitalize text-xs font-semibold text-[#15803D] whitespace-nowrap">
                          {stu.enrollmentStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'timetable' && (
          <div className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter teaching timetable by weekday"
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
                      {timetableData?.todayWeekday === dayNum ? ' · Today' : ''}
                    </button>
                  );
                })}
              </div>

              <label className="text-xs text-[#6B6675] flex items-center gap-2 shrink-0">
                <span>Batch:</span>
                <select
                  value={timetableBatchId}
                  onChange={(e) => setTimetableBatchId(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs font-medium text-[#171321] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/30 focus:border-[#5420B8]"
                >
                  <option value="all">All Batches</option>
                  {availableBatches.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      {b.batchName}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {loadingTimetable && !timetableData ? (
              <div className="space-y-2 border-t border-[#E8E3EF] pt-4" aria-label="Loading teaching timetable">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-10 rounded bg-[#EDE5FF]/40 animate-pulse" />
                ))}
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="py-10 text-center space-y-2 border-t border-[#E8E3EF]">
                <p className="text-sm font-medium text-[#171321]">No Teaching Sessions Found</p>
                <p className="text-xs text-[#6B6675]">
                  {(timetableData?.sessions || []).length === 0
                    ? 'Your weekly teaching schedule has not been published by Admin yet.'
                    : 'Switch to All Days or All Batches to view your remaining scheduled classes.'}
                </p>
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
                        <td className="py-3 px-4 text-[#171321] whitespace-nowrap">
                          {sess.batchName}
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
        )}

        {section === 'attendance' && (
          <FacultyAttendancePanel
            token={token}
            initialSessionId={attendanceSessionId || undefined}
            onAuthError={handleAuthError}
            onNavigate={onNavigate}
          />
        )}

        {section === 'materials' && (
          <FacultyMaterialsPanel token={token} onAuthError={handleAuthError} />
        )}

        {(section === 'assignments' || section === 'evaluation') && (
          <FacultyAssignmentsPanel
            mode={section === 'evaluation' ? 'evaluation' : 'assignments'}
            token={token}
            onAuthError={handleAuthError}
            onNavigate={onNavigate}
          />
        )}

        {(section === 'tests' || section === 'results') && (
          <FacultyTestsPanel
            mode={section === 'results' ? 'results' : 'tests'}
            token={token}
            onAuthError={handleAuthError}
            onNavigate={onNavigate}
          />
        )}

        {section === 'notices' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter announcements"
                className="inline-flex items-center gap-1 p-1 bg-white border border-[#E8E3EF] rounded-lg"
              >
                {[
                  { id: 'all' as const, label: 'All Notices' },
                  { id: 'batch' as const, label: 'Assigned Batches' },
                  { id: 'general' as const, label: 'Faculty & Institute' },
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
                  <p className="p-6 text-sm text-[#6B6675]">No announcements available.</p>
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
                  Faculty Account Profile
                </h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-[#6B6675]">Name</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">
                      {overview.faculty?.displayName || overview.profile.fullName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Email Address</dt>
                    <dd className="font-medium text-[#171321] mt-0.5 break-all">
                      {overview.profile.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Faculty Code</dt>
                    <dd className="font-mono text-[#171321] tabular-nums mt-0.5">
                      {overview.faculty?.facultyCode || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Primary Subject</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">
                      {overview.faculty?.subject || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Designation</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">
                      {overview.faculty?.designation || 'Faculty'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Assigned Batches</dt>
                    <dd className="font-mono text-[#171321] tabular-nums mt-0.5">
                      {overview.assignedBatches.length}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            <ForcePasswordChangeCard
              role="faculty"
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
