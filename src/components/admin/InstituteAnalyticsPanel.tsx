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
import { BarChart3, Download, RefreshCw, ShieldCheck } from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import { sanitizeCsvCell } from '../../lib/validation';
import type { InstituteAnalyticsPayload } from '../../lib/portalTypes';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  SearchBar,
  Skeleton,
  StatTile,
  Table,
} from '../ui/DawnUI';

interface InstituteAnalyticsPanelProps {
  token: string;
  mode?: 'analytics' | 'audit';
}

function formatInr(val: number): string {
  return `₹${val.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

const TOOLTIP_CONTENT_STYLE = {
  backgroundColor: 'var(--surface)',
  borderColor: 'var(--border)',
  color: 'var(--text)',
  borderRadius: '0.75rem',
};

const TOOLTIP_LABEL_STYLE = {
  color: 'var(--text)',
  fontWeight: 700,
};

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
            <Skeleton key={n} className="h-24 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <ErrorState message={error} onRetry={() => void loadData()} />}

      {report && mode === 'analytics' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text)]">
                Institute Operations, Attendance, Exams &amp; Fee Collection
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Live operational metrics aggregated across enrolled cohorts, classroom attendance, examinations, report cards, and fee accounts.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              loading={loading}
              onClick={() => void loadData()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatTile
              label="Active Students"
              value={report.kpis.activeStudents}
              sublabel={`${report.kpis.activeBatches} batches · ${report.kpis.activeFaculty} faculty`}
            />
            <StatTile
              label="Attendance Rate"
              value={`${report.kpis.averageAttendanceRate}%`}
              sublabel="Across marked sessions"
              tone="sun"
            />
            <StatTile
              label="Finalized Results"
              value={`${report.kpis.finalizedResultsCount} / ${report.kpis.publishedExamsCount}`}
              sublabel={`${report.kpis.issuedReportCardsActive} active QR PDFs`}
            />
            <StatTile
              label="Fee Collected"
              value={formatInr(report.kpis.totalFeeCollected)}
              sublabel={`of ${formatInr(report.kpis.totalFeePayable)} payable`}
              tone="success"
            />
            <div className="col-span-2 lg:col-span-1">
              <StatTile
                label="Fee Outstanding"
                value={formatInr(report.kpis.totalFeeOutstanding)}
                sublabel="Pending installments & dues"
                tone="danger"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5">
              <h3 className="font-display text-sm font-bold text-[var(--text)]">
                Batch Attendance Rates (%)
              </h3>
              {report.batchAttendanceRates.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
                    title="No attendance sessions yet"
                    description="Attendance chart will populate once faculty mark classroom sessions."
                  />
                </div>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.batchAttendanceRates}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                      <XAxis
                        dataKey="batchName"
                        tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                        stroke="var(--chart-axis)"
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                        stroke="var(--chart-axis)"
                      />
                      <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                      <Bar dataKey="attendanceRate" name="Attendance %" fill="#8E1F74" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h3 className="font-display text-sm font-bold text-[var(--text)]">
                Fee Collection vs Outstanding by Program
              </h3>
              {report.feeCollectionByProgram.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
                    title="No fee accounts assigned"
                    description="Fee collection breakdown will appear once student fee accounts are assigned."
                  />
                </div>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.feeCollectionByProgram}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                      <XAxis
                        dataKey="program"
                        tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                        stroke="var(--chart-axis)"
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                        stroke="var(--chart-axis)"
                      />
                      <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                      <Legend wrapperStyle={{ color: 'var(--text-muted)', fontSize: '12px' }} />
                      <Bar dataKey="collected" name="Collected (₹)" fill="#15803D" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="outstanding" name="Outstanding (₹)" fill="#D7261E" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="p-5 lg:col-span-2">
              <h3 className="font-display text-sm font-bold text-[var(--text)]">
                Recent Examination Average Scores (%)
              </h3>
              {report.examPassSummary.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
                    title="No exam scores recorded"
                    description="Exam score trends appear once CBT submissions or subject marks are recorded."
                  />
                </div>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.examPassSummary}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                      <XAxis
                        dataKey="examTitle"
                        tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                        stroke="var(--chart-axis)"
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                        stroke="var(--chart-axis)"
                      />
                      <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                      <Bar dataKey="averagePercent" name="Average Score %" fill="#B74F8E" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {report && mode === 'audit' && (
        <Card className="overflow-hidden">
          <div className="p-5 border-b border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                Comprehensive Security &amp; Operations Audit Log ({filteredAudits.length})
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Immutable trail of sign-ins, user provisioning, attendance overrides, exam finalizations, report card revocations, and fee receipts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter audit logs by actor role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
              >
                <option value="all">All Actors</option>
                <option value="admin">Admin</option>
                <option value="faculty">Faculty</option>
                <option value="student">Student</option>
                <option value="system">System</option>
              </select>
              <SearchBar
                value={auditSearch}
                onChange={setAuditSearch}
                placeholder="Filter action or summary..."
                ariaLabel="Search audit logs"
                className="w-56"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={exportAuditCsv}
                disabled={filteredAudits.length === 0}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </Button>
            </div>
          </div>

          {filteredAudits.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                title="No matching audit events"
                description="No matching audit log events recorded yet."
              />
            </div>
          ) : (
            <Table className="border-0 rounded-none">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Entity</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredAudits.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--surface-raised)]/45 transition-colors">
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold capitalize text-[var(--text)]">{log.actorRole}</span>
                      {log.actorEmail && (
                        <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[180px]">
                          {log.actorEmail}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge tone="neutral" className="font-mono">
                        {log.action}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)] whitespace-nowrap">
                      {log.entityType}
                    </td>
                    <td className="px-4 py-3 text-sm text-[var(--text)]">{log.summary}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                      {log.createdAt.slice(0, 19).replace('T', ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}
