import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABELS,
  getAttendanceStatusTextClass,
} from '../../lib/attendanceValidation';
import { formatTimeDisplay } from '../../lib/academicValidation';
import { portalApi } from '../../lib/portalApi';
import type {
  AdminAttendanceOverview,
  AttendanceRecordRow,
  AttendanceStatus,
} from '../../lib/portalTypes';

interface AdminAttendanceManagerProps {
  token: string | null;
  onNotify: (msg: string) => void;
}

export function AdminAttendanceManager({ token, onNotify }: AdminAttendanceManagerProps) {
  const [data, setData] = useState<AdminAttendanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [batchFilter, setBatchFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingRecord, setEditingRecord] = useState<AttendanceRecordRow | null>(null);
  const [newStatus, setNewStatus] = useState<AttendanceStatus>('present');
  const [reason, setReason] = useState('');
  const [savingCorrection, setSavingCorrection] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.adminAttendance.getOverview(token, {
        batchId: batchFilter || undefined,
        date: dateFilter || undefined,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Unable to load attendance oversight data.');
    } finally {
      setLoading(false);
    }
  }, [token, batchFilter, dateFilter, statusFilter]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredRecords = useMemo(() => {
    const list = data?.records || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.admissionNumber.toLowerCase().includes(q) ||
        r.batchName.toLowerCase().includes(q) ||
        r.subjectName.toLowerCase().includes(q) ||
        r.facultyName.toLowerCase().includes(q),
    );
  }, [data?.records, searchQuery]);

  const openCorrection = (record: AttendanceRecordRow) => {
    setEditingRecord(record);
    setNewStatus(record.status === 'present' ? 'excused' : 'present');
    setReason('');
  };

  const submitCorrection = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    setSavingCorrection(true);
    try {
      await portalApi.adminAttendance.correctAttendance(token, {
        attendanceId: editingRecord.id,
        newStatus,
        reason: reason.trim(),
      });
      onNotify(`Updated ${editingRecord.studentName} attendance with audit reason`);
      setEditingRecord(null);
      setReason('');
      await loadOverview();
    } catch (err) {
      onNotify((err as Error).message || 'Unable to save attendance correction.');
    } finally {
      setSavingCorrection(false);
    }
  };

  return (
    <div className="space-y-6">
      {data?.migrationNote && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Database notice:</strong> {data.migrationNote}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318] flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="text-xs font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
          <p className="text-xs text-[#6B6675]">Attendance Rate</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
            {data?.summary.percentage === null || data?.summary.percentage === undefined
              ? '—'
              : `${data.summary.percentage}%`}
          </p>
          <p className="mt-1 text-xs text-[#6B6675] tabular-nums">
            {data?.summary.total || 0} filtered records
          </p>
        </div>

        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
          <p className="text-xs text-[#6B6675]">Present &amp; Late</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#15803D] tabular-nums">
            {data?.summary.attended || 0}
          </p>
          <p className="mt-1 text-xs text-[#6B6675] tabular-nums">
            {data?.summary.present || 0} present · {data?.summary.late || 0} late
          </p>
        </div>

        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
          <p className="text-xs text-[#6B6675]">Absent &amp; Excused</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#B42318] tabular-nums">
            {data?.summary.absent || 0}
          </p>
          <p className="mt-1 text-xs text-[#6B6675] tabular-nums">
            {data?.summary.excused || 0} excused
          </p>
        </div>

        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
          <p className="text-xs text-[#6B6675]">Audited Corrections</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#5420B8] tabular-nums">
            {data?.corrections.length || 0}
          </p>
          <p className="mt-1 text-xs text-[#6B6675]">Logged with reason</p>
        </div>
      </div>

      {/* Filters + Records Table */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#171321]">
              Classroom Attendance Ledger
            </h2>
            <p className="text-xs text-[#6B6675] mt-0.5">
              Review faculty-marked attendance and issue audited status corrections when verified.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            aria-label="Filter by batch"
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
          >
            <option value="">All Batches</option>
            {(data?.batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Filter by class date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321] font-mono tabular-nums"
          />

          <select
            aria-label="Filter by attendance status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
          >
            <option value="">All Statuses</option>
            {ATTENDANCE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {ATTENDANCE_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <div className="relative lg:col-span-2 flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="h-3.5 w-3.5 text-[#6B6675] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student, reg ID, subject..."
                aria-label="Search attendance records"
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs text-[#171321]"
              />
            </div>
            {(batchFilter || dateFilter || statusFilter || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setBatchFilter('');
                  setDateFilter('');
                  setStatusFilter('');
                  setSearchQuery('');
                }}
                className="px-3 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Audited Correction Panel */}
        {editingRecord && (
          <form
            onSubmit={submitCorrection}
            className="rounded-xl border border-[#5420B8]/30 bg-[#FAF8FE] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-[#171321]">
                  Correct Attendance: {editingRecord.studentName} ({editingRecord.admissionNumber})
                </p>
                <p className="text-xs text-[#6B6675]">
                  {editingRecord.batchName} · {editingRecord.subjectName} · {editingRecord.classDate} · Current:{' '}
                  <span className={getAttendanceStatusTextClass(editingRecord.status)}>
                    {ATTENDANCE_STATUS_LABELS[editingRecord.status]}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="text-xs font-semibold text-[#6B6675] hover:text-[#171321] cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <label className="text-xs text-[#6B6675] space-y-1">
                <span>Corrected Status</span>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as AttendanceStatus)}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-semibold text-[#171321]"
                >
                  {ATTENDANCE_STATUSES.filter((s) => s !== editingRecord.status).map((st) => (
                    <option key={st} value={st}>
                      {ATTENDANCE_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="md:col-span-2 text-xs text-[#6B6675] space-y-1">
                <span>Mandatory Audit Reason</span>
                <input
                  required
                  minLength={3}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Verified parent medical note / biometric discrepancy"
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
                />
              </label>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={savingCorrection}
                  className="w-full px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {savingCorrection ? 'Saving...' : 'Save Correction'}
                </button>
              </div>
            </div>
          </form>
        )}

        {loading && !data ? (
          <div className="space-y-2 border-t border-[#E8E3EF] pt-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-10 rounded bg-[#EDE5FF]/40 animate-pulse" />
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-10 text-center space-y-1.5 border-t border-[#E8E3EF]">
            <p className="text-sm font-medium text-[#171321]">No Attendance Records Found</p>
            <p className="text-xs text-[#6B6675]">
              Once faculty mark session attendance in their portal, records will appear here for oversight and audit.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-[#E8E3EF]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                  <th className="py-3 pr-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Batch &amp; Subject</th>
                  <th className="py-3 px-4 font-medium">Faculty</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Remarks</th>
                  <th className="py-3 pl-4 font-medium text-right">Oversight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3EF]">
                {filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#FAF8FE]/70 transition-colors">
                    <td className="py-3 pr-4 whitespace-nowrap font-mono text-xs text-[#171321] tabular-nums">
                      <p>{rec.classDate}</p>
                      {rec.startTime && (
                        <p className="text-[#6B6675]">
                          {formatTimeDisplay(rec.startTime)}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-[#171321]">{rec.studentName}</p>
                      <p className="font-mono text-xs text-[#6B6675] tabular-nums">
                        {rec.admissionNumber || '—'}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-medium text-[#171321]">{rec.subjectName}</p>
                      <p className="text-xs text-[#6B6675]">{rec.batchName}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#6B6675] whitespace-nowrap">
                      {rec.facultyName || '—'}
                    </td>
                    <td className={`py-3 px-4 text-xs whitespace-nowrap ${getAttendanceStatusTextClass(rec.status)}`}>
                      {ATTENDANCE_STATUS_LABELS[rec.status]}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#6B6675] max-w-xs truncate">
                      {rec.remarks || '—'}
                    </td>
                    <td className="py-3 pl-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openCorrection(rec)}
                        className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
                      >
                        Correct
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Audited Corrections Log */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#171321]">
            Audited Correction History
          </h2>
          <p className="text-xs text-[#6B6675] mt-0.5">
            Immutable log of administrative attendance adjustments with mandatory justification.
          </p>
        </div>

        {(data?.corrections || []).length === 0 ? (
          <p className="py-4 text-xs text-[#6B6675] border-t border-[#E8E3EF]">
            No attendance corrections have been recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto border-t border-[#E8E3EF]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                  <th className="py-3 pr-4 font-medium">Adjusted On</th>
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Class &amp; Date</th>
                  <th className="py-3 px-4 font-medium">Status Change</th>
                  <th className="py-3 px-4 font-medium">Audit Reason</th>
                  <th className="py-3 pl-4 font-medium">Changed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3EF]">
                {(data?.corrections || []).map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 pr-4 font-mono text-xs text-[#6B6675] tabular-nums whitespace-nowrap">
                      {c.createdAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-[#171321]">{c.studentName}</p>
                      <p className="font-mono text-xs text-[#6B6675] tabular-nums">
                        {c.admissionNumber || '—'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#6B6675] whitespace-nowrap">
                      {c.batchName} · {c.subjectName} ({c.classDate || '—'})
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span className={getAttendanceStatusTextClass(c.oldStatus)}>
                        {ATTENDANCE_STATUS_LABELS[c.oldStatus]}
                      </span>
                      <span className="mx-1.5 text-[#6B6675]" aria-hidden="true">→</span>
                      <span className={getAttendanceStatusTextClass(c.newStatus)}>
                        {ATTENDANCE_STATUS_LABELS[c.newStatus]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#171321] max-w-sm">
                      {c.reason}
                    </td>
                    <td className="py-3 pl-4 text-xs text-[#6B6675] whitespace-nowrap">
                      {c.changedByName}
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
