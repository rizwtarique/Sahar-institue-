import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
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
            <div key={n} className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
          ))}
        </div>
        <div className="h-56 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {data?.migrationPending && (
        <div className="rounded-xl border border-[#E8E3EF] bg-white px-4 py-3 text-xs text-[#6B6675]">
          Attendance history tables await activation by the institute administrator.
        </div>
      )}

      {/* 4-column Attendance KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
          <p className="text-xs text-[#6B6675]">Overall Attendance</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
            {data?.summary.percentage === null || data?.summary.percentage === undefined
              ? 'Not Marked'
              : `${data.summary.percentage}%`}
          </p>
          <p className="mt-1 text-xs text-[#6B6675] tabular-nums">
            {data?.summary.attended || 0} of {Math.max(0, (data?.summary.total || 0) - (data?.summary.excused || 0))} countable sessions
          </p>
        </div>

        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
          <p className="text-xs text-[#6B6675]">Present</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#15803D] tabular-nums">
            {data?.summary.present || 0}
          </p>
          <p className="mt-1 text-xs text-[#6B6675]">On-time sessions</p>
        </div>

        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
          <p className="text-xs text-[#6B6675]">Late &amp; Excused</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#B45309] tabular-nums">
            {(data?.summary.late || 0) + (data?.summary.excused || 0)}
          </p>
          <p className="mt-1 text-xs text-[#6B6675] tabular-nums">
            {data?.summary.late || 0} late · {data?.summary.excused || 0} excused
          </p>
        </div>

        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
          <p className="text-xs text-[#6B6675]">Absent</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#B42318] tabular-nums">
            {data?.summary.absent || 0}
          </p>
          <p className="mt-1 text-xs text-[#6B6675] tabular-nums">
            {data?.summary.total || 0} total marked
          </p>
        </div>
      </div>

      {/* Monthly Summary Breakdown */}
      {(data?.monthly || []).length > 0 && (
        <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-[#171321]">
            Monthly Attendance Summary
          </h2>
          <div className="overflow-x-auto border-t border-[#E8E3EF]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                  <th className="py-3 pr-4 font-medium">Month</th>
                  <th className="py-3 px-4 font-medium text-right">Marked</th>
                  <th className="py-3 px-4 font-medium text-right">Present</th>
                  <th className="py-3 px-4 font-medium text-right">Late</th>
                  <th className="py-3 px-4 font-medium text-right">Absent</th>
                  <th className="py-3 px-4 font-medium text-right">Excused</th>
                  <th className="py-3 pl-4 font-medium text-right">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3EF]">
                {(data?.monthly || []).map((m) => (
                  <tr
                    key={m.month}
                    className={`hover:bg-[#FAF8FE]/70 transition-colors ${
                      selectedMonth === m.month ? 'bg-[#F7F3FF]/60' : ''
                    }`}
                  >
                    <td className="py-3 pr-4 font-semibold text-[#171321] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedMonth(selectedMonth === m.month ? '' : m.month)}
                        className="text-left hover:text-[#5420B8] cursor-pointer"
                      >
                        {m.monthLabel}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{m.total}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#15803D] tabular-nums">{m.present}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#B45309] tabular-nums">{m.late}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#B42318] tabular-nums">{m.absent}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#5420B8] tabular-nums">{m.excused}</td>
                    <td className="py-3 pl-4 text-right font-mono text-xs font-semibold text-[#171321] tabular-nums">
                      {m.percentage === null ? '—' : `${m.percentage}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Daily Attendance Log */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter attendance by month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs font-medium text-[#171321]"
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
              className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs font-medium text-[#171321]"
            >
              <option value="">All Statuses</option>
              {ATTENDANCE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ATTENDANCE_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full md:w-64">
            <Search
              className="h-4 w-4 text-[#6B6675] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search subject, faculty, date..."
              aria-label="Search attendance history"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E8E3EF] bg-white text-[#171321]"
            />
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="py-10 text-center space-y-2 border-t border-[#E8E3EF]">
            <p className="text-sm font-medium text-[#171321]">No Attendance Records Yet</p>
            <p className="text-xs text-[#6B6675] max-w-md mx-auto">
              {(data?.summary.total || 0) === 0
                ? 'Classroom attendance marked by your faculty will appear here session by session.'
                : 'No attendance entries match the selected month or status filter.'}
            </p>
            {(selectedMonth || statusFilter || searchQuery) ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth('');
                  setStatusFilter('');
                  setSearchQuery('');
                }}
                className="mt-2 px-3.5 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
              >
                Reset Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/student/classes')}
                className="mt-2 px-3.5 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
              >
                View Classroom Timetable
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-[#E8E3EF]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                  <th className="py-3 pr-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Subject</th>
                  <th className="py-3 px-4 font-medium">Batch</th>
                  <th className="py-3 px-4 font-medium">Faculty</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 pl-4 font-medium">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3EF]">
                {filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#FAF8FE]/70 transition-colors">
                    <td className="py-3 pr-4 font-mono text-xs text-[#171321] tabular-nums whitespace-nowrap">
                      <p>{rec.classDate}</p>
                      {rec.startTime && (
                        <p className="text-[#6B6675]">
                          {formatTimeDisplay(rec.startTime)}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#171321] whitespace-nowrap">
                      {rec.subjectName}
                    </td>
                    <td className="py-3 px-4 text-[#6B6675] whitespace-nowrap">
                      {rec.batchName}
                    </td>
                    <td className="py-3 px-4 text-[#6B6675] whitespace-nowrap">
                      {rec.facultyName}
                    </td>
                    <td className={`py-3 px-4 text-xs whitespace-nowrap ${getAttendanceStatusTextClass(rec.status)}`}>
                      {ATTENDANCE_STATUS_LABELS[rec.status]}
                    </td>
                    <td className="py-3 pl-4 text-xs text-[#6B6675] max-w-xs truncate">
                      {rec.remarks || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
