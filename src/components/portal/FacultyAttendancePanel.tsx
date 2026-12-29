import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { Button, Card, ErrorState, Skeleton, ToastBanner } from '../ui/DawnUI';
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
        <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)]">
          <strong>Database notice:</strong> Attendance marking requires database activation (`0009_attendance_system.sql`) by an administrator.
        </div>
      )}

      {errorMessage && <ErrorState message={errorMessage} />}

      {statusMessage && (
        <ToastBanner
          message={statusMessage}
          tone="success"
          onDismiss={() => setStatusMessage('')}
        />
      )}

      {/* Session & Date Controls */}
      <Card className="p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="text-xs text-[var(--text-muted)] space-y-1">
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
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
            >
              <option value="">All Assigned Batches</option>
              {(sheet?.batches || []).map((b) => (
                <option key={b.batchId} value={b.batchId}>
                  {b.batchName} ({b.studentCount})
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-[var(--text-muted)] space-y-1">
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
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] disabled:opacity-60 focus:border-[var(--sun-500)] focus:outline-none"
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

          <label className="text-xs text-[var(--text-muted)] space-y-1">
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
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono text-[var(--text)] tabular-nums focus:border-[var(--sun-500)] focus:outline-none"
            />
          </label>
        </div>

        {activeSession && (
          <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[var(--text)]">{activeSession.subjectName}</span>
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
              <Button
                variant="secondary"
                size="sm"
                onClick={markAllPresent}
                disabled={loading || (sheet?.entries || []).length === 0}
              >
                Mark All Present
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadSheet()}
                disabled={loading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Reload</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleSave()}
                disabled={saving || loading || (sheet?.entries || []).length === 0}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save Attendance'}</span>
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Roster Marking Sheet */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-[var(--text)]">
            Student Attendance Register
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span className="text-[var(--success)] font-semibold">Present: {counts.present}</span>
            <span className="text-[var(--warning)] font-semibold">Late: {counts.late}</span>
            <span className="text-[var(--danger)] font-semibold">Absent: {counts.absent}</span>
            <span className="text-[var(--accent-text)] font-semibold">Excused: {counts.excused}</span>
            <span className="text-[var(--text-muted)]">Unmarked: {counts.unmarked}</span>
          </div>
        </div>

        {loading && !sheet ? (
          <div className="space-y-2 border-t border-[var(--border)] pt-4" aria-label="Loading attendance roster">
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} className="h-12" />
            ))}
          </div>
        ) : !activeSession ? (
          <div className="py-10 text-center space-y-2 border-t border-[var(--border)]">
            <p className="text-sm font-medium text-[var(--text)]">No Class Sessions Available</p>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Attendance is tied to your scheduled classroom sessions. Ask Admin to publish your timetable slots for your assigned batches.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('/faculty/timetable')}
              className="mt-2"
            >
              View Teaching Timetable
            </Button>
          </div>
        ) : !sheet ? null : sheet.entries.length === 0 ? (
          <div className="py-10 text-center space-y-2 border-t border-[var(--border)]">
            <p className="text-sm font-medium text-[var(--text)]">No Active Students Enrolled</p>
            <p className="text-xs text-[var(--text-muted)]">
              {activeSession.batchName} does not have any active enrolled students yet.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {sheet.entries.map((entry) => {
              const draft = drafts[entry.studentId] || { status: null, remarks: '' };
              return (
                <div
                  key={entry.studentId}
                  className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text)]">{entry.fullName}</p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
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
                      className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)]"
                    >
                      {ATTENDANCE_STATUSES.map((st) => {
                        const selected = draft.status === st;
                        const activeColor =
                          st === 'present'
                            ? 'bg-[var(--success)] text-white'
                            : st === 'late'
                              ? 'bg-[var(--warning)] text-white'
                              : st === 'excused'
                                ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                                : 'bg-[var(--danger)] text-white';
                        return (
                          <button
                            key={st}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setStudentStatus(entry.studentId, st)}
                            className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              selected
                                ? activeColor
                                : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]'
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
                      className="w-full sm:w-44 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
