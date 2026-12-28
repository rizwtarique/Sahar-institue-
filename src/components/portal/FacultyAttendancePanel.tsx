import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { formatTimeDisplay, getDayShortLabel } from '../../lib/academicValidation';
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABELS,
  getTodayIsoDate,
} from '../../lib/attendanceValidation';
import { portalApi } from '../../lib/portalApi';
import type {
  AttendanceStatus,
  FacultyAttendanceSheetResponse,
} from '../../lib/portalTypes';

interface FacultyAttendancePanelProps {
  token: string | null;
  initialSessionId?: string;
  onAuthError: (err: unknown, fallback: string) => void;
  onNavigate: (path: string) => void;
}

interface DraftMark {
  status: AttendanceStatus | null;
  remarks: string;
}

export function FacultyAttendancePanel({
  token,
  initialSessionId,
  onAuthError,
  onNavigate,
}: FacultyAttendancePanelProps) {
  const [batchId, setBatchId] = useState('');
  const [sessionId, setSessionId] = useState(initialSessionId || '');
  const [classDate, setClassDate] = useState(() => getTodayIsoDate());
  const [sheet, setSheet] = useState<FacultyAttendanceSheetResponse | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftMark>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (initialSessionId) {
      setSessionId(initialSessionId);
    }
  }, [initialSessionId]);

  const loadSheet = useCallback(
    async (opts?: { batchId?: string; sessionId?: string; date?: string }) => {
      setLoading(true);
      setErrorMessage('');
      try {
        const bId = opts?.batchId !== undefined ? opts.batchId : batchId;
        const sId = opts?.sessionId !== undefined ? opts.sessionId : sessionId;
        const dt = opts?.date !== undefined ? opts.date : classDate;
        const res = await portalApi.faculty.getAttendanceSheet(token, {
          batchId: bId || undefined,
          sessionId: sId || undefined,
          date: dt || undefined,
        });
        setSheet(res);
        if (res.selectedSessionId && res.selectedSessionId !== sId) {
          setSessionId(res.selectedSessionId);
        }
        const nextDrafts: Record<string, DraftMark> = {};
        for (const entry of res.entries) {
          nextDrafts[entry.studentId] = {
            status: entry.status,
            remarks: entry.remarks || '',
          };
        }
        setDrafts(nextDrafts);
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 403) {
          setErrorMessage(e.message || 'Access denied for this batch or class session.');
        } else {
          onAuthError(err, 'Unable to load attendance register.');
        }
      } finally {
        setLoading(false);
      }
    },
    [token, batchId, sessionId, classDate, onAuthError],
  );

  useEffect(() => {
    void loadSheet();
  }, [loadSheet]);

  const activeSession = useMemo(() => {
    if (!sheet) return null;
    return sheet.sessions.find((s) => s.id === (sessionId || sheet.selectedSessionId)) || null;
  }, [sheet, sessionId]);

  const counts = useMemo(() => {
    const entries = sheet?.entries || [];
    let present = 0;
    let late = 0;
    let absent = 0;
    let excused = 0;
    let unmarked = 0;
    for (const item of entries) {
      const st = drafts[item.studentId]?.status ?? null;
      if (st === 'present') present += 1;
      else if (st === 'late') late += 1;
      else if (st === 'absent') absent += 1;
      else if (st === 'excused') excused += 1;
      else unmarked += 1;
    }
    return { total: entries.length, present, late, absent, excused, unmarked };
  }, [sheet?.entries, drafts]);

  const markAllPresent = () => {
    if (!sheet) return;
    setDrafts((prev) => {
      const next = { ...prev };
      for (const entry of sheet.entries) {
        next[entry.studentId] = {
          status: 'present',
          remarks: prev[entry.studentId]?.remarks || '',
        };
      }
      return next;
    });
    setStatusMessage('');
  };

  const setStudentStatus = (studentId: string, status: AttendanceStatus) => {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        status,
        remarks: prev[studentId]?.remarks || '',
      },
    }));
    setStatusMessage('');
  };

  const setStudentRemarks = (studentId: string, remarks: string) => {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status ?? 'present',
        remarks,
      },
    }));
  };

  const handleSave = async () => {
    if (!sheet || !activeSession) return;
    const markedEntries = sheet.entries
      .map((entry) => {
        const draft = drafts[entry.studentId];
        if (!draft?.status) return null;
        return {
          studentId: entry.studentId,
          status: draft.status,
          remarks: draft.remarks.trim(),
        };
      })
      .filter((x): x is { studentId: string; status: AttendanceStatus; remarks: string } => x !== null);

    if (markedEntries.length === 0) {
      setErrorMessage('Select a status for at least one student before saving.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await portalApi.faculty.markAttendance(token, {
        classSessionId: activeSession.id,
        classDate,
        entries: markedEntries,
      });
      setStatusMessage(
        `Saved attendance for ${res.savedCount} student${res.savedCount === 1 ? '' : 's'} on ${res.classDate}.`,
      );
      await loadSheet({ batchId, sessionId: activeSession.id, date: classDate });
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {sheet?.migrationPending && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Database notice:</strong> Attendance marking requires database activation (`0009_attendance_system.sql`) by an administrator.
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318]"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-[#15803D]/30 bg-[#15803D]/5 px-4 py-3 text-sm text-[#15803D] font-medium"
        >
          {statusMessage}
        </div>
      )}

      {/* Session & Date Controls */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="text-xs text-[#6B6675] space-y-1">
            <span>Assigned Batch</span>
            <select
              value={batchId}
              onChange={(e) => {
                const nextBatch = e.target.value;
                setBatchId(nextBatch);
                setSessionId('');
                setStatusMessage('');
                void loadSheet({ batchId: nextBatch, sessionId: '', date: classDate });
              }}
              className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171321]"
            >
              <option value="">All Assigned Batches</option>
              {(sheet?.batches || []).map((b) => (
                <option key={b.batchId} value={b.batchId}>
                  {b.batchName} ({b.studentCount})
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-[#6B6675] space-y-1">
            <span>Scheduled Class Session</span>
            <select
              value={sessionId}
              onChange={(e) => {
                const nextSess = e.target.value;
                setSessionId(nextSess);
                setStatusMessage('');
                void loadSheet({ batchId, sessionId: nextSess, date: classDate });
              }}
              disabled={(sheet?.sessions || []).length === 0}
              className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171321] disabled:bg-[#FAF8FE]"
            >
              {(sheet?.sessions || []).length === 0 ? (
                <option value="">No scheduled sessions assigned</option>
              ) : (
                (sheet?.sessions || []).map((sess) => (
                  <option key={sess.id} value={sess.id}>
                    {getDayShortLabel(sess.dayOfWeek)} · {formatTimeDisplay(sess.startTime)} · {sess.subjectName} ({sess.batchName})
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="text-xs text-[#6B6675] space-y-1">
            <span>Class Date</span>
            <input
              type="date"
              value={classDate}
              onChange={(e) => {
                const nextDate = e.target.value;
                setClassDate(nextDate);
                setStatusMessage('');
                if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
                  void loadSheet({ batchId, sessionId, date: nextDate });
                }
              }}
              className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-mono text-[#171321] tabular-nums"
            />
          </label>
        </div>

        {activeSession && (
          <div className="pt-3 border-t border-[#E8E3EF] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#6B6675] flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#171321]">{activeSession.subjectName}</span>
              <span aria-hidden="true">·</span>
              <span>{activeSession.batchName}</span>
              <span aria-hidden="true">·</span>
              <span>{activeSession.roomName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatTimeDisplay(activeSession.startTime)} – {formatTimeDisplay(activeSession.endTime)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={markAllPresent}
                disabled={loading || (sheet?.entries || []).length === 0}
                className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                Mark All Present
              </button>
              <button
                type="button"
                onClick={() => void loadSheet()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Reload</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || loading || (sheet?.entries || []).length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save Attendance'}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Roster Marking Sheet */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-[#171321]">
            Student Attendance Register
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span className="text-[#15803D] font-semibold">Present: {counts.present}</span>
            <span className="text-[#B45309] font-semibold">Late: {counts.late}</span>
            <span className="text-[#B42318] font-semibold">Absent: {counts.absent}</span>
            <span className="text-[#5420B8] font-semibold">Excused: {counts.excused}</span>
            <span className="text-[#6B6675]">Unmarked: {counts.unmarked}</span>
          </div>
        </div>

        {loading && !sheet ? (
          <div className="space-y-2 border-t border-[#E8E3EF] pt-4" aria-label="Loading attendance roster">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 rounded bg-[#EDE5FF]/40 animate-pulse" />
            ))}
          </div>
        ) : !activeSession ? (
          <div className="py-10 text-center space-y-2 border-t border-[#E8E3EF]">
            <p className="text-sm font-medium text-[#171321]">No Class Sessions Available</p>
            <p className="text-xs text-[#6B6675] max-w-md mx-auto">
              Attendance is tied to your scheduled classroom sessions. Ask Admin to publish your timetable slots for your assigned batches.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/faculty/timetable')}
              className="mt-2 px-4 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
            >
              View Teaching Timetable
            </button>
          </div>
        ) : !sheet ? null : sheet.entries.length === 0 ? (
          <div className="py-10 text-center space-y-2 border-t border-[#E8E3EF]">
            <p className="text-sm font-medium text-[#171321]">No Active Students Enrolled</p>
            <p className="text-xs text-[#6B6675]">
              {activeSession.batchName} does not have any active enrolled students yet.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E8E3EF] border-t border-[#E8E3EF]">
            {sheet.entries.map((entry) => {
              const draft = drafts[entry.studentId] || { status: null, remarks: '' };
              return (
                <div
                  key={entry.studentId}
                  className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#171321]">{entry.fullName}</p>
                    <p className="text-xs text-[#6B6675] mt-0.5">
                      <span className="font-mono tabular-nums">{entry.admissionNumber}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>
                        {entry.program}
                        {entry.currentClass ? ` · ${entry.currentClass}` : ''}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
                    <div
                      role="group"
                      aria-label={`Attendance status for ${entry.fullName}`}
                      className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#FAF8FE] border border-[#E8E3EF]"
                    >
                      {ATTENDANCE_STATUSES.map((st) => {
                        const selected = draft.status === st;
                        const activeColor =
                          st === 'present'
                            ? 'bg-[#15803D] text-white'
                            : st === 'late'
                              ? 'bg-[#B45309] text-white'
                              : st === 'excused'
                                ? 'bg-[#5420B8] text-white'
                                : 'bg-[#B42318] text-white';
                        return (
                          <button
                            key={st}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setStudentStatus(entry.studentId, st)}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              selected
                                ? activeColor
                                : 'text-[#6B6675] hover:text-[#171321] hover:bg-white'
                            }`}
                          >
                            {ATTENDANCE_STATUS_LABELS[st]}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      maxLength={240}
                      value={draft.remarks}
                      onChange={(e) => setStudentRemarks(entry.studentId, e.target.value)}
                      placeholder="Optional remark"
                      aria-label={`Remarks for ${entry.fullName}`}
                      className="w-full sm:w-44 rounded-lg border border-[#E8E3EF] bg-white px-2.5 py-1.5 text-xs text-[#171321] placeholder:text-[#6B6675]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
