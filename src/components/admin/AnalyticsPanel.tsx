import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Download, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import type { AdmissionsAnalyticsReport, AnalyticsRangePreset } from '../../lib/advancedTypes';
import { sanitizeCsvCell } from '../../lib/validation';
import { Button, Card, EmptyState, ErrorState, FilterBar, Skeleton, StatTile } from '../ui/DawnUI';

interface AnalyticsPanelProps {
  token: string;
}

const PRESETS: Array<{ value: AnalyticsRangePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: '3m', label: 'Last 3 months' },
  { value: 'custom', label: 'Custom range' },
];

const CHART_COLORS = ['#8E1F74', '#B74F8E', '#C76AA3', '#15803D', '#2563EB', '#D7261E'];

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

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({ token }) => {
  const [preset, setPreset] = useState<AnalyticsRangePreset>('30d');
  const [startDate, setStartDate] = useState(() => new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<AdmissionsAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = async (
    nextPreset: AnalyticsRangePreset = preset,
    sd: string = startDate,
    ed: string = endDate,
  ) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminAnalytics(token, {
        preset: nextPreset,
        ...(nextPreset === 'custom' ? { startDate: sd, endDate: ed } : {}),
      });
      setReport(res.report);
    } catch (err) {
      setError((err as Error).message || 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics(preset, startDate, endDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, token]);

  const handleExportCsv = () => {
    if (!report) return;
    const rows = [
      ['Metric', 'Value'],
      ['Date Range', report.rangeLabel],
      ['Start Date', report.startDate],
      ['End Date', report.endDate],
      ['Total Enquiries (Range)', report.totalEnquiries],
      ['Total Enquiries This Month', report.totalEnquiriesThisMonth],
      ['JEE Enquiries', report.jeeEnquiries],
      ['NEET Enquiries', report.neetEnquiries],
      ['Confirmed Admissions', report.confirmedAdmissions],
      ['Conversion Rate (%)', report.conversionRate],
      ['Pending Enquiries', report.pendingEnquiries],
      ['Done Enquiries', report.doneEnquiries],
      ['Excluded Test/Archived Records', report.excludedCount],
    ];
    const csv = rows.map((r) => r.map(sanitizeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sahar-admissions-report-${report.startDate}-to-${report.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text)]">
            Admissions Intelligence &amp; Reports
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Real metrics computed exclusively from valid admissions enquiries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadAnalytics(preset, startDate, endDate)}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleExportCsv}
            disabled={!report}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      <FilterBar className="gap-2">
        {PRESETS.map((p) => {
          const active = preset === p.value;
          return (
            <button
              key={p.value}
              type="button"
              onClick={() => setPreset(p.value)}
              aria-pressed={active}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sun-500)] ${
                active
                  ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                  : 'bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text)] hover:border-[var(--sun-500)]'
              }`}
            >
              {p.label}
            </button>
          );
        })}
        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 pl-1 sm:pl-2">
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
            />
            <span className="text-xs text-[var(--text-muted)]">to</span>
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
            />
            <Button
              variant="primary"
              size="sm"
              onClick={() => void loadAnalytics('custom', startDate, endDate)}
            >
              Apply
            </Button>
          </div>
        )}
      </FilterBar>

      {error && (
        <ErrorState
          message={error}
          onRetry={() => void loadAnalytics(preset, startDate, endDate)}
        />
      )}

      {loading && !report ? (
        <div className="space-y-4" aria-label="Loading admissions analytics">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-72 w-full rounded-2xl" />
            <Skeleton className="h-72 w-full rounded-2xl" />
          </div>
        </div>
      ) : report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label={`Enquiries (${report.rangeLabel})`}
              value={report.totalEnquiries}
              sublabel={`${report.totalEnquiriesThisMonth} this calendar month`}
            />
            <StatTile
              label="JEE vs NEET"
              value={`${report.jeeEnquiries} / ${report.neetEnquiries}`}
              sublabel="JEE · NEET enquiries in range"
              tone="sun"
            />
            <StatTile
              label="Confirmed Admissions"
              value={report.confirmedAdmissions}
              sublabel={`Conversion rate: ${report.conversionRate}%`}
              tone="success"
            />
            <StatTile
              label="Pending vs Done"
              value={`${report.pendingEnquiries} / ${report.doneEnquiries}`}
              sublabel="Pending call · Marked done"
              tone="warning"
            />
          </div>

          {report.excludedCount > 0 && (
            <p className="text-xs text-[var(--text-muted)]">
              Excluded {report.excludedCount} test or archived enquiry record(s) from all KPIs and charts.
            </p>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h3 className="font-display text-sm font-bold text-[var(--text)]">
                Monthly Enquiry Trend (Last 6 Months)
              </h3>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={report.monthlyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                      stroke="var(--chart-axis)"
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                      stroke="var(--chart-axis)"
                    />
                    <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                    <Legend wrapperStyle={{ color: 'var(--text-muted)', fontSize: '12px' }} />
                    <Line type="monotone" dataKey="total" name="Total" stroke="#8E1F74" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="jee" name="JEE" stroke="#2563EB" strokeWidth={2} />
                    <Line type="monotone" dataKey="neet" name="NEET" stroke="#15803D" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="font-display text-sm font-bold text-[var(--text)]">
                JEE vs NEET Comparison
              </h3>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.programComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                      stroke="var(--chart-axis)"
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                      stroke="var(--chart-axis)"
                    />
                    <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                    <Bar dataKey="count" name="Enquiries" radius={[6, 6, 0, 0]}>
                      {report.programComparison.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="font-display text-sm font-bold text-[var(--text)]">
                Conversion Funnel
              </h3>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.conversionFunnel} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                      stroke="var(--chart-axis)"
                    />
                    <YAxis
                      type="category"
                      dataKey="stage"
                      width={95}
                      tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                      stroke="var(--chart-axis)"
                    />
                    <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                    <Bar dataKey="count" name="Students" fill="#B74F8E" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="font-display text-sm font-bold text-[var(--text)]">
                Lead Status Distribution
              </h3>
              {report.statusDistribution.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
                    title="No lead status data"
                    description="No enquiries recorded in this date range yet."
                  />
                </div>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={report.statusDistribution}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        outerRadius={82}
                        label
                      >
                        {report.statusDistribution.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                      <Legend wrapperStyle={{ color: 'var(--text-muted)', fontSize: '12px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="p-5 lg:col-span-2">
              <h3 className="font-display text-sm font-bold text-[var(--text)]">
                Academic Year Comparison
              </h3>
              {report.academicYearComparison.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
                    title="No yearly comparison yet"
                    description="Yearly admission trends will appear once multi-year enquiry records are available."
                  />
                </div>
              ) : (
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.academicYearComparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                      <XAxis
                        dataKey="year"
                        tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                        stroke="var(--chart-axis)"
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                        stroke="var(--chart-axis)"
                      />
                      <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                      <Legend wrapperStyle={{ color: 'var(--text-muted)', fontSize: '12px' }} />
                      <Bar dataKey="enquiries" name="Enquiries" fill="#8E1F74" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="admitted" name="Admitted" fill="#15803D" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
};
