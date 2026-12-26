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
import { Download, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import type { AdmissionsAnalyticsReport, AnalyticsRangePreset } from '../../lib/advancedTypes';
import { sanitizeCsvCell } from '../../lib/validation';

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

const CHART_COLORS = ['#5420B8', '#7C3AED', '#A78BFA', '#2563EB', '#059669', '#D97706', '#DC2626', '#6B7280'];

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
          <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
            Admissions Intelligence &amp; Reports
          </h2>
          <p className="text-sm text-[#4F4A5C]">
            Real metrics computed exclusively from valid admissions enquiries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadAnalytics(preset, startDate, endDate)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-[#171321] hover:bg-gray-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!report}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#431896] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-purple-100 bg-[#F7F3FF]/60 p-3">
        {PRESETS.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => setPreset(p.value)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              preset === p.value
                ? 'bg-[#5420B8] text-white'
                : 'bg-white text-[#3F3A4D] border border-purple-100 hover:border-[#5420B8]/40'
            }`}
          >
            {p.label}
          </button>
        ))}
        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 pl-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs"
            />
            <span className="text-xs text-gray-500">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => void loadAnalytics('custom', startDate, endDate)}
              className="rounded-lg bg-[#5420B8] px-3 py-1 text-xs font-semibold text-white"
            >
              Apply
            </button>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-purple-50" />
          ))}
        </div>
      ) : report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-purple-100 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6B6578]">
                Enquiries ({report.rangeLabel})
              </p>
              <p className="mt-2 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold text-[#171321]">
                {report.totalEnquiries}
              </p>
              <p className="mt-1 text-xs text-[#4F4A5C]">
                {report.totalEnquiriesThisMonth} this calendar month
              </p>
            </div>
            <div className="rounded-xl border border-purple-100 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6B6578]">
                JEE vs NEET
              </p>
              <p className="mt-2 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold text-[#5420B8]">
                {report.jeeEnquiries} / {report.neetEnquiries}
              </p>
              <p className="mt-1 text-xs text-[#4F4A5C]">
                JEE · NEET enquiries in range
              </p>
            </div>
            <div className="rounded-xl border border-purple-100 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6B6578]">
                Confirmed Admissions
              </p>
              <p className="mt-2 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold text-emerald-700">
                {report.confirmedAdmissions}
              </p>
              <p className="mt-1 text-xs text-[#4F4A5C]">
                Conversion rate: <strong>{report.conversionRate}%</strong>
              </p>
            </div>
            <div className="rounded-xl border border-purple-100 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6B6578]">
                Pending vs Done
              </p>
              <p className="mt-2 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold text-amber-700">
                {report.pendingEnquiries} / {report.doneEnquiries}
              </p>
              <p className="mt-1 text-xs text-[#4F4A5C]">
                Pending call · Marked done
              </p>
            </div>
          </div>

          {report.excludedCount > 0 && (
            <p className="text-xs text-[#6B6578]">
              Excluded {report.excludedCount} test or archived enquiry record(s) from all KPIs and charts.
            </p>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#171321]">
                Monthly Enquiry Trend (Last 6 Months)
              </h3>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={report.monthlyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF8" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="total" name="Total" stroke="#5420B8" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="jee" name="JEE" stroke="#2563EB" strokeWidth={2} />
                    <Line type="monotone" dataKey="neet" name="NEET" stroke="#059669" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#171321]">
                JEE vs NEET Comparison
              </h3>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.programComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF8" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Enquiries" radius={[6, 6, 0, 0]}>
                      {report.programComparison.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#171321]">
                Conversion Funnel
              </h3>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.conversionFunnel} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF8" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                    <YAxis type="category" dataKey="stage" width={95} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Students" fill="#7C3AED" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#171321]">
                Lead Status Distribution
              </h3>
              {report.statusDistribution.length === 0 ? (
                <div className="flex h-64 items-center justify-center text-sm text-gray-500">
                  No enquiries recorded in this date range yet.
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
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs lg:col-span-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#171321]">
                Academic Year Comparison
              </h3>
              {report.academicYearComparison.length === 0 ? (
                <div className="flex h-56 items-center justify-center text-sm text-gray-500">
                  No yearly data available yet.
                </div>
              ) : (
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.academicYearComparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF8" />
                      <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="enquiries" name="Enquiries" fill="#5420B8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="admitted" name="Admitted" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
