import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileCheck2,
  FolderOpen,
  IndianRupee,
  Info,
  LayoutDashboard,
  RefreshCw,
  User,
} from 'lucide-react';
import { ForcePasswordChangeCard } from '../components/portal/ForcePasswordChangeCard';
import { PortalLoginCard } from '../components/portal/PortalLoginCard';
import { PortalShell, type PortalNavItem } from '../components/portal/PortalShell';
import { StudentAssignmentsPanel } from '../components/portal/StudentAssignmentsPanel';
import { StudentAttendancePanel } from '../components/portal/StudentAttendancePanel';
import { StudentFeesPanel } from '../components/portal/StudentFeesPanel';
import { StudentMaterialsPanel } from '../components/portal/StudentMaterialsPanel';
import { StudentReportCardsPanel } from '../components/portal/StudentReportCardsPanel';
import { StudentTestsPanel } from '../components/portal/StudentTestsPanel';
import {
  Badge,
  Button,
  Card,
  DawnBackground,
  ErrorState,
  SearchBar,
  Skeleton,
  StatTile,
  Table,
} from '../components/ui/DawnUI';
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

function PriorityBadge({ priority }: { priority?: 'normal' | 'important' | 'urgent' }) {
  if (priority === 'urgent') {
    return (
      <Badge tone="danger" icon={<AlertCircle className="h-3 w-3" aria-hidden="true" />}>
        Urgent
      </Badge>
    );
  }
  if (priority === 'important') {
    return (
      <Badge tone="warning" icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}>
        Important
      </Badge>
    );
  }
  return (
    <Badge tone="neutral" icon={<Info className="h-3 w-3" aria-hidden="true" />}>
      General
    </Badge>
  );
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
      <DawnBackground className="min-h-[calc(100vh-4rem)] bg-[var(--bg)] flex items-center justify-center px-4 py-14">
        <Card className="w-full max-w-md p-8 space-y-3" aria-label="Checking student session">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-4 w-56" />
        </Card>
      </DawnBackground>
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
      <DawnBackground className="min-h-[calc(100vh-4rem)] bg-[var(--bg)] flex items-center justify-center px-4 py-14">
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
      </DawnBackground>
    );
  }

  const NAV_ITEMS: Array<PortalNavItem<StudentSection> & { path: string }> = [
    { id: 'overview', path: '/student/dashboard', label: 'Overview', icon: LayoutDashboard, group: 'Academics' },
    { id: 'classes', path: '/student/classes', label: 'Classes & Timetable', icon: CalendarDays, group: 'Academics' },
    { id: 'attendance', path: '/student/attendance', label: 'Attendance', icon: ClipboardCheck, group: 'Academics' },
    { id: 'materials', path: '/student/materials', label: 'Study Materials', icon: FolderOpen, group: 'Academics' },
    { id: 'assignments', path: '/student/assignments', label: 'Assignments', icon: FileCheck2, group: 'Academics' },
    { id: 'tests', path: '/student/tests', label: 'Online Tests & CBT', icon: ClipboardCheck, group: 'Exams & Records' },
    { id: 'results', path: '/student/results', label: 'Exam Results', icon: BookOpen, group: 'Exams & Records' },
    { id: 'report-cards', path: '/student/report-cards', label: 'Report Cards', icon: Award, group: 'Exams & Records' },
    { id: 'fees', path: '/student/fees', label: 'Fees & Receipts', icon: IndianRupee, group: 'Exams & Records' },
    { id: 'notices', path: '/student/notices', label: 'Announcements', icon: Bell, group: 'Account' },
    { id: 'profile', path: '/student/profile', label: 'Profile & Security', icon: User, group: 'Account' },
  ];

  const activeNav = NAV_ITEMS.find((i) => i.id === section) || NAV_ITEMS[0];
  const todayLabel = getDayLabel(classesData?.todayWeekday || getIsoWeekday());
  const isRefreshing = loadingOverview || loadingClasses || loadingNotices;
  const migrationPending = Boolean(overview?.migrationPending || classesData?.migrationPending);

  return (
    <PortalShell
      portalLabel="Student Portal"
      userName={overview?.profile.fullName || fullName || 'SAHAR Student'}
      userSubtext={email}
      navItems={NAV_ITEMS}
      activeId={section}
      onSelect={(id) => {
        const target = NAV_ITEMS.find((i) => i.id === id);
        if (target) onNavigate(target.path);
      }}
      onSignOut={() => void handleLogout()}
      breadcrumbs={[
        { label: 'Student Portal', onClick: () => onNavigate('/student/dashboard') },
        { label: activeNav.label },
      ]}
      pageTitle={
        section === 'overview'
          ? `Welcome, ${overview?.profile.fullName || fullName || 'Student'}`
          : activeNav.label
      }
      headerActions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isRefreshing}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      }
    >
      <div className="space-y-6">
        {error && <ErrorState message={error} onRetry={handleRefresh} />}

        {migrationPending && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--text-muted)]">
            Timetable and batch schedule tables await database activation by the institute administrator. Your core student profile remains active below.
          </div>
        )}

        {section === 'overview' && (
          <>
            {loadingOverview && !overview ? (
              <div className="space-y-6" aria-label="Loading student workspace">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((n) => (
                    <Skeleton key={n} className="h-24" />
                  ))}
                </div>
                <Skeleton className="h-48" />
              </div>
            ) : overview ? (
              <div className="space-y-6">
                {/* 4-column KPI strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatTile
                    label="Program & Class"
                    value={`${overview.student.program}${overview.student.currentClass ? ` · ${overview.student.currentClass}` : ''}`}
                    sublabel={overview.student.admissionNumber}
                    tone="sun"
                  />
                  <StatTile
                    label="Enrolled Batches"
                    value={overview.batches.length}
                    sublabel={overview.student.batchName || 'Pending batch assignment'}
                  />
                  <StatTile
                    label="Classes Today"
                    value={overview.todaySessions.length}
                    sublabel={todayLabel}
                  />
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                    <p className="text-xs font-medium text-[var(--text-muted)]">Attendance Rate</p>
                    <p className="mt-1.5 font-display text-2xl font-extrabold text-[var(--text)] tabular-nums">
                      {overview.attendanceSummary?.percentage === null ||
                      overview.attendanceSummary?.percentage === undefined
                        ? 'Not Marked'
                        : `${overview.attendanceSummary.percentage}%`}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('/student/attendance')}
                      className="mt-1 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                    >
                      {overview.attendanceSummary?.total
                        ? `${overview.attendanceSummary.total} sessions recorded`
                        : 'View attendance log'}
                    </button>
                  </div>
                </div>

                {/* Today's schedule */}
                <Card className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="font-display text-base font-bold text-[var(--text)]">
                        Today&apos;s Classroom Schedule
                      </h2>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {todayLabel} offline sessions across your enrolled batches
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/student/classes')}
                      className="text-xs font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open Weekly Timetable
                    </button>
                  </div>

                  {overview.todaySessions.length === 0 ? (
                    <div className="py-6 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-4">
                      <p className="text-sm text-[var(--text-muted)]">
                        No classes are scheduled for {todayLabel}. Review your full weekly timetable for upcoming sessions.
                      </p>
                      <Button variant="primary" size="sm" onClick={() => onNavigate('/student/classes')}>
                        View Weekly Timetable
                      </Button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                      {overview.todaySessions.map((sess) => (
                        <div
                          key={sess.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--text)] truncate">
                              {sess.subjectName}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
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
                          <div className="font-mono text-xs font-semibold text-[var(--text)] tabular-nums whitespace-nowrap shrink-0">
                            {formatTimeDisplay(sess.startTime)} – {formatTimeDisplay(sess.endTime)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Batches + Subject Mentors */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card className="p-6">
                    <h2 className="font-display text-base font-bold text-[var(--text)] mb-3">
                      My Enrolled Batches
                    </h2>
                    {overview.batches.length === 0 ? (
                      <p className="text-sm text-[var(--text-muted)]">
                        No active batch enrollments assigned yet. Contact institute administration for batch placement.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--border)]">
                        {overview.batches.map((b) => (
                          <div key={b.id} className="py-3 first:pt-0 last:pb-0">
                            <div className="flex items-baseline justify-between gap-3">
                              <p className="text-sm font-semibold text-[var(--text)]">{b.name}</p>
                              {b.batchCode && (
                                <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                                  {b.batchCode}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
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
                  </Card>

                  <Card className="p-6">
                    <h2 className="font-display text-base font-bold text-[var(--text)] mb-3">
                      Subject Faculty Mentors
                    </h2>
                    {overview.mentors.length === 0 ? (
                      <p className="text-sm text-[var(--text-muted)]">
                        Subject mentor assignments will appear once linked to your batch.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--border)]">
                        {overview.mentors.map((m, idx) => (
                          <div
                            key={`${m.batchName}-${m.subjectId}-${m.facultyId}-${idx}`}
                            className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--text)] truncate">
                                {m.subjectName}
                              </p>
                              <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                                {m.facultyName}
                                {m.designation ? ` · ${m.designation}` : ''}
                              </p>
                            </div>
                            <span className="text-xs text-[var(--text-muted)] whitespace-nowrap shrink-0">
                              {m.batchName}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>

                {/* Recent Announcements Preview */}
                <Card className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <h2 className="font-display text-base font-bold text-[var(--text)]">
                      Recent Announcements
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('/student/notices')}
                      className="text-xs font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View All Notices
                    </button>
                  </div>
                  {overview.notices.length === 0 ? (
                    <p className="text-sm text-[var(--text-muted)]">No published notices at this time.</p>
                  ) : (
                    <div className="divide-y divide-[var(--border)]">
                      {overview.notices.slice(0, 4).map((n) => (
                        <div key={n.id} className="py-3.5 last:pb-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-[var(--text)]">{n.title}</p>
                            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] whitespace-nowrap">
                              <PriorityBadge priority={n.priority} />
                              <span>{n.batchName || 'Institute'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{n.publishedAt.slice(0, 10)}</span>
                            </div>
                          </div>
                          <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">{n.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            ) : null}
          </>
        )}

        {section === 'classes' && (
          <div className="space-y-6">
            {loadingClasses && !classesData ? (
              <div className="space-y-4" aria-label="Loading weekly timetable">
                <Skeleton className="h-12" />
                <Skeleton className="h-64" />
              </div>
            ) : classesData ? (
              <>
                {classesData.batches.length > 0 && (
                  <Card className="p-5">
                    <p className="text-xs text-[var(--text-muted)] mb-2">Active Enrolled Batches</p>
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                      {classesData.batches.map((b) => (
                        <div key={b.id} className="flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
                          <span className="font-semibold text-[var(--text)]">{b.name}</span>
                          {b.roomDefault && (
                            <span className="text-xs text-[var(--text-muted)]">({b.roomDefault})</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </Card>
                )}

                <Card className="p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div
                      role="tablist"
                      aria-label="Filter timetable by weekday"
                      className="flex flex-wrap items-center gap-1 p-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedDay === 'all'}
                        onClick={() => setSelectedDay('all')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selectedDay === 'all'
                            ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text)]'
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
                                ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            {DAY_SHORT_NAMES[dayNum]}
                            {classesData.todayWeekday === dayNum ? ' · Today' : ''}
                          </button>
                        );
                      })}
                    </div>

                    <SearchBar
                      value={classSearch}
                      onChange={setClassSearch}
                      placeholder="Filter subject, faculty, room..."
                      ariaLabel="Filter timetable sessions"
                      className="w-full md:w-64"
                    />
                  </div>

                  {filteredSessions.length === 0 ? (
                    <div className="py-10 text-center space-y-2 border-t border-[var(--border)]">
                      <p className="text-sm font-medium text-[var(--text)]">
                        No classes match the selected day or filter
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {classesData.sessions.length === 0
                          ? 'Your classroom timetable has not been published yet.'
                          : 'Switch to All Days or clear the search filter to see your weekly sessions.'}
                      </p>
                      {(selectedDay !== 'all' || classSearch) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedDay('all');
                            setClassSearch('');
                          }}
                          className="mt-2"
                        >
                          Show All Days
                        </Button>
                      )}
                    </div>
                  ) : (
                    <Table>
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                          <th className="py-3 px-4 font-semibold">Day</th>
                          <th className="py-3 px-4 font-semibold">Time</th>
                          <th className="py-3 px-4 font-semibold">Subject</th>
                          <th className="py-3 px-4 font-semibold">Batch</th>
                          <th className="py-3 px-4 font-semibold">Faculty</th>
                          <th className="py-3 px-4 font-semibold">Classroom</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {filteredSessions.map((sess) => (
                          <tr key={sess.id} className="hover:bg-[var(--surface-raised)]/60 transition-colors">
                            <td className="py-3 px-4 whitespace-nowrap font-medium text-[var(--text)]">
                              {getDayShortLabel(sess.dayOfWeek)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-[var(--text)] tabular-nums">
                              {formatTimeDisplay(sess.startTime)} – {formatTimeDisplay(sess.endTime)}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[var(--text)]">{sess.subjectName}</p>
                              {sess.topicNote && (
                                <p className="text-xs text-[var(--text-muted)] mt-0.5">{sess.topicNote}</p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-[var(--text-muted)] whitespace-nowrap">
                              {sess.batchName}
                            </td>
                            <td className="py-3 px-4 text-[var(--text)] whitespace-nowrap">
                              {sess.facultyName}
                            </td>
                            <td className="py-3 px-4 text-[var(--text-muted)] whitespace-nowrap">
                              {sess.roomName}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </Card>

                <Card className="p-6">
                  <h2 className="font-display text-base font-bold text-[var(--text)] mb-3">
                    Subject Mentors
                  </h2>
                  {classesData.mentors.length === 0 ? (
                    <p className="text-sm text-[var(--text-muted)]">No faculty subject assignments listed yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--border)]">
                      {classesData.mentors.map((m, idx) => (
                        <div
                          key={`${m.subjectId}-${m.facultyId}-${idx}`}
                          className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-sm"
                        >
                          <div>
                            <span className="font-semibold text-[var(--text)]">{m.subjectName}</span>
                            <span className="mx-2 text-[var(--text-muted)]" aria-hidden="true">·</span>
                            <span className="text-[var(--text)]">{m.facultyName}</span>
                            {m.designation && (
                              <span className="text-xs text-[var(--text-muted)]"> ({m.designation})</span>
                            )}
                          </div>
                          <span className="text-xs text-[var(--text-muted)]">{m.batchName}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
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
                className="inline-flex items-center gap-1 p-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg"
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
                        ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                Showing {filteredNotices.length} notice{filteredNotices.length === 1 ? '' : 's'}
              </p>
            </div>

            {loadingNotices && !noticesList ? (
              <div className="space-y-3" aria-label="Loading announcements">
                {[1, 2, 3].map((n) => (
                  <Skeleton key={n} className="h-24" />
                ))}
              </div>
            ) : (
              <Card className="divide-y divide-[var(--border)] overflow-hidden">
                {filteredNotices.length === 0 ? (
                  <p className="p-6 text-sm text-[var(--text-muted)]">
                    No announcements match this filter right now.
                  </p>
                ) : (
                  filteredNotices.map((n) => (
                    <article key={n.id} className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="font-display text-sm font-bold text-[var(--text)]">{n.title}</h2>
                        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] whitespace-nowrap">
                          <PriorityBadge priority={n.priority} />
                          <span>{n.batchName || 'Institute-Wide'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{n.publishedAt.slice(0, 10)}</span>
                        </div>
                      </div>
                      <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-relaxed">{n.body}</p>
                    </article>
                  ))
                )}
              </Card>
            )}
          </div>
        )}

        {section === 'profile' && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            {overview && (
              <Card className="p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-[var(--text)]">
                  Student Academic Profile
                </h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Full Name</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">{overview.profile.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Email Address</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5 break-all">{overview.profile.email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Registration ID</dt>
                    <dd className="font-mono text-[var(--text)] tabular-nums mt-0.5">
                      {overview.student.admissionNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Course &amp; Program</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">
                      {overview.student.courseName || overview.student.program}
                      {overview.student.currentClass ? ` · ${overview.student.currentClass}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Primary Batch</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">
                      {overview.student.batchName || 'Pending batch assignment'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Academic Session</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">
                      {overview.student.sessionName || 'Current Session'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Guardian Name</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">
                      {overview.student.guardianName || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Admission Date</dt>
                    <dd className="font-mono text-[var(--text)] tabular-nums mt-0.5">
                      {overview.student.admissionDate || '—'}
                    </dd>
                  </div>
                </dl>
              </Card>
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
      </div>
    </PortalShell>
  );
}
