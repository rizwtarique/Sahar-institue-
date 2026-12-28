import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Bell, BookOpen, Calendar, Layers, Plus, Trash2, Users } from 'lucide-react';
import { DAY_NAMES, DAY_SHORT_NAMES, formatTimeDisplay } from '../../lib/academicValidation';
import { portalApi } from '../../lib/portalApi';
import type { AdminAcademicsBootstrap } from '../../lib/portalTypes';

type SubView = 'batches' | 'subjects' | 'assignments' | 'timetable' | 'notices';

interface AdminAcademicsManagerProps {
  token: string;
  initialView?: SubView;
  onNotify: (msg: string) => void;
}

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

  // Forms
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
        <div className="flex flex-wrap gap-1 rounded-lg bg-[#F7F3FF] p-1 border border-[#E8E3EF]">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                view === id
                  ? 'bg-[#5420B8] text-white'
                  : 'text-[#6B6675] hover:text-[#171321]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {data && (
          <p className="text-xs text-[#6B6675] tabular-nums">
            {data.batches.length} batches · {data.subjects.length} subjects · {data.classSessions.length} weekly slots
          </p>
        )}
      </div>

      {data?.migrationNote && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Database notice:</strong> {data.migrationNote}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* 1. ACADEMIC SESSIONS & BATCHES */}
          {view === 'batches' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-6">
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void runMutation(
                      () => portalApi.adminAcademics.createSession(token, sessionForm),
                      `Academic session "${sessionForm.name}" created`,
                    );
                  }}
                  className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-3"
                >
                  <h2 className="font-display text-sm font-bold text-[#171321]">New Academic Session</h2>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <label htmlFor="sess-name" className="block text-xs font-medium text-[#171321] mb-1">
                        Session Name
                      </label>
                      <input
                        id="sess-name"
                        required
                        value={sessionForm.name}
                        onChange={(e) => setSessionForm({ ...sessionForm, name: e.target.value })}
                        placeholder="2026-27"
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="sess-start" className="block text-xs font-medium text-[#171321] mb-1">
                        Start Date
                      </label>
                      <input
                        id="sess-start"
                        type="date"
                        required
                        value={sessionForm.startDate}
                        onChange={(e) => setSessionForm({ ...sessionForm, startDate: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="sess-end" className="block text-xs font-medium text-[#171321] mb-1">
                        End Date
                      </label>
                      <input
                        id="sess-end"
                        type="date"
                        required
                        value={sessionForm.endDate}
                        onChange={(e) => setSessionForm({ ...sessionForm, endDate: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#6B6675]">
                    <input
                      type="checkbox"
                      checked={sessionForm.isCurrent}
                      onChange={(e) => setSessionForm({ ...sessionForm, isCurrent: e.target.checked })}
                      className="rounded border-[#E8E3EF]"
                    />
                    Mark as current active academic session
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Session
                  </button>
                </form>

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
                  className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-3"
                >
                  <h2 className="font-display text-sm font-bold text-[#171321]">Create Classroom Batch</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="batch-course" className="block text-xs font-medium text-[#171321] mb-1">
                        Course Program
                      </label>
                      <select
                        id="batch-course"
                        required
                        value={batchForm.courseId}
                        onChange={(e) => setBatchForm({ ...batchForm, courseId: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                      <label htmlFor="batch-session" className="block text-xs font-medium text-[#171321] mb-1">
                        Academic Session
                      </label>
                      <select
                        id="batch-session"
                        value={batchForm.sessionId}
                        onChange={(e) => setBatchForm({ ...batchForm, sessionId: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                      <label htmlFor="batch-name" className="block text-xs font-medium text-[#171321] mb-1">
                        Batch Name
                      </label>
                      <input
                        id="batch-name"
                        required
                        value={batchForm.name}
                        onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
                        placeholder="JEE Alpha 2027"
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="batch-code" className="block text-xs font-medium text-[#171321] mb-1">
                        Batch Code
                      </label>
                      <input
                        id="batch-code"
                        value={batchForm.batchCode}
                        onChange={(e) => setBatchForm({ ...batchForm, batchCode: e.target.value })}
                        placeholder="JEE-A-27"
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label htmlFor="batch-room" className="block text-xs font-medium text-[#171321] mb-1">
                        Default Room
                      </label>
                      <input
                        id="batch-room"
                        value={batchForm.roomDefault}
                        onChange={(e) => setBatchForm({ ...batchForm, roomDefault: e.target.value })}
                        placeholder="Room 101"
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="batch-cap" className="block text-xs font-medium text-[#171321] mb-1">
                        Capacity
                      </label>
                      <input
                        id="batch-cap"
                        type="number"
                        min={1}
                        max={500}
                        value={batchForm.capacity}
                        onChange={(e) => setBatchForm({ ...batchForm, capacity: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !batchForm.courseId}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Create Batch
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 space-y-6">
                <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E8E3EF] flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#171321]">Academic Sessions</h2>
                    <span className="text-xs text-[#6B6675] tabular-nums">{data.sessions.length} total</span>
                  </div>
                  {data.sessions.length === 0 ? (
                    <p className="p-5 text-sm text-[#6B6675]">No academic sessions created yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E8E3EF]">
                      {data.sessions.map((s) => (
                        <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-semibold text-[#171321]">
                              {s.name} {s.isCurrent && <span className="text-xs font-medium text-[#5420B8]">· Current</span>}
                            </p>
                            <p className="text-xs text-[#6B6675] font-mono tabular-nums">
                              {s.startDate} to {s.endDate} · {s.status}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {!s.isCurrent && (
                              <button
                                type="button"
                                onClick={() =>
                                  void runMutation(
                                    () => portalApi.adminAcademics.updateSession(token, s.id, { isCurrent: true }),
                                    `${s.name} set as current session`,
                                  )
                                }
                                className="text-xs font-semibold text-[#5420B8] hover:underline cursor-pointer"
                              >
                                Set Current
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Delete session ${s.name}`}
                              onClick={() =>
                                void runMutation(
                                  () => portalApi.adminAcademics.deleteSession(token, s.id),
                                  'Session deleted',
                                )
                              }
                              className="p-1.5 rounded-lg text-[#6B6675] hover:text-[#B42318] hover:bg-[#B42318]/5 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-x-auto">
                  <div className="px-5 py-4 border-b border-[#E8E3EF] flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#171321]">Classroom Batches</h2>
                    <span className="text-xs text-[#6B6675] tabular-nums">{data.batches.length} batches</span>
                  </div>
                  {data.batches.length === 0 ? (
                    <p className="p-5 text-sm text-[#6B6675]">Create your first course batch to assign faculty and students.</p>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E8E3EF] bg-[#FAF8FE] text-xs text-[#6B6675]">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">Batch</th>
                          <th className="px-4 py-2.5 font-medium">Course & Session</th>
                          <th className="px-4 py-2.5 font-medium text-right">Enrolled</th>
                          <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E3EF]">
                        {data.batches.map((b) => (
                          <tr key={b.id} className="hover:bg-[#FAF8FE]">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#171321]">{b.name}</p>
                              <p className="text-xs text-[#6B6675] font-mono tabular-nums">
                                {b.batchCode || 'No code'} · {b.roomDefault || 'Room TBD'}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-xs text-[#6B6675]">
                              <p className="text-[#171321] font-medium">{b.courseName}</p>
                              <p>{b.sessionName || 'No session'} · {b.status}</p>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-[#171321] tabular-nums">
                              {b.enrolledCount} / {b.capacity}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                aria-label={`Delete batch ${b.name}`}
                                onClick={() =>
                                  void runMutation(
                                    () => portalApi.adminAcademics.deleteBatch(token, b.id),
                                    `Batch "${b.name}" deleted`,
                                  )
                                }
                                className="p-1.5 rounded-lg text-[#6B6675] hover:text-[#B42318] hover:bg-[#B42318]/5 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. SUBJECTS & CLASSROOMS */}
          {view === 'subjects' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void runMutation(
                      () => portalApi.adminAcademics.createSubject(token, subjectForm),
                      `Subject "${subjectForm.name}" added`,
                    ).then(() => setSubjectForm((p) => ({ ...p, name: '', code: '' })));
                  }}
                  className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-3"
                >
                  <h2 className="font-display text-sm font-bold text-[#171321]">Add Normalized Subject</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-3">
                      <label htmlFor="sub-course" className="block text-xs font-medium text-[#171321] mb-1">
                        Course
                      </label>
                      <select
                        id="sub-course"
                        required
                        value={subjectForm.courseId}
                        onChange={(e) => setSubjectForm({ ...subjectForm, courseId: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                      <label htmlFor="sub-name" className="block text-xs font-medium text-[#171321] mb-1">
                        Subject Name
                      </label>
                      <input
                        id="sub-name"
                        required
                        value={subjectForm.name}
                        onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                        placeholder="Physics"
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="sub-code" className="block text-xs font-medium text-[#171321] mb-1">
                        Code
                      </label>
                      <input
                        id="sub-code"
                        value={subjectForm.code}
                        onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                        placeholder="PHY-11"
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono uppercase"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !subjectForm.courseId}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Subject
                  </button>
                </form>

                <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#E8E3EF] flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[#171321]">Subjects Directory</h3>
                    <span className="text-xs text-[#6B6675] tabular-nums">{data.subjects.length}</span>
                  </div>
                  {data.subjects.length === 0 ? (
                    <p className="p-5 text-sm text-[#6B6675]">No normalized subjects added yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E8E3EF]">
                      {data.subjects.map((sub) => (
                        <div key={sub.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-semibold text-[#171321]">
                              {sub.name} {sub.code && <span className="text-xs font-mono text-[#5420B8]">· {sub.code}</span>}
                            </p>
                            <p className="text-xs text-[#6B6675]">{sub.courseName}</p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Delete subject ${sub.name}`}
                            onClick={() =>
                              void runMutation(
                                () => portalApi.adminAcademics.deleteSubject(token, sub.id),
                                'Subject deleted',
                              )
                            }
                            className="p-1.5 rounded-lg text-[#6B6675] hover:text-[#B42318] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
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
                  className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-3"
                >
                  <h2 className="font-display text-sm font-bold text-[#171321]">Add Physical Classroom</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="room-name" className="block text-xs font-medium text-[#171321] mb-1">
                        Room Name
                      </label>
                      <input
                        id="room-name"
                        required
                        value={roomForm.roomName}
                        onChange={(e) => setRoomForm({ ...roomForm, roomName: e.target.value })}
                        placeholder="Room 101"
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="room-bldg" className="block text-xs font-medium text-[#171321] mb-1">
                        Campus / Wing
                      </label>
                      <input
                        id="room-bldg"
                        value={roomForm.building}
                        onChange={(e) => setRoomForm({ ...roomForm, building: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="room-cap" className="block text-xs font-medium text-[#171321] mb-1">
                        Seats
                      </label>
                      <input
                        id="room-cap"
                        type="number"
                        min={1}
                        max={500}
                        value={roomForm.capacity}
                        onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Classroom
                  </button>
                </form>

                <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#E8E3EF] flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[#171321]">Classrooms</h3>
                    <span className="text-xs text-[#6B6675] tabular-nums">{data.classrooms.length}</span>
                  </div>
                  {data.classrooms.length === 0 ? (
                    <p className="p-5 text-sm text-[#6B6675]">No classrooms added yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E8E3EF]">
                      {data.classrooms.map((rm) => (
                        <div key={rm.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-semibold text-[#171321]">{rm.roomName}</p>
                            <p className="text-xs text-[#6B6675] tabular-nums">
                              {rm.building} · {rm.capacity} seats
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Delete classroom ${rm.roomName}`}
                            onClick={() =>
                              void runMutation(
                                () => portalApi.adminAcademics.deleteClassroom(token, rm.id),
                                'Classroom deleted',
                              )
                            }
                            className="p-1.5 rounded-lg text-[#6B6675] hover:text-[#B42318] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 3. STUDENT ENROLLMENTS & FACULTY ASSIGNMENTS */}
          {view === 'assignments' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void runMutation(
                      () => portalApi.adminAcademics.enrollStudent(token, enrollForm),
                      'Student enrolled in batch',
                    );
                  }}
                  className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-3"
                >
                  <h2 className="font-display text-sm font-bold text-[#171321]">Enroll Student in Batch</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="enr-student" className="block text-xs font-medium text-[#171321] mb-1">
                        Student Account
                      </label>
                      <select
                        id="enr-student"
                        required
                        value={enrollForm.studentId}
                        onChange={(e) => setEnrollForm({ ...enrollForm, studentId: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                      <label htmlFor="enr-batch" className="block text-xs font-medium text-[#171321] mb-1">
                        Target Batch
                      </label>
                      <select
                        id="enr-batch"
                        required
                        value={enrollForm.batchId}
                        onChange={(e) => setEnrollForm({ ...enrollForm, batchId: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                  <button
                    type="submit"
                    disabled={busy || !enrollForm.studentId || !enrollForm.batchId}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Save Enrollment
                  </button>
                </form>

                <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#E8E3EF] flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[#171321]">Batch Enrollments</h3>
                    <span className="text-xs text-[#6B6675] tabular-nums">{data.enrollments.length}</span>
                  </div>
                  {data.enrollments.length === 0 ? (
                    <p className="p-5 text-sm text-[#6B6675]">No student batch enrollments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E8E3EF] max-h-96 overflow-y-auto">
                      {data.enrollments.map((en) => (
                        <div key={en.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-semibold text-[#171321]">
                              {en.studentName}{' '}
                              <span className="text-xs font-mono text-[#6B6675]">{en.admissionNumber}</span>
                            </p>
                            <p className="text-xs text-[#6B6675]">
                              {en.batchName} · {en.status} · Joined {en.joinedAt}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove enrollment for ${en.studentName}`}
                            onClick={() =>
                              void runMutation(
                                () => portalApi.adminAcademics.removeEnrollment(token, en.id),
                                'Enrollment removed',
                              )
                            }
                            className="p-1.5 rounded-lg text-[#6B6675] hover:text-[#B42318] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void runMutation(
                      () => portalApi.adminAcademics.assignFaculty(token, assignForm),
                      'Faculty assigned to batch & subject',
                    );
                  }}
                  className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-3"
                >
                  <h2 className="font-display text-sm font-bold text-[#171321]">Assign Faculty to Batch & Subject</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="asg-fac" className="block text-xs font-medium text-[#171321] mb-1">
                        Faculty Member
                      </label>
                      <select
                        id="asg-fac"
                        required
                        value={assignForm.facultyId}
                        onChange={(e) => setAssignForm({ ...assignForm, facultyId: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                      <label htmlFor="asg-batch" className="block text-xs font-medium text-[#171321] mb-1">
                        Batch
                      </label>
                      <select
                        id="asg-batch"
                        required
                        value={assignForm.batchId}
                        onChange={(e) => setAssignForm({ ...assignForm, batchId: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                      <label htmlFor="asg-sub" className="block text-xs font-medium text-[#171321] mb-1">
                        Subject
                      </label>
                      <select
                        id="asg-sub"
                        required
                        value={assignForm.subjectId}
                        onChange={(e) => setAssignForm({ ...assignForm, subjectId: e.target.value })}
                        className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                  <button
                    type="submit"
                    disabled={busy || !assignForm.facultyId || !assignForm.batchId || !assignForm.subjectId}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Assign Faculty
                  </button>
                </form>

                <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#E8E3EF] flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[#171321]">Faculty Assignments</h3>
                    <span className="text-xs text-[#6B6675] tabular-nums">{data.assignments.length}</span>
                  </div>
                  {data.assignments.length === 0 ? (
                    <p className="p-5 text-sm text-[#6B6675]">No faculty assignments created yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E8E3EF] max-h-96 overflow-y-auto">
                      {data.assignments.map((a) => (
                        <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-semibold text-[#171321]">{a.facultyName}</p>
                            <p className="text-xs text-[#6B6675]">
                              {a.batchName} · {a.subjectName}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove assignment for ${a.facultyName}`}
                            onClick={() =>
                              void runMutation(
                                () => portalApi.adminAcademics.removeAssignment(token, a.id),
                                'Faculty assignment removed',
                              )
                            }
                            className="p-1.5 rounded-lg text-[#6B6675] hover:text-[#B42318] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 4. WEEKLY TIMETABLE */}
          {view === 'timetable' && (
            <div className="space-y-6">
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
                className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-[#171321]">
                    Schedule Weekly Class Session (Conflict-Checked)
                  </h2>
                  <span className="text-xs text-[#6B6675]">
                    Prevents overlapping batches, faculty, and classrooms
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="tt-batch" className="block text-xs font-medium text-[#171321] mb-1">
                      Batch
                    </label>
                    <select
                      id="tt-batch"
                      required
                      value={slotForm.batchId}
                      onChange={(e) => setSlotForm({ ...slotForm, batchId: e.target.value })}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                    <label htmlFor="tt-subject" className="block text-xs font-medium text-[#171321] mb-1">
                      Subject
                    </label>
                    <select
                      id="tt-subject"
                      required
                      value={slotForm.subjectId}
                      onChange={(e) => setSlotForm({ ...slotForm, subjectId: e.target.value })}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                    <label htmlFor="tt-faculty" className="block text-xs font-medium text-[#171321] mb-1">
                      Faculty
                    </label>
                    <select
                      id="tt-faculty"
                      required
                      value={slotForm.facultyId}
                      onChange={(e) => setSlotForm({ ...slotForm, facultyId: e.target.value })}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                    <label htmlFor="tt-room" className="block text-xs font-medium text-[#171321] mb-1">
                      Classroom
                    </label>
                    <select
                      id="tt-room"
                      value={slotForm.classroomId}
                      onChange={(e) => setSlotForm({ ...slotForm, classroomId: e.target.value })}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                    <label htmlFor="tt-day" className="block text-xs font-medium text-[#171321] mb-1">
                      Weekday
                    </label>
                    <select
                      id="tt-day"
                      value={slotForm.dayOfWeek}
                      onChange={(e) => setSlotForm({ ...slotForm, dayOfWeek: e.target.value })}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                        <option key={d} value={String(d)}>
                          {DAY_NAMES[d]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="tt-start" className="block text-xs font-medium text-[#171321] mb-1">
                      Start Time
                    </label>
                    <input
                      id="tt-start"
                      type="time"
                      required
                      value={slotForm.startTime}
                      onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="tt-end" className="block text-xs font-medium text-[#171321] mb-1">
                      End Time
                    </label>
                    <input
                      id="tt-end"
                      type="time"
                      required
                      value={slotForm.endTime}
                      onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="tt-note" className="block text-xs font-medium text-[#171321] mb-1">
                      Topic / Note (Optional)
                    </label>
                    <input
                      id="tt-note"
                      value={slotForm.topicNote}
                      onChange={(e) => setSlotForm({ ...slotForm, topicNote: e.target.value })}
                      placeholder="Electrostatics / DPP review"
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy || !slotForm.batchId || !slotForm.subjectId || !slotForm.facultyId}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Class Session
                </button>
              </form>

              <div className="rounded-xl border border-[#E8E3EF] bg-white overflow-x-auto">
                <div className="px-5 py-4 border-b border-[#E8E3EF] flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-sm font-bold text-[#171321]">Master Weekly Timetable</h3>
                  <select
                    aria-label="Filter timetable by batch"
                    value={timetableBatchFilter}
                    onChange={(e) => setTimetableBatchFilter(e.target.value)}
                    className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs font-medium text-[#171321]"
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
                  <p className="p-6 text-sm text-[#6B6675]">No weekly class sessions scheduled for this selection.</p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E8E3EF] bg-[#FAF8FE] text-xs text-[#6B6675]">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Day & Time</th>
                        <th className="px-4 py-2.5 font-medium">Batch</th>
                        <th className="px-4 py-2.5 font-medium">Subject</th>
                        <th className="px-4 py-2.5 font-medium">Faculty</th>
                        <th className="px-4 py-2.5 font-medium">Room</th>
                        <th className="px-4 py-2.5 font-medium text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E3EF]">
                      {filteredSlots.map((slot) => (
                        <tr key={slot.id} className="hover:bg-[#FAF8FE]">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-semibold text-[#171321]">{DAY_SHORT_NAMES[slot.dayOfWeek]}</span>{' '}
                            <span className="font-mono text-xs text-[#6B6675] tabular-nums">
                              {formatTimeDisplay(slot.startTime)} – {formatTimeDisplay(slot.endTime)}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium text-[#171321]">{slot.batchName}</td>
                          <td className="px-4 py-3 text-[#171321]">
                            {slot.subjectName}
                            {slot.topicNote && <span className="block text-xs text-[#6B6675]">{slot.topicNote}</span>}
                          </td>
                          <td className="px-4 py-3 text-[#6B6675]">{slot.facultyName}</td>
                          <td className="px-4 py-3 text-xs text-[#6B6675]">{slot.roomName}</td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              aria-label={`Remove ${slot.subjectName} slot`}
                              onClick={() =>
                                void runMutation(
                                  () => portalApi.adminAcademics.deleteClassSession(token, slot.id),
                                  'Class session deleted',
                                )
                              }
                              className="p-1.5 rounded-lg text-[#6B6675] hover:text-[#B42318] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* 5. BATCH-SCOPED NOTICES */}
          {view === 'notices' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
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
                className="lg:col-span-5 rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-3 h-fit"
              >
                <h2 className="font-display text-sm font-bold text-[#171321]">Publish Batch or Portal Announcement</h2>
                <div>
                  <label htmlFor="bn-title" className="block text-xs font-medium text-[#171321] mb-1">
                    Title
                  </label>
                  <input
                    id="bn-title"
                    required
                    value={noticeForm.title}
                    onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                    placeholder="Extra Organic Chemistry Revision"
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bn-batch" className="block text-xs font-medium text-[#171321] mb-1">
                      Target Batch (Optional)
                    </label>
                    <select
                      id="bn-batch"
                      value={noticeForm.batchId}
                      onChange={(e) => setNoticeForm({ ...noticeForm, batchId: e.target.value })}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                    <label htmlFor="bn-priority" className="block text-xs font-medium text-[#171321] mb-1">
                      Priority
                    </label>
                    <select
                      id="bn-priority"
                      value={noticeForm.priority}
                      onChange={(e) =>
                        setNoticeForm({ ...noticeForm, priority: e.target.value as 'normal' | 'important' | 'urgent' })
                      }
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
                    >
                      <option value="normal">Normal</option>
                      <option value="important">Important</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>
                {!noticeForm.batchId && (
                  <div>
                    <label htmlFor="bn-audience" className="block text-xs font-medium text-[#171321] mb-1">
                      Audience
                    </label>
                    <select
                      id="bn-audience"
                      value={noticeForm.audience}
                      onChange={(e) =>
                        setNoticeForm({ ...noticeForm, audience: e.target.value as 'all' | 'students' | 'faculty' })
                      }
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
                    >
                      <option value="students">Students Only (Private)</option>
                      <option value="faculty">Faculty Only (Private)</option>
                      <option value="all">Public Website & Portals</option>
                    </select>
                  </div>
                )}
                <div>
                  <label htmlFor="bn-body" className="block text-xs font-medium text-[#171321] mb-1">
                    Message
                  </label>
                  <textarea
                    id="bn-body"
                    required
                    rows={3}
                    value={noticeForm.body}
                    onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })}
                    placeholder="Class details, room number, and preparation instructions..."
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Publish Announcement
                </button>
              </form>

              <div className="lg:col-span-7 rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E8E3EF] flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#171321]">Recent Announcements</h3>
                  <span className="text-xs text-[#6B6675] tabular-nums">{data.notices.length}</span>
                </div>
                {data.notices.length === 0 ? (
                  <p className="p-5 text-sm text-[#6B6675]">No announcements published yet.</p>
                ) : (
                  <div className="divide-y divide-[#E8E3EF]">
                    {data.notices.map((n) => (
                      <div key={n.id} className="px-5 py-4 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#171321]">{n.title}</p>
                          <p className="mt-1 text-xs text-[#6B6675] leading-relaxed">{n.body}</p>
                          <p className="mt-1.5 text-[11px] text-[#6B6675]">
                            {n.batchName ? `Batch: ${n.batchName}` : `Audience: ${n.audience}`} · Priority: {n.priority || 'normal'} ·{' '}
                            {n.publishedAt.slice(0, 10)}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete notice ${n.title}`}
                          onClick={() =>
                            void runMutation(
                              () => portalApi.adminAcademics.deleteBatchNotice(token, n.id),
                              'Notice deleted',
                            )
                          }
                          className="p-1.5 rounded-lg text-[#6B6675] hover:text-[#B42318] shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
