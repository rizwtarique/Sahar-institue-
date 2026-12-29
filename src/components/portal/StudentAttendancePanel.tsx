import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  SearchBar,
  Skeleton,
  StatTile,
  Table,
} from '../ui/DawnUI';
import { formatTimeDisplay } from '../../lib/academicValidation';
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABELS,
  getAttendanceStatusTextClass,
} from '../../lib/attendanceValidation';
import { portalApi } from '../../lib/portalApi';
import type { StudentAttendanceResponse } from '../../lib/portalTypes';

interface StudentAttendancePanelProps {
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
  onNavigate: (path: string) => void;
}

export function StudentAttendancePanel({
  token,
  onAuthError,
  onNavigate,
}: StudentAttendancePanelProps) {
  const [data, setData] = useState<StudentAttendanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const loadAttendance = useCallback(
    async (month?: string) => {
      setLoading(true);
      try {
        const res = await portalApi.student.getAttendance(token, month || undefined);
        setData(res);
      } catch (err) {
        onAuthError(err, 'Unable to load attendance history.');
      } finally {
        setLoading(false);
      }
    },
    [token, onAuthError],
  );

  useEffect(() => {
    void loadAttendance(selectedMonth);
  }, [loadAttendance, selectedMonth]);

  const filteredRecords = useMemo(() => {
    const list = data?.records || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.subjectName.toLowerCase().includes(q) ||
        r.batchName.toLowerCase().includes(q) ||
        r.facultyName.toLowerCase().includes(q) ||
        r.classDate.includes(q)
      );
    });
  }, [data?.records, statusFilter, searchQuery]);

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-label="Loading student attendance">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-56" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {data?.migrationPending && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--text-muted)]">
          Attendance history tables await activation by the institute administrator.
        </div>
      )}

      {/* 4-column Attendance KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          label="Overall Attendance"
          value={
            data?.summary.percentage === null || data?.summary.percentage === undefined
              ? 'Not Marked'
              : `${data.summary.percentage}%`
          }
          sublabel={`${data?.summary.attended || 0} of ${Math.max(0, (data?.summary.total || 0) - (data?.summary.excused || 0))} countable sessions`}
          tone="sun"
        />
        <StatTile
          label="Present"
          value={data?.summary.present || 0}
          sublabel="On-time sessions"
          tone="success"
        />
        <StatTile
          label="Late & Excused"
          value={(data?.summary.late || 0) + (data?.summary.excused || 0)}
          sublabel={`${data?.summary.late || 0} late · ${data?.summary.excused || 0} excused`}
          tone="warning"
        />
        <StatTile
          label="Absent"
          value={data?.summary.absent || 0}
          sublabel={`${data?.summary.total || 0} total marked`}
          tone="danger"
        />
      </div>

      {/* Monthly Summary Breakdown */}
      {(data?.monthly || []).length > 0 && (
        <Card className="p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-[var(--text)]">
            Monthly Attendance Summary
          </h2>
          <Table>
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                <th className="py-3 px-4 font-semibold">Month</th>
                <th className="py-3 px-4 font-semibold text-right">Marked</th>
                <th className="py-3 px-4 font-semibold text-right">Present</th>
                <th className="py-3 px-4 font-semibold text-right">Late</th>
                <th className="py-3 px-4 font-semibold text-right">Absent</th>
                <th className="py-3 px-4 font-semibold text-right">Excused</th>
                <th className="py-3 px-4 font-semibold text-right">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {(data?.monthly || []).map((m) => (
                <tr
                  key={m.month}
                  className={`hover:bg-[var(--surface-raised)]/60 transition-colors ${
                    selectedMonth === m.month ? 'bg-[var(--surface-raised)]' : ''
                  }`}
                >
                  <td className="py-3 px-4 font-semibold text-[var(--text)] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelectedMonth(selectedMonth === m.month ? '' : m.month)}
                      className="text-left hover:text-[var(--accent-text)] cursor-pointer"
                    >
                      {m.monthLabel}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{m.total}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-[var(--success)] tabular-nums">{m.present}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-[var(--warning)] tabular-nums">{m.late}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-[var(--danger)] tabular-nums">{m.absent}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-[var(--accent-text)] tabular-nums">{m.excused}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[var(--text)] tabular-nums">
                    {m.percentage === null ? '—' : `${m.percentage}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {/* Daily Attendance Log */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter attendance by month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)]"
            >
              <option value="">All Months</option>
              {(data?.monthly || []).map((m) => (
                <option key={m.month} value={m.month}>
                  {m.monthLabel} ({m.percentage === null ? '—' : `${m.percentage}%`})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter attendance by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)]"
            >
              <option value="">All Statuses</option>
              {ATTENDANCE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ATTENDANCE_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search subject, faculty, date..."
            ariaLabel="Search attendance history"
            className="w-full md:w-64"
          />
        </div>

        {filteredRecords.length === 0 ? (
          <div className="py-10 text-center space-y-2 border-t border-[var(--border)]">
            <p className="text-sm font-medium text-[var(--text)]">No Attendance Records Yet</p>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              {(data?.summary.total || 0) === 0
                ? 'Classroom attendance marked by your faculty will appear here session by session.'
                : 'No attendance entries match the selected month or status filter.'}
            </p>
            {(selectedMonth || statusFilter || searchQuery) ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedMonth('');
                  setStatusFilter('');
                  setSearchQuery('');
                }}
                className="mt-2"
              >
                Reset Filters
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate('/student/classes')}
                className="mt-2"
              >
                View Classroom Timetable
              </Button>
            )}
          </div>
        ) : (
          <Table>
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Subject</th>
                <th className="py-3 px-4 font-semibold">Batch</th>
                <th className="py-3 px-4 font-semibold">Faculty</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filteredRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-[var(--surface-raised)]/60 transition-colors">
                  <td className="py-3 px-4 font-mono text-xs text-[var(--text)] tabular-nums whitespace-nowrap">
                    <p>{rec.classDate}</p>
                    {rec.startTime && (
                      <p className="text-[var(--text-muted)]">
                        {formatTimeDisplay(rec.startTime)}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 font-semibold text-[var(--text)] whitespace-nowrap">
                    {rec.subjectName}
                  </td>
                  <td className="py-3 px-4 text-[var(--text-muted)] whitespace-nowrap">
                    {rec.batchName}
                  </td>
                  <td className="py-3 px-4 text-[var(--text-muted)] whitespace-nowrap">
                    {rec.facultyName}
                  </td>
                  <td className={`py-3 px-4 text-xs whitespace-nowrap ${getAttendanceStatusTextClass(rec.status)}`}>
                    {ATTENDANCE_STATUS_LABELS[rec.status]}
                  </td>
                  <td className="py-3 px-4 text-xs text-[var(--text-muted)] max-w-xs truncate">
                    {rec.remarks || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
