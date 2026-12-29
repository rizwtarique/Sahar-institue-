import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  FileCheck2,
  FolderOpen,
  Info,
  Layers,
  LayoutDashboard,
  RefreshCw,
  User,
  Users,
} from 'lucide-react';
import { FacultyAssignmentsPanel } from '../components/portal/FacultyAssignmentsPanel';
import { FacultyAttendancePanel } from '../components/portal/FacultyAttendancePanel';
import { FacultyMaterialsPanel } from '../components/portal/FacultyMaterialsPanel';
import { FacultyTestsPanel } from '../components/portal/FacultyTestsPanel';
import { ForcePasswordChangeCard } from '../components/portal/ForcePasswordChangeCard';
import { PortalLoginCard } from '../components/portal/PortalLoginCard';
import { PortalShell, type PortalNavItem } from '../components/portal/PortalShell';
import {
  Badge,
  Button,
  Card,
  DawnBackground,
  EmptyState,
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
      <DawnBackground className="min-h-[calc(100vh-4rem)] bg-[var(--bg)] flex items-center justify-center px-4 py-14">
        <Card className="w-full max-w-md p-8 space-y-3" aria-label="Checking faculty session">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-4 w-56" />
        </Card>
      </DawnBackground>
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
      <DawnBackground className="min-h-[calc(100vh-4rem)] bg-[var(--bg)] flex items-center justify-center px-4 py-14">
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
      </DawnBackground>
    );
  }

  const NAV_ITEMS: Array<PortalNavItem<FacultySection> & { path: string }> = [
    { id: 'overview', path: '/faculty/dashboard', label: 'Overview', icon: LayoutDashboard, group: 'Workspace' },
    { id: 'batches', path: '/faculty/batches', label: 'Assigned Batches', icon: Layers, group: 'Workspace' },
    { id: 'students', path: '/faculty/students', label: 'Student Roster', icon: Users, group: 'Workspace' },
    { id: 'timetable', path: '/faculty/timetable', label: 'Teaching Timetable', icon: CalendarDays, group: 'Workspace' },
    { id: 'attendance', path: '/faculty/attendance', label: 'Mark Attendance', icon: ClipboardCheck, group: 'Classroom & Exams' },
    { id: 'materials', path: '/faculty/materials', label: 'Study Materials', icon: FolderOpen, group: 'Classroom & Exams' },
    { id: 'assignments', path: '/faculty/assignments', label: 'Assignments', icon: FileCheck2, group: 'Classroom & Exams' },
    { id: 'evaluation', path: '/faculty/evaluation', label: 'Evaluate Submissions', icon: CheckSquare, group: 'Classroom & Exams' },
    { id: 'tests', path: '/faculty/tests', label: 'Online CBT & Tests', icon: ClipboardCheck, group: 'Classroom & Exams' },
    { id: 'results', path: '/faculty/results', label: 'Enter Exam Marks', icon: FileCheck2, group: 'Classroom & Exams' },
    { id: 'notices', path: '/faculty/notices', label: 'Announcements', icon: Bell, group: 'Account' },
    { id: 'profile', path: '/faculty/profile', label: 'Profile & Security', icon: User, group: 'Account' },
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
    <PortalShell
      portalLabel="Faculty Portal"
      userName={overview?.faculty?.displayName || fullName || 'SAHAR Faculty'}
      userSubtext={email}
      navItems={NAV_ITEMS}
      activeId={section}
      onSelect={(id) => {
        const target = NAV_ITEMS.find((i) => i.id === id);
        if (target) onNavigate(target.path);
      }}
      onSignOut={() => void handleLogout()}
      breadcrumbs={[
        { label: 'Faculty Portal', onClick: () => onNavigate('/faculty/dashboard') },
        { label: activeNav.label },
      ]}
      pageTitle={
        section === 'overview'
          ? `Welcome, ${overview?.faculty?.displayName || fullName || 'Faculty'}`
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
            Academic batch and timetable tables await database activation by the institute administrator. Your faculty identity profile remains active.
          </div>
        )}

        {section === 'overview' && (
          <>
            {loadingOverview && !overview ? (
              <div className="space-y-6" aria-label="Loading faculty workspace">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((n) => (
                    <Skeleton key={n} className="h-24" />
                  ))}
                </div>
                <Skeleton className="h-48" />
              </div>
            ) : overview ? (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatTile
                    label="Assigned Batches"
                    value={overview.assignedBatches.length}
                    sublabel={overview.faculty?.subject || 'Assigned Subject'}
                    tone="sun"
                  />
                  <StatTile
                    label="Assigned Students"
                    value={overview.assignedStudentsCount}
                    sublabel="Across assigned batches"
                  />
                  <StatTile
                    label="Classes Today"
                    value={overview.todaySessions.length}
                    sublabel={todayLabel}
                  />
                  <StatTile
                    label="Weekly Sessions"
                    value={overview.weeklyClassesCount}
                    sublabel={overview.faculty?.facultyCode || 'FACULTY'}
                  />
                </div>

                {/* Today's teaching schedule */}
                <Card className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="font-display text-base font-bold text-[var(--text)]">
                        Today&apos;s Teaching Schedule
                      </h2>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {todayLabel} physical classroom slots assigned to you
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/faculty/timetable')}
                      className="text-xs font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View Full Timetable
                    </button>
                  </div>

                  {overview.todaySessions.length === 0 ? (
                    <div className="py-6 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-4">
                      <p className="text-sm text-[var(--text-muted)]">
                        No classes scheduled for {todayLabel}. Check your weekly timetable for upcoming sessions.
                      </p>
                      <Button variant="primary" size="sm" onClick={() => onNavigate('/faculty/timetable')}>
                        Open Teaching Timetable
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
                            <div className="font-mono text-xs font-semibold text-[var(--text)] tabular-nums whitespace-nowrap">
                              {formatTimeDisplay(sess.startTime)} – {formatTimeDisplay(sess.endTime)}
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openSessionAttendance(sess.id)}
                            >
                              Mark Attendance
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Assigned Batches Overview */}
                <Card className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2 className="font-display text-base font-bold text-[var(--text)]">
                      Assigned Batches
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('/faculty/batches')}
                      className="text-xs font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View All Batches
                    </button>
                  </div>

                  {overview.assignedBatches.length === 0 ? (
                    <p className="text-sm text-[var(--text-muted)]">
                      No batches have been assigned to your faculty profile yet. Contact Admin to assign your subject batches.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                      {overview.assignedBatches.map((b) => (
                        <div
                          key={b.batchId}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--text)] truncate">
                              {b.batchName}
                              {b.batchCode ? (
                                <span className="ml-2 font-mono text-xs font-normal text-[var(--text-muted)] tabular-nums">
                                  {b.batchCode}
                                </span>
                              ) : null}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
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

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openBatchRoster(b.batchId)}
                            className="self-start sm:self-auto"
                          >
                            View Students
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Announcements preview */}
                <Card className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <h2 className="font-display text-base font-bold text-[var(--text)]">
                      Recent Faculty &amp; Batch Notices
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('/faculty/notices')}
                      className="text-xs font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View All Notices
                    </button>
                  </div>
                  {overview.notices.length === 0 ? (
                    <p className="text-sm text-[var(--text-muted)]">No announcements available right now.</p>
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

        {section === 'batches' && (
          <>
            {loadingBatches && !batchesList ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Loading assigned batches">
                {[1, 2].map((n) => (
                  <Skeleton key={n} className="h-36" />
                ))}
              </div>
            ) : (batchesList || []).length === 0 ? (
              <EmptyState
                title="No Assigned Batches"
                description="Batches will appear here once an administrator assigns your faculty profile to one or more batches and subjects."
                icon={<Layers className="h-5 w-5" aria-hidden="true" />}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(batchesList || []).map((b) => (
                  <Card key={b.batchId} className="p-6 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="font-display text-base font-bold text-[var(--text)]">
                          {b.batchName}
                        </h2>
                        {b.batchCode && (
                          <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                            {b.batchCode}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        {b.courseName || b.program}
                        {b.sessionName ? ` · ${b.sessionName}` : ''}
                      </p>

                      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <dt className="text-[var(--text-muted)]">Subjects Taught</dt>
                          <dd className="font-medium text-[var(--text)] mt-0.5">
                            {b.subjects.map((s) => s.name).join(', ') || '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">Enrolled Students</dt>
                          <dd className="font-mono font-semibold text-[var(--text)] tabular-nums mt-0.5">
                            {b.studentCount}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">Schedule</dt>
                          <dd className="font-medium text-[var(--text)] mt-0.5">{b.schedule || 'See Timetable'}</dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">Default Room</dt>
                          <dd className="font-medium text-[var(--text)] mt-0.5">{b.roomDefault || '—'}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="pt-3 border-t border-[var(--border)] flex items-center justify-end">
                      <Button variant="primary" size="sm" onClick={() => openBatchRoster(b.batchId)}>
                        View Student Roster
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}

        {section === 'students' && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs text-[var(--text-muted)] flex items-center gap-2">
                  <span>Batch:</span>
                  <select
                    value={selectedBatchId}
                    onChange={(e) => {
                      const nextBatch = e.target.value;
                      setSelectedBatchId(nextBatch);
                      void loadStudents(token, nextBatch || undefined);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/30 focus:border-[var(--sun-500)]"
                  >
                    <option value="">All Assigned Batches</option>
                    {availableBatches.map((b) => (
                      <option key={b.batchId} value={b.batchId}>
                        {b.batchName} ({b.studentCount})
                      </option>
                    ))}
                  </select>
                </label>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {filteredStudents.length} student{filteredStudents.length === 1 ? '' : 's'}
                </span>
              </div>

              <SearchBar
                value={studentSearch}
                onChange={setStudentSearch}
                placeholder="Search name, registration ID..."
                ariaLabel="Search assigned students"
                className="w-full md:w-72"
              />
            </div>

            {loadingRoster && !rosterData ? (
              <div className="space-y-2 border-t border-[var(--border)] pt-4" aria-label="Loading student roster">
                {[1, 2, 3, 4].map((n) => (
                  <Skeleton key={n} className="h-10" />
                ))}
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="py-10 text-center space-y-2 border-t border-[var(--border)]">
                <p className="text-sm font-medium text-[var(--text)]">No Students Found</p>
                <p className="text-xs text-[var(--text-muted)]">
                  {availableBatches.length === 0
                    ? 'You have no assigned batches yet, so only students in assigned batches appear here.'
                    : 'No enrolled students matched your current batch filter or search query.'}
                </p>
              </div>
            ) : (
              <Table>
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                    <th className="py-3 px-4 font-semibold">Registration ID</th>
                    <th className="py-3 px-4 font-semibold">Student Name</th>
                    <th className="py-3 px-4 font-semibold">Program &amp; Class</th>
                    <th className="py-3 px-4 font-semibold">Batch</th>
                    <th className="py-3 px-4 font-semibold">Joined</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredStudents.map((stu) => (
                    <tr key={`${stu.id}-${stu.batchId}`} className="hover:bg-[var(--surface-raised)]/60 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-[var(--text)] tabular-nums whitespace-nowrap">
                        {stu.admissionNumber}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[var(--text)] whitespace-nowrap">
                        {stu.fullName}
                      </td>
                      <td className="py-3 px-4 text-[var(--text-muted)] whitespace-nowrap">
                        {stu.program}
                        {stu.currentClass ? ` · ${stu.currentClass}` : ''}
                      </td>
                      <td className="py-3 px-4 text-[var(--text)] whitespace-nowrap">
                        {stu.batchName}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                        {stu.joinedAt}
                      </td>
                      <td className="py-3 px-4 capitalize text-xs font-semibold text-[var(--success)] whitespace-nowrap">
                        {stu.enrollmentStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        )}

        {section === 'timetable' && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter teaching timetable by weekday"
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
                      {timetableData?.todayWeekday === dayNum ? ' · Today' : ''}
                    </button>
                  );
                })}
              </div>

              <label className="text-xs text-[var(--text-muted)] flex items-center gap-2 shrink-0">
                <span>Batch:</span>
                <select
                  value={timetableBatchId}
                  onChange={(e) => setTimetableBatchId(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/30 focus:border-[var(--sun-500)]"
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
              <div className="space-y-2 border-t border-[var(--border)] pt-4" aria-label="Loading teaching timetable">
                {[1, 2, 3, 4].map((n) => (
                  <Skeleton key={n} className="h-10" />
                ))}
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="py-10 text-center space-y-2 border-t border-[var(--border)]">
                <p className="text-sm font-medium text-[var(--text)]">No Teaching Sessions Found</p>
                <p className="text-xs text-[var(--text-muted)]">
                  {(timetableData?.sessions || []).length === 0
                    ? 'Your weekly teaching schedule has not been published by Admin yet.'
                    : 'Switch to All Days or All Batches to view your remaining scheduled classes.'}
                </p>
              </div>
            ) : (
              <Table>
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                    <th className="py-3 px-4 font-semibold">Day</th>
                    <th className="py-3 px-4 font-semibold">Time</th>
                    <th className="py-3 px-4 font-semibold">Subject</th>
                    <th className="py-3 px-4 font-semibold">Batch</th>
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
                      <td className="py-3 px-4 text-[var(--text)] whitespace-nowrap">
                        {sess.batchName}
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
                className="inline-flex items-center gap-1 p-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg"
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
                  <p className="p-6 text-sm text-[var(--text-muted)]">No announcements available.</p>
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
                  Faculty Account Profile
                </h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Name</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">
                      {overview.faculty?.displayName || overview.profile.fullName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Email Address</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5 break-all">
                      {overview.profile.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Faculty Code</dt>
                    <dd className="font-mono text-[var(--text)] tabular-nums mt-0.5">
                      {overview.faculty?.facultyCode || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Primary Subject</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">
                      {overview.faculty?.subject || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Designation</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">
                      {overview.faculty?.designation || 'Faculty'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Assigned Batches</dt>
                    <dd className="font-mono text-[var(--text)] tabular-nums mt-0.5">
                      {overview.assignedBatches.length}
                    </dd>
                  </div>
                </dl>
              </Card>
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
      </div>
    </PortalShell>
  );
}
