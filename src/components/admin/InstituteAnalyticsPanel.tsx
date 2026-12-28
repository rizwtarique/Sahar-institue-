import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, RefreshCw, Search } from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import { sanitizeCsvCell } from '../../lib/validation';
import type { InstituteAnalyticsPayload } from '../../lib/portalTypes';

interface InstituteAnalyticsPanelProps {
  token: string;
  mode?: 'analytics' | 'audit';
}

function formatInr(val: number): string {
  return `₹${val.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function InstituteAnalyticsPanel({
  token,
  mode = 'analytics',
}: InstituteAnalyticsPanelProps) {
  const [report, setReport] = useState<InstituteAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Audit filter state
  const [auditSearch, setAuditSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.adminInstituteAnalytics.getOverview(token);
      setReport(res);
    } catch (err) {
      setError((err as Error).message || 'Unable to load institute analytics.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return (report?.auditLogs || []).filter((log) => {
      if (roleFilter !== 'all' && log.actorRole !== roleFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q)
      );
    });
  }, [report?.auditLogs, auditSearch, roleFilter]);

  const exportAuditCsv = () => {
    const rows = [
      ['Timestamp', 'Actor Role', 'Actor Email', 'Action', 'Entity Type', 'Entity ID', 'Summary'],
      ...filteredAudits.map((l) => [
        l.createdAt,
        l.actorRole,
        l.actorEmail,
        l.action,
        l.entityType,
        l.entityId,
        l.summary,
      ]),
    ];
    const csv = rows.map((r) => r.map(sanitizeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sahar-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !report) {
    return (
      <div className="space-y-4" aria-label="Loading institute analytics">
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
      {error && (
        <div role="alert" className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {report && mode === 'analytics' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#171321]">
                Institute Operations, Attendance, Exams &amp; Fee Collection
              </h2>
              <p className="text-xs text-[#6B6675] mt-0.5">
                Live operational metrics aggregated across enrolled cohorts, classroom attendance, examinations, report cards, and fee accounts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-4">
              <p className="text-xs text-[#6B6675]">Active Students</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                {report.kpis.activeStudents}
              </p>
              <p className="mt-0.5 text-xs text-[#6B6675]">
                {report.kpis.activeBatches} batches · {report.kpis.activeFaculty} faculty
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-4">
              <p className="text-xs text-[#6B6675]">Attendance Rate</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#5420B8] tabular-nums">
                {report.kpis.averageAttendanceRate}%
              </p>
              <p className="mt-0.5 text-xs text-[#6B6675]">Across marked sessions</p>
            </div>
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-4">
              <p className="text-xs text-[#6B6675]">Finalized Results</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                {report.kpis.finalizedResultsCount} / {report.kpis.publishedExamsCount}
              </p>
              <p className="mt-0.5 text-xs text-[#6B6675]">
                {report.kpis.issuedReportCardsActive} active QR PDFs
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-4">
              <p className="text-xs text-[#6B6675]">Fee Collected</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#15803D] tabular-nums">
                {formatInr(report.kpis.totalFeeCollected)}
              </p>
              <p className="mt-0.5 text-xs text-[#6B6675]">
                of {formatInr(report.kpis.totalFeePayable)} payable
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-4 col-span-2 lg:col-span-1">
              <p className="text-xs text-[#6B6675]">Fee Outstanding</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#B42318] tabular-nums">
                {formatInr(report.kpis.totalFeeOutstanding)}
              </p>
              <p className="mt-0.5 text-xs text-[#6B6675]">Pending installments &amp; dues</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#171321]">
                Batch Attendance Rates (%)
              </h3>
              {report.batchAttendanceRates.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#6B6675]">
                  Attendance chart will populate once faculty mark classroom sessions.
                </p>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.batchAttendanceRates}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF8" />
                      <XAxis dataKey="batchName" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="attendanceRate" name="Attendance %" fill="#5420B8" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
              <h3 className="font-display text-sm font-bold text-[#171321]">
                Fee Collection vs Outstanding by Program
              </h3>
              {report.feeCollectionByProgram.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#6B6675]">
                  Fee collection breakdown will appear once student fee accounts are assigned.
                </p>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.feeCollectionByProgram}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF8" />
                      <XAxis dataKey="program" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="collected" name="Collected (₹)" fill="#15803D" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="outstanding" name="Outstanding (₹)" fill="#B42318" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E8E3EF] bg-white p-5 lg:col-span-2">
              <h3 className="font-display text-sm font-bold text-[#171321]">
                Recent Examination Average Scores (%)
              </h3>
              {report.examPassSummary.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#6B6675]">
                  Exam score trends appear once CBT submissions or subject marks are recorded.
                </p>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.examPassSummary}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF8" />
                      <XAxis dataKey="examTitle" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="averagePercent" name="Average Score %" fill="#7C3AED" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {report && mode === 'audit' && (
        <section className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
          <div className="p-5 border-b border-[#E8E3EF] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#171321]">
                Comprehensive Security &amp; Operations Audit Log ({filteredAudits.length})
              </h2>
              <p className="text-xs text-[#6B6675] mt-0.5">
                Immutable trail of sign-ins, user provisioning, attendance overrides, exam finalizations, report card revocations, and fee receipts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter audit logs by actor role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs font-medium"
              >
                <option value="all">All Actors</option>
                <option value="admin">Admin</option>
                <option value="faculty">Faculty</option>
                <option value="student">Student</option>
                <option value="system">System</option>
              </select>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#6B6675] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter action or summary..."
                  aria-label="Search audit logs"
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs w-52"
                />
              </div>
              <button
                type="button"
                onClick={exportAuditCsv}
                disabled={filteredAudits.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {filteredAudits.length === 0 ? (
            <p className="p-6 text-sm text-[#6B6675]">No matching audit log events recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E8E3EF] bg-[#FAF8FE] text-xs text-[#6B6675]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Actor</th>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Entity</th>
                    <th className="px-4 py-3 font-medium">Summary</th>
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E3EF]">
                  {filteredAudits.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-semibold capitalize text-[#171321]">{log.actorRole}</span>
                        {log.actorEmail && (
                          <p className="text-[11px] text-[#6B6675] truncate max-w-[180px]">{log.actorEmail}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#5420B8] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#6B6675] whitespace-nowrap">
                        {log.entityType}
                      </td>
                      <td className="px-4 py-3 text-sm text-[#171321]">{log.summary}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#6B6675] tabular-nums whitespace-nowrap">
                        {log.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
