import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Bell, BookOpen, Calendar, Layers, Plus, Trash2, Users } from 'lucide-react';
import { DAY_NAMES, DAY_SHORT_NAMES, formatTimeDisplay } from '../../lib/academicValidation';
import { portalApi } from '../../lib/portalApi';
import type { AdminAcademicsBootstrap } from '../../lib/portalTypes';
import { Badge, Button, Card, ErrorState, IconButton, Skeleton, Table } from '../ui/DawnUI';

type SubView = 'batches' | 'subjects' | 'assignments' | 'timetable' | 'notices';

interface AdminAcademicsManagerProps {
  token: string;
  initialView?: SubView;
  onNotify: (msg: string) => void;
}

const fieldClass =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

export function AdminAcademicsManager({
  token,
  initialView = 'batches',
  onNotify,
}: AdminAcademicsManagerProps) {
  const [view, setView] = useState<SubView>(initialView);
  const [data, setData] = useState<AdminAcademicsBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [sessionForm, setSessionForm] = useState({
    name: '2026-27',
    startDate: '2026-04-01',
    endDate: '2027-03-31',
    status: 'active' as 'planned' | 'active' | 'completed',
    isCurrent: true,
  });

  const [batchForm, setBatchForm] = useState({
    courseId: '',
    sessionId: '',
    name: '',
    batchCode: '',
    schedule: 'Mon–Sat · Morning',
    roomDefault: 'Room 101',
    capacity: '60',
  });

  const [subjectForm, setSubjectForm] = useState({
    courseId: '',
    name: '',
    code: '',
  });

  const [roomForm, setRoomForm] = useState({
    roomName: '',
    building: 'Batla House Campus',
    capacity: '45',
  });

  const [enrollForm, setEnrollForm] = useState({
    studentId: '',
    batchId: '',
  });

  const [assignForm, setAssignForm] = useState({
    facultyId: '',
    batchId: '',
    subjectId: '',
  });

  const [slotForm, setSlotForm] = useState({
    batchId: '',
    subjectId: '',
    facultyId: '',
    classroomId: '',
    dayOfWeek: '1',
    startTime: '09:00',
    endTime: '10:30',
    topicNote: '',
  });

  const [timetableBatchFilter, setTimetableBatchFilter] = useState('ALL');

  const [noticeForm, setNoticeForm] = useState({
    title: '',
    body: '',
    batchId: '',
    audience: 'students' as 'all' | 'students' | 'faculty',
    priority: 'normal' as 'normal' | 'important' | 'urgent',
  });

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.adminAcademics.bootstrap(token);
      setData(res);
      setBatchForm((prev) => ({
        ...prev,
        courseId: prev.courseId || res.courses[0]?.id || '',
        sessionId: prev.sessionId || res.sessions.find((s) => s.isCurrent)?.id || res.sessions[0]?.id || '',
      }));
      setSubjectForm((prev) => ({ ...prev, courseId: prev.courseId || res.courses[0]?.id || '' }));
      setEnrollForm((prev) => ({
        ...prev,
        studentId: prev.studentId || res.students[0]?.id || '',
        batchId: prev.batchId || res.batches[0]?.id || '',
      }));
      setAssignForm((prev) => ({
        ...prev,
        facultyId: prev.facultyId || res.faculty[0]?.id || '',
        batchId: prev.batchId || res.batches[0]?.id || '',
        subjectId: prev.subjectId || res.subjects[0]?.id || '',
      }));
      setSlotForm((prev) => ({
        ...prev,
        batchId: prev.batchId || res.batches[0]?.id || '',
        subjectId: prev.subjectId || res.subjects[0]?.id || '',
        facultyId: prev.facultyId || res.faculty[0]?.id || '',
        classroomId: prev.classroomId || res.classrooms[0]?.id || '',
      }));
    } catch (err) {
      setError((err as Error).message || 'Unable to load academic configuration.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const filteredSlots = useMemo(() => {
    if (!data) return [];
    if (timetableBatchFilter === 'ALL') return data.classSessions;
    return data.classSessions.filter((s) => s.batchId === timetableBatchFilter);
  }, [data, timetableBatchFilter]);

  const runMutation = async (fn: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      onNotify(successMessage);
      await loadBootstrap();
    } catch (err) {
      setError((err as Error).message || 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const TABS: Array<{ id: SubView; label: string; icon: typeof Layers }> = [
    { id: 'batches', label: 'Sessions & Batches', icon: Layers },
    { id: 'subjects', label: 'Subjects & Rooms', icon: BookOpen },
    { id: 'assignments', label: 'Enrollments & Faculty', icon: Users },
    { id: 'timetable', label: 'Weekly Timetable', icon: Calendar },
    { id: 'notices', label: 'Batch Notices', icon: Bell },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-[var(--surface-raised)] p-1 border border-[var(--border)]">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                view === id
                  ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {data && (
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {data.batches.length} batches · {data.subjects.length} subjects · {data.classSessions.length} weekly slots
          </p>
        )}
      </div>

      {data?.migrationNote && (
        <div className="rounded-xl border border-[var(--warning)]/35 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)] flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong>Database notice:</strong> {data.migrationNote}
          </div>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => void loadBootstrap()} />}

      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* 1. ACADEMIC SESSIONS & BATCHES */}
          {view === 'batches' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-6">
                <Card className="p-5">
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      void runMutation(
                        () => portalApi.adminAcademics.createSession(token, sessionForm),
                        `Academic session "${sessionForm.name}" created`,
                      );
                    }}
                    className="space-y-3"
                  >
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">New Academic Session</h2>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2">
                        <label htmlFor="sess-name" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Session Name
                        </label>
                        <input
                          id="sess-name"
                          required
                          value={sessionForm.name}
                          onChange={(e) => setSessionForm({ ...sessionForm, name: e.target.value })}
                          placeholder="2026-27"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="sess-start" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Start Date
                        </label>
                        <input
                          id="sess-start"
                          type="date"
                          required
                          value={sessionForm.startDate}
                          onChange={(e) => setSessionForm({ ...sessionForm, startDate: e.target.value })}
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="sess-end" className="block text-xs font-medium text-[var(--text)] mb-1">
                          End Date
                        </label>
                        <input
                          id="sess-end"
                          type="date"
                          required
                          value={sessionForm.endDate}
                          onChange={(e) => setSessionForm({ ...sessionForm, endDate: e.target.value })}
                          className={fieldClass}
                        />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sessionForm.isCurrent}
                        onChange={(e) => setSessionForm({ ...sessionForm, isCurrent: e.target.checked })}
                        className="h-4 w-4 accent-[var(--sun-500)]"
                      />
                      <span>Mark as current active academic session</span>
                    </label>
                    <Button type="submit" size="sm" disabled={busy} loading={busy}>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Session</span>
                    </Button>
                  </form>
                </Card>

                <Card className="p-5">
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      void runMutation(
                        () =>
                          portalApi.adminAcademics.createBatch(token, {
                            ...batchForm,
                            capacity: Number(batchForm.capacity || 60),
                          }),
                        `Batch "${batchForm.name}" created`,
                      ).then(() => setBatchForm((p) => ({ ...p, name: '', batchCode: '' })));
                    }}
                    className="space-y-3"
                  >
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Create Classroom Batch</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="batch-course" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Course Program
                        </label>
                        <select
                          id="batch-course"
                          required
                          value={batchForm.courseId}
                          onChange={(e) => setBatchForm({ ...batchForm, courseId: e.target.value })}
                          className={fieldClass}
                        >
                          <option value="">Select course...</option>
                          {data.courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.program})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="batch-session" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Academic Session
                        </label>
                        <select
                          id="batch-session"
                          value={batchForm.sessionId}
                          onChange={(e) => setBatchForm({ ...batchForm, sessionId: e.target.value })}
                          className={fieldClass}
                        >
                          <option value="">None / Unlinked</option>
                          {data.sessions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} {s.isCurrent ? '(Current)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="batch-name" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Batch Name
                        </label>
                        <input
                          id="batch-name"
                          required
                          value={batchForm.name}
                          onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
                          placeholder="JEE Alpha 2027"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="batch-code" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Batch Code
                        </label>
                        <input
                          id="batch-code"
                          value={batchForm.batchCode}
                          onChange={(e) => setBatchForm({ ...batchForm, batchCode: e.target.value })}
                          placeholder="JEE-A-27"
                          className={`${fieldClass} font-mono uppercase`}
                        />
                      </div>
                      <div>
                        <label htmlFor="batch-room" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Default Room
                        </label>
                        <input
                          id="batch-room"
                          value={batchForm.roomDefault}
                          onChange={(e) => setBatchForm({ ...batchForm, roomDefault: e.target.value })}
                          placeholder="Room 101"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="batch-cap" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Capacity
                        </label>
                        <input
                          id="batch-cap"
                          type="number"
                          min={1}
                          max={500}
                          value={batchForm.capacity}
                          onChange={(e) => setBatchForm({ ...batchForm, capacity: e.target.value })}
                          className={`${fieldClass} tabular-nums`}
                        />
                      </div>
                    </div>
                    <Button type="submit" size="sm" disabled={busy || !batchForm.courseId} loading={busy}>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Create Batch</span>
                    </Button>
                  </form>
                </Card>
              </div>

              <div className="lg:col-span-7 space-y-6">
                <Card className="overflow-hidden">
                  <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Academic Sessions</h2>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">{data.sessions.length} total</span>
                  </div>
                  {data.sessions.length === 0 ? (
                    <p className="p-5 text-sm text-[var(--text-muted)]">No academic sessions created yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--border)]">
                      {data.sessions.map((s) => (
                        <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-[var(--text)]">{s.name}</p>
                              {s.isCurrent && <Badge tone="sun">Current</Badge>}
                            </div>
                            <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums mt-0.5">
                              {s.startDate} to {s.endDate} · {s.status}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {!s.isCurrent && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  void runMutation(
                                    () => portalApi.adminAcademics.updateSession(token, s.id, { isCurrent: true }),
                                    `${s.name} set as current session`,
                                  )
                                }
                              >
                                Set Current
                              </Button>
                            )}
                            <IconButton
                              label={`Delete session ${s.name}`}
                              className="h-8 w-8 hover:text-[var(--danger)]"
                              onClick={() =>
                                void runMutation(
                                  () => portalApi.adminAcademics.deleteSession(token, s.id),
                                  'Session deleted',
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </IconButton>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card className="overflow-hidden">
                  <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Classroom Batches</h2>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">{data.batches.length} batches</span>
                  </div>
                  {data.batches.length === 0 ? (
                    <p className="p-5 text-sm text-[var(--text-muted)]">
                      Create your first course batch to assign faculty and students.
                    </p>
                  ) : (
                    <Table className="rounded-none border-0">
                      <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">Batch</th>
                          <th className="px-4 py-2.5 font-medium">Course & Session</th>
                          <th className="px-4 py-2.5 font-medium text-right">Enrolled</th>
                          <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {data.batches.map((b) => (
                          <tr key={b.id} className="hover:bg-[var(--surface-raised)]/50">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[var(--text)]">{b.name}</p>
                              <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                                {b.batchCode || 'No code'} · {b.roomDefault || 'Room TBD'}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                              <p className="text-[var(--text)] font-medium">{b.courseName}</p>
                              <p>
                                {b.sessionName || 'No session'} · {b.status}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-[var(--text)] tabular-nums">
                              {b.enrolledCount} / {b.capacity}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <IconButton
                                label={`Delete batch ${b.name}`}
                                className="h-8 w-8 hover:text-[var(--danger)] ml-auto"
                                onClick={() =>
                                  void runMutation(
                                    () => portalApi.adminAcademics.deleteBatch(token, b.id),
                                    `Batch "${b.name}" deleted`,
                                  )
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </IconButton>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </Card>
              </div>
            </div>
          )}

          {/* 2. SUBJECTS & CLASSROOMS */}
          {view === 'subjects' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <Card className="p-5">
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      void runMutation(
                        () => portalApi.adminAcademics.createSubject(token, subjectForm),
                        `Subject "${subjectForm.name}" added`,
                      ).then(() => setSubjectForm((p) => ({ ...p, name: '', code: '' })));
                    }}
                    className="space-y-3"
                  >
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Add Normalized Subject</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-3">
                        <label htmlFor="sub-course" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Course
                        </label>
                        <select
                          id="sub-course"
                          required
                          value={subjectForm.courseId}
                          onChange={(e) => setSubjectForm({ ...subjectForm, courseId: e.target.value })}
                          className={fieldClass}
                        >
                          <option value="">Select course...</option>
                          {data.courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.program})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="sub-name" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Subject Name
                        </label>
                        <input
                          id="sub-name"
                          required
                          value={subjectForm.name}
                          onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                          placeholder="Physics"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="sub-code" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Code
                        </label>
                        <input
                          id="sub-code"
                          value={subjectForm.code}
                          onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                          placeholder="PHY-11"
                          className={`${fieldClass} font-mono uppercase`}
                        />
                      </div>
                    </div>
                    <Button type="submit" size="sm" disabled={busy || !subjectForm.courseId} loading={busy}>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Subject</span>
                    </Button>
                  </form>
                </Card>

                <Card className="overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[var(--text)]">Subjects Directory</h3>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">{data.subjects.length}</span>
                  </div>
                  {data.subjects.length === 0 ? (
                    <p className="p-5 text-sm text-[var(--text-muted)]">No normalized subjects added yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--border)]">
                      {data.subjects.map((sub) => (
                        <div key={sub.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-semibold text-[var(--text)]">
                              {sub.name}{' '}
                              {sub.code && <span className="text-xs font-mono text-[var(--accent-text)]">· {sub.code}</span>}
                            </p>
                            <p className="text-xs text-[var(--text-muted)]">{sub.courseName}</p>
                          </div>
                          <IconButton
                            label={`Delete subject ${sub.name}`}
                            className="h-8 w-8 hover:text-[var(--danger)]"
                            onClick={() =>
                              void runMutation(
                                () => portalApi.adminAcademics.deleteSubject(token, sub.id),
                                'Subject deleted',
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </IconButton>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              <div className="space-y-4">
                <Card className="p-5">
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      void runMutation(
                        () =>
                          portalApi.adminAcademics.createClassroom(token, {
                            ...roomForm,
                            capacity: Number(roomForm.capacity || 45),
                          }),
                        `Classroom "${roomForm.roomName}" added`,
                      ).then(() => setRoomForm((p) => ({ ...p, roomName: '' })));
                    }}
                    className="space-y-3"
                  >
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Add Physical Classroom</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="room-name" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Room Name
                        </label>
                        <input
                          id="room-name"
                          required
                          value={roomForm.roomName}
                          onChange={(e) => setRoomForm({ ...roomForm, roomName: e.target.value })}
                          placeholder="Room 101"
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="room-bldg" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Campus / Wing
                        </label>
                        <input
                          id="room-bldg"
                          value={roomForm.building}
                          onChange={(e) => setRoomForm({ ...roomForm, building: e.target.value })}
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="room-cap" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Seats
                        </label>
                        <input
                          id="room-cap"
                          type="number"
                          min={1}
                          max={500}
                          value={roomForm.capacity}
                          onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
                          className={`${fieldClass} tabular-nums`}
                        />
                      </div>
                    </div>
                    <Button type="submit" size="sm" disabled={busy} loading={busy}>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Classroom</span>
                    </Button>
                  </form>
                </Card>

                <Card className="overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[var(--text)]">Classrooms</h3>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">{data.classrooms.length}</span>
                  </div>
                  {data.classrooms.length === 0 ? (
                    <p className="p-5 text-sm text-[var(--text-muted)]">No classrooms added yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--border)]">
                      {data.classrooms.map((rm) => (
                        <div key={rm.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-semibold text-[var(--text)]">{rm.roomName}</p>
                            <p className="text-xs text-[var(--text-muted)] tabular-nums">
                              {rm.building} · {rm.capacity} seats
                            </p>
                          </div>
                          <IconButton
                            label={`Delete classroom ${rm.roomName}`}
                            className="h-8 w-8 hover:text-[var(--danger)]"
                            onClick={() =>
                              void runMutation(
                                () => portalApi.adminAcademics.deleteClassroom(token, rm.id),
                                'Classroom deleted',
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </IconButton>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}

          {/* 3. STUDENT ENROLLMENTS & FACULTY ASSIGNMENTS */}
          {view === 'assignments' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <Card className="p-5">
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      void runMutation(
                        () => portalApi.adminAcademics.enrollStudent(token, enrollForm),
                        'Student enrolled in batch',
                      );
                    }}
                    className="space-y-3"
                  >
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Enroll Student in Batch</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="enr-student" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Student Account
                        </label>
                        <select
                          id="enr-student"
                          required
                          value={enrollForm.studentId}
                          onChange={(e) => setEnrollForm({ ...enrollForm, studentId: e.target.value })}
                          className={fieldClass}
                        >
                          <option value="">Select student...</option>
                          {data.students.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.fullName} ({st.admissionNumber})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="enr-batch" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Target Batch
                        </label>
                        <select
                          id="enr-batch"
                          required
                          value={enrollForm.batchId}
                          onChange={(e) => setEnrollForm({ ...enrollForm, batchId: e.target.value })}
                          className={fieldClass}
                        >
                          <option value="">Select batch...</option>
                          {data.batches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busy || !enrollForm.studentId || !enrollForm.batchId}
                      loading={busy}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save Enrollment</span>
                    </Button>
                  </form>
                </Card>

                <Card className="overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[var(--text)]">Batch Enrollments</h3>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">{data.enrollments.length}</span>
                  </div>
                  {data.enrollments.length === 0 ? (
                    <p className="p-5 text-sm text-[var(--text-muted)]">No student batch enrollments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--border)] max-h-96 overflow-y-auto">
                      {data.enrollments.map((en) => (
                        <div key={en.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-semibold text-[var(--text)]">
                              {en.studentName}{' '}
                              <span className="text-xs font-mono text-[var(--text-muted)]">{en.admissionNumber}</span>
                            </p>
                            <p className="text-xs text-[var(--text-muted)]">
                              {en.batchName} · {en.status} · Joined {en.joinedAt}
                            </p>
                          </div>
                          <IconButton
                            label={`Remove enrollment for ${en.studentName}`}
                            className="h-8 w-8 hover:text-[var(--danger)]"
                            onClick={() =>
                              void runMutation(
                                () => portalApi.adminAcademics.removeEnrollment(token, en.id),
                                'Enrollment removed',
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </IconButton>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              <div className="space-y-4">
                <Card className="p-5">
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      void runMutation(
                        () => portalApi.adminAcademics.assignFaculty(token, assignForm),
                        'Faculty assigned to batch & subject',
                      );
                    }}
                    className="space-y-3"
                  >
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">
                      Assign Faculty to Batch &amp; Subject
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="asg-fac" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Faculty Member
                        </label>
                        <select
                          id="asg-fac"
                          required
                          value={assignForm.facultyId}
                          onChange={(e) => setAssignForm({ ...assignForm, facultyId: e.target.value })}
                          className={fieldClass}
                        >
                          <option value="">Select faculty...</option>
                          {data.faculty.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.displayName} ({f.subject})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="asg-batch" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Batch
                        </label>
                        <select
                          id="asg-batch"
                          required
                          value={assignForm.batchId}
                          onChange={(e) => setAssignForm({ ...assignForm, batchId: e.target.value })}
                          className={fieldClass}
                        >
                          <option value="">Select batch...</option>
                          {data.batches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="asg-sub" className="block text-xs font-medium text-[var(--text)] mb-1">
                          Subject
                        </label>
                        <select
                          id="asg-sub"
                          required
                          value={assignForm.subjectId}
                          onChange={(e) => setAssignForm({ ...assignForm, subjectId: e.target.value })}
                          className={fieldClass}
                        >
                          <option value="">Select subject...</option>
                          {data.subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.courseName})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busy || !assignForm.facultyId || !assignForm.batchId || !assignForm.subjectId}
                      loading={busy}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Assign Faculty</span>
                    </Button>
                  </form>
                </Card>

                <Card className="overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[var(--text)]">Faculty Assignments</h3>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">{data.assignments.length}</span>
                  </div>
                  {data.assignments.length === 0 ? (
                    <p className="p-5 text-sm text-[var(--text-muted)]">No faculty assignments created yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--border)] max-h-96 overflow-y-auto">
                      {data.assignments.map((a) => (
                        <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-semibold text-[var(--text)]">{a.facultyName}</p>
                            <p className="text-xs text-[var(--text-muted)]">
                              {a.batchName} · {a.subjectName}
                            </p>
                          </div>
                          <IconButton
                            label={`Remove assignment for ${a.facultyName}`}
                            className="h-8 w-8 hover:text-[var(--danger)]"
                            onClick={() =>
                              void runMutation(
                                () => portalApi.adminAcademics.removeAssignment(token, a.id),
                                'Faculty assignment removed',
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </IconButton>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}

          {/* 4. WEEKLY TIMETABLE */}
          {view === 'timetable' && (
            <div className="space-y-6">
              <Card className="p-5">
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void runMutation(
                      () =>
                        portalApi.adminAcademics.createClassSession(token, {
                          ...slotForm,
                          dayOfWeek: Number(slotForm.dayOfWeek),
                          classroomId: slotForm.classroomId || null,
                        }),
                      'Classroom session scheduled',
                    );
                  }}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">
                      Schedule Weekly Class Session (Conflict-Checked)
                    </h2>
                    <span className="text-xs text-[var(--text-muted)]">
                      Prevents overlapping batches, faculty, and classrooms
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label htmlFor="tt-batch" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Batch
                      </label>
                      <select
                        id="tt-batch"
                        required
                        value={slotForm.batchId}
                        onChange={(e) => setSlotForm({ ...slotForm, batchId: e.target.value })}
                        className={fieldClass}
                      >
                        <option value="">Select batch...</option>
                        {data.batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="tt-subject" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Subject
                      </label>
                      <select
                        id="tt-subject"
                        required
                        value={slotForm.subjectId}
                        onChange={(e) => setSlotForm({ ...slotForm, subjectId: e.target.value })}
                        className={fieldClass}
                      >
                        <option value="">Select subject...</option>
                        {data.subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.courseName})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="tt-faculty" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Faculty
                      </label>
                      <select
                        id="tt-faculty"
                        required
                        value={slotForm.facultyId}
                        onChange={(e) => setSlotForm({ ...slotForm, facultyId: e.target.value })}
                        className={fieldClass}
                      >
                        <option value="">Select faculty...</option>
                        {data.faculty.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.displayName} ({f.subject})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="tt-room" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Classroom
                      </label>
                      <select
                        id="tt-room"
                        value={slotForm.classroomId}
                        onChange={(e) => setSlotForm({ ...slotForm, classroomId: e.target.value })}
                        className={fieldClass}
                      >
                        <option value="">Default room</option>
                        {data.classrooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.roomName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="tt-day" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Weekday
                      </label>
                      <select
                        id="tt-day"
                        value={slotForm.dayOfWeek}
                        onChange={(e) => setSlotForm({ ...slotForm, dayOfWeek: e.target.value })}
                        className={fieldClass}
                      >
                        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                          <option key={d} value={String(d)}>
                            {DAY_NAMES[d]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="tt-start" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Start Time
                      </label>
                      <input
                        id="tt-start"
                        type="time"
                        required
                        value={slotForm.startTime}
                        onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
                        className={`${fieldClass} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor="tt-end" className="block text-xs font-medium text-[var(--text)] mb-1">
                        End Time
                      </label>
                      <input
                        id="tt-end"
                        type="time"
                        required
                        value={slotForm.endTime}
                        onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
                        className={`${fieldClass} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor="tt-note" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Topic / Note (Optional)
                      </label>
                      <input
                        id="tt-note"
                        value={slotForm.topicNote}
                        onChange={(e) => setSlotForm({ ...slotForm, topicNote: e.target.value })}
                        placeholder="Electrostatics / DPP review"
                        className={fieldClass}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={busy || !slotForm.batchId || !slotForm.subjectId || !slotForm.facultyId}
                    loading={busy}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Class Session</span>
                  </Button>
                </form>
              </Card>

              <Card className="overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-sm font-bold text-[var(--text)]">Master Weekly Timetable</h3>
                  <select
                    aria-label="Filter timetable by batch"
                    value={timetableBatchFilter}
                    onChange={(e) => setTimetableBatchFilter(e.target.value)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)]"
                  >
                    <option value="ALL">All Batches ({data.classSessions.length})</option>
                    {data.batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredSlots.length === 0 ? (
                  <p className="p-6 text-sm text-[var(--text-muted)]">
                    No weekly class sessions scheduled for this selection.
                  </p>
                ) : (
                  <Table className="rounded-none border-0">
                    <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Day & Time</th>
                        <th className="px-4 py-2.5 font-medium">Batch</th>
                        <th className="px-4 py-2.5 font-medium">Subject</th>
                        <th className="px-4 py-2.5 font-medium">Faculty</th>
                        <th className="px-4 py-2.5 font-medium">Room</th>
                        <th className="px-4 py-2.5 font-medium text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {filteredSlots.map((slot) => (
                        <tr key={slot.id} className="hover:bg-[var(--surface-raised)]/50">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-semibold text-[var(--text)]">{DAY_SHORT_NAMES[slot.dayOfWeek]}</span>{' '}
                            <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                              {formatTimeDisplay(slot.startTime)} – {formatTimeDisplay(slot.endTime)}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium text-[var(--text)]">{slot.batchName}</td>
                          <td className="px-4 py-3 text-[var(--text)]">
                            {slot.subjectName}
                            {slot.topicNote && <span className="block text-xs text-[var(--text-muted)]">{slot.topicNote}</span>}
                          </td>
                          <td className="px-4 py-3 text-[var(--text-muted)]">{slot.facultyName}</td>
                          <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{slot.roomName}</td>
                          <td className="px-4 py-3 text-right">
                            <IconButton
                              label={`Remove ${slot.subjectName} slot`}
                              className="h-8 w-8 hover:text-[var(--danger)] ml-auto"
                              onClick={() =>
                                void runMutation(
                                  () => portalApi.adminAcademics.deleteClassSession(token, slot.id),
                                  'Class session deleted',
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </IconButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            </div>
          )}

          {/* 5. BATCH-SCOPED NOTICES */}
          {view === 'notices' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-5 p-5 h-fit">
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void runMutation(
                      () =>
                        portalApi.adminAcademics.createBatchNotice(token, {
                          ...noticeForm,
                          batchId: noticeForm.batchId || null,
                          isPublished: true,
                        }),
                      'Announcement published',
                    ).then(() =>
                      setNoticeForm({
                        title: '',
                        body: '',
                        batchId: '',
                        audience: 'students',
                        priority: 'normal',
                      }),
                    );
                  }}
                  className="space-y-3"
                >
                  <h2 className="font-display text-sm font-bold text-[var(--text)]">
                    Publish Batch or Portal Announcement
                  </h2>
                  <div>
                    <label htmlFor="bn-title" className="block text-xs font-medium text-[var(--text)] mb-1">
                      Title
                    </label>
                    <input
                      id="bn-title"
                      required
                      value={noticeForm.title}
                      onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                      placeholder="Extra Organic Chemistry Revision"
                      className={fieldClass}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="bn-batch" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Target Batch (Optional)
                      </label>
                      <select
                        id="bn-batch"
                        value={noticeForm.batchId}
                        onChange={(e) => setNoticeForm({ ...noticeForm, batchId: e.target.value })}
                        className={fieldClass}
                      >
                        <option value="">All Selected Audience</option>
                        {data.batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            Batch: {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="bn-priority" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Priority
                      </label>
                      <select
                        id="bn-priority"
                        value={noticeForm.priority}
                        onChange={(e) =>
                          setNoticeForm({ ...noticeForm, priority: e.target.value as 'normal' | 'important' | 'urgent' })
                        }
                        className={fieldClass}
                      >
                        <option value="normal">Normal</option>
                        <option value="important">Important</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>
                  </div>
                  {!noticeForm.batchId && (
                    <div>
                      <label htmlFor="bn-audience" className="block text-xs font-medium text-[var(--text)] mb-1">
                        Audience
                      </label>
                      <select
                        id="bn-audience"
                        value={noticeForm.audience}
                        onChange={(e) =>
                          setNoticeForm({ ...noticeForm, audience: e.target.value as 'all' | 'students' | 'faculty' })
                        }
                        className={fieldClass}
                      >
                        <option value="students">Students Only (Private)</option>
                        <option value="faculty">Faculty Only (Private)</option>
                        <option value="all">Public Website & Portals</option>
                      </select>
                    </div>
                  )}
                  <div>
                    <label htmlFor="bn-body" className="block text-xs font-medium text-[var(--text)] mb-1">
                      Message
                    </label>
                    <textarea
                      id="bn-body"
                      required
                      rows={3}
                      value={noticeForm.body}
                      onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })}
                      placeholder="Class details, room number, and preparation instructions..."
                      className={fieldClass}
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={busy} loading={busy}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Publish Announcement</span>
                  </Button>
                </form>
              </Card>

              <Card className="lg:col-span-7 overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[var(--text)]">Recent Announcements</h3>
                  <span className="text-xs text-[var(--text-muted)] tabular-nums">{data.notices.length}</span>
                </div>
                {data.notices.length === 0 ? (
                  <p className="p-5 text-sm text-[var(--text-muted)]">No announcements published yet.</p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {data.notices.map((n) => (
                      <div key={n.id} className="px-5 py-4 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-sm text-[var(--text)]">{n.title}</p>
                            {n.priority === 'urgent' ? (
                              <Badge tone="danger">Urgent</Badge>
                            ) : n.priority === 'important' ? (
                              <Badge tone="warning">Important</Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed">{n.body}</p>
                          <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                            {n.batchName ? `Batch: ${n.batchName}` : `Audience: ${n.audience}`} · Priority: {n.priority || 'normal'} ·{' '}
                            {n.publishedAt.slice(0, 10)}
                          </p>
                        </div>
                        <IconButton
                          label={`Delete notice ${n.title}`}
                          className="h-8 w-8 hover:text-[var(--danger)] shrink-0"
                          onClick={() =>
                            void runMutation(
                              () => portalApi.adminAcademics.deleteBatchNotice(token, n.id),
                              'Notice deleted',
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
