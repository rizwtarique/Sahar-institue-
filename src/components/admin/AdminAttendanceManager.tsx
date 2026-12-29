import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, CalendarCheck, RefreshCw } from 'lucide-react';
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
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  SearchBar,
  Skeleton,
  StatTile,
  Table,
} from '../ui/DawnUI';

interface AdminAttendanceManagerProps {
  token: string | null;
  onNotify: (msg: string) => void;
}

const fieldClass =
  'rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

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
        <div className="rounded-xl border border-[var(--warning)]/35 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)] flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong>Database notice:</strong> {data.migrationNote}
          </div>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => void loadOverview()} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          label="Attendance Rate"
          value={
            data?.summary.percentage === null || data?.summary.percentage === undefined
              ? '—'
              : `${data.summary.percentage}%`
          }
          sublabel={`${data?.summary.total || 0} filtered records`}
        />
        <StatTile
          label="Present & Late"
          value={data?.summary.attended || 0}
          sublabel={`${data?.summary.present || 0} present · ${data?.summary.late || 0} late`}
          tone="success"
        />
        <StatTile
          label="Absent & Excused"
          value={data?.summary.absent || 0}
          sublabel={`${data?.summary.excused || 0} excused`}
          tone="danger"
        />
        <StatTile
          label="Audited Corrections"
          value={data?.corrections.length || 0}
          sublabel="Logged with reason"
          tone="sun"
        />
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text)]">
              Classroom Attendance Ledger
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Review faculty-marked attendance and issue audited status corrections when verified.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void loadOverview()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            aria-label="Filter by batch"
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className={fieldClass}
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
            className={`${fieldClass} font-mono tabular-nums`}
          />

          <select
            aria-label="Filter by attendance status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={fieldClass}
          >
            <option value="">All Statuses</option>
            {ATTENDANCE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {ATTENDANCE_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <div className="lg:col-span-2 flex items-center gap-2">
            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search student, reg ID, subject..."
              ariaLabel="Search attendance records"
              className="flex-1"
            />
            {(batchFilter || dateFilter || statusFilter || searchQuery) && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setBatchFilter('');
                  setDateFilter('');
                  setStatusFilter('');
                  setSearchQuery('');
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        {editingRecord && (
          <form
            onSubmit={submitCorrection}
            className="rounded-xl border border-[var(--sun-500)]/50 bg-[var(--surface-raised)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-[var(--text)]">
                  Correct Attendance: {editingRecord.studentName} ({editingRecord.admissionNumber})
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {editingRecord.batchName} · {editingRecord.subjectName} · {editingRecord.classDate} · Current:{' '}
                  <span className={getAttendanceStatusTextClass(editingRecord.status)}>
                    {ATTENDANCE_STATUS_LABELS[editingRecord.status]}
                  </span>
                </p>
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditingRecord(null)}>
                Cancel
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <label className="text-xs text-[var(--text-muted)] space-y-1">
                <span>Corrected Status</span>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as AttendanceStatus)}
                  className={`${fieldClass} w-full font-semibold`}
                >
                  {ATTENDANCE_STATUSES.filter((s) => s !== editingRecord.status).map((st) => (
                    <option key={st} value={st}>
                      {ATTENDANCE_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="md:col-span-2 text-xs text-[var(--text-muted)] space-y-1">
                <span>Mandatory Audit Reason</span>
                <input
                  required
                  minLength={3}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Verified parent medical note / biometric discrepancy"
                  className={`${fieldClass} w-full`}
                />
              </label>

              <div className="flex items-end">
                <Button type="submit" size="sm" disabled={savingCorrection} loading={savingCorrection} className="w-full">
                  {savingCorrection ? 'Saving...' : 'Save Correction'}
                </Button>
              </div>
            </div>
          </form>
        )}

        {loading && !data ? (
          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} className="h-10 w-full" />
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
            title="No Attendance Records Found"
            description="Once faculty mark session attendance in their portal, records will appear here for oversight and audit."
          />
        ) : (
          <Table className="rounded-none border-x-0 border-b-0">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Student</th>
                <th className="py-3 px-4 font-medium">Batch &amp; Subject</th>
                <th className="py-3 px-4 font-medium">Faculty</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Remarks</th>
                <th className="py-3 px-4 font-medium text-right">Oversight</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filteredRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-[var(--surface-raised)]/50 transition-colors">
                  <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-[var(--text)] tabular-nums">
                    <p>{rec.classDate}</p>
                    {rec.startTime && (
                      <p className="text-[var(--text-muted)]">{formatTimeDisplay(rec.startTime)}</p>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-semibold text-[var(--text)]">{rec.studentName}</p>
                    <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {rec.admissionNumber || '—'}
                    </p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-medium text-[var(--text)]">{rec.subjectName}</p>
                    <p className="text-xs text-[var(--text-muted)]">{rec.batchName}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-[var(--text-muted)] whitespace-nowrap">
                    {rec.facultyName || '—'}
                  </td>
                  <td className={`py-3 px-4 text-xs whitespace-nowrap ${getAttendanceStatusTextClass(rec.status)}`}>
                    {ATTENDANCE_STATUS_LABELS[rec.status]}
                  </td>
                  <td className="py-3 px-4 text-xs text-[var(--text-muted)] max-w-xs truncate">
                    {rec.remarks || '—'}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <Button type="button" size="sm" variant="outline" onClick={() => openCorrection(rec)}>
                      Correct
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--text)]">
            Audited Correction History
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Immutable log of administrative attendance adjustments with mandatory justification.
          </p>
        </div>

        {(data?.corrections || []).length === 0 ? (
          <p className="py-4 text-xs text-[var(--text-muted)] border-t border-[var(--border)]">
            No attendance corrections have been recorded yet.
          </p>
        ) : (
          <Table className="rounded-none border-x-0 border-b-0">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                <th className="py-3 px-4 font-medium">Adjusted On</th>
                <th className="py-3 px-4 font-medium">Student</th>
                <th className="py-3 px-4 font-medium">Class &amp; Date</th>
                <th className="py-3 px-4 font-medium">Status Change</th>
                <th className="py-3 px-4 font-medium">Audit Reason</th>
                <th className="py-3 px-4 font-medium">Changed By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {(data?.corrections || []).map((c) => (
                <tr key={c.id} className="hover:bg-[var(--surface-raised)]/40">
                  <td className="py-3 px-4 font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                    {c.createdAt.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-semibold text-[var(--text)]">{c.studentName}</p>
                    <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {c.admissionNumber || '—'}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-[var(--text-muted)] whitespace-nowrap">
                    {c.batchName} · {c.subjectName} ({c.classDate || '—'})
                  </td>
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    <span className={getAttendanceStatusTextClass(c.oldStatus)}>
                      {ATTENDANCE_STATUS_LABELS[c.oldStatus]}
                    </span>
                    <span className="mx-1.5 text-[var(--text-muted)]" aria-hidden="true">→</span>
                    <span className={getAttendanceStatusTextClass(c.newStatus)}>
                      {ATTENDANCE_STATUS_LABELS[c.newStatus]}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-[var(--text)] max-w-sm">{c.reason}</td>
                  <td className="py-3 px-4 text-xs text-[var(--text-muted)] whitespace-nowrap">
                    {c.changedByName}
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
