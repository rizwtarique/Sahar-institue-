import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { AdminReportCardsOverview, ReportCardRecord } from '../../lib/portalTypes';

interface AdminReportCardsManagerProps {
  token: string;
  onNotify: (msg: string) => void;
}

export function AdminReportCardsManager({ token, onNotify }: AdminReportCardsManagerProps) {
  const [data, setData] = useState<AdminReportCardsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const [rankFlags, setRankFlags] = useState<Record<string, boolean>>({});
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'revoked'>('all');
  const [search, setSearch] = useState('');

  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.adminReportCards.getOverview(token);
      setData(res);
      const flags: Record<string, boolean> = {};
      for (const ex of res.finalizedExams) {
        flags[ex.id] = ex.approval ? ex.approval.publishRanks : true;
      }
      setRankFlags(flags);
    } catch (err) {
      setError((err as Error).message || 'Unable to load report cards workspace.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleFinalize = async (examinationId: string) => {
    setBusyId(`fin-${examinationId}`);
    setError('');
    try {
      await portalApi.adminReportCards.finalizeExam(token, {
        examinationId,
        publishRanks: rankFlags[examinationId] !== false,
      });
      onNotify('Official results finalized and locked.');
      await loadOverview();
    } catch (err) {
      setError((err as Error).message || 'Unable to finalize examination results.');
    } finally {
      setBusyId(null);
    }
  };

  const handleIssue = async (examinationId: string, studentId?: string) => {
    setBusyId(studentId ? `reissue-${studentId}-${examinationId}` : `issue-${examinationId}`);
    setError('');
    try {
      const res = await portalApi.adminReportCards.issueCards(token, {
        examinationId,
        studentId,
        appOrigin: window.location.origin,
      });
      onNotify(`Generated & issued ${res.issuedCount} QR-verified PDF report card(s).`);
      await loadOverview();
    } catch (err) {
      setError((err as Error).message || 'Unable to generate PDF report cards.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (reportCardId: string) => {
    if (revokeReason.trim().length < 3) {
      setError('Enter an audit reason (at least 3 characters) to revoke a report card.');
      return;
    }
    setBusyId(`revoke-${reportCardId}`);
    setError('');
    try {
      await portalApi.adminReportCards.revokeCard(token, {
        reportCardId,
        reason: revokeReason.trim(),
      });
      setRevokeTargetId(null);
      setRevokeReason('');
      onNotify('Report card revoked and recorded in audit logs.');
      await loadOverview();
    } catch (err) {
      setError((err as Error).message || 'Unable to revoke report card.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (card: ReportCardRecord) => {
    setBusyId(`dl-${card.id}`);
    setError('');
    try {
      const { blob, filename } = await portalApi.adminReportCards.downloadCardBlob(token, card.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as Error).message || 'Unable to download PDF.');
    } finally {
      setBusyId(null);
    }
  };

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.reportCards || []).filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.studentName.toLowerCase().includes(q) ||
        c.registrationNumber.toLowerCase().includes(q) ||
        c.examinationTitle.toLowerCase().includes(q) ||
        c.batchName.toLowerCase().includes(q)
      );
    });
  }, [data?.reportCards, statusFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#171321]">
            Official Result Finalization &amp; QR PDF Report Cards
          </h2>
          <p className="text-xs text-[#6B6675] mt-0.5">
            Admin-only result finalization, QR-verified PDF marksheet generation, versioned re-issuance, and revocation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {data?.migrationRequired && data.migrationNote && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          {data.migrationNote}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318]">
          {error}
        </div>
      )}

      {/* Step 1: Finalize Eligible Examinations & Issue QR PDFs */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
        <div className="p-5 border-b border-[#E8E3EF]">
          <h3 className="font-display text-base font-bold text-[#171321]">
            Examinations Ready for Finalization &amp; Report Card Issuance
          </h3>
          <p className="text-xs text-[#6B6675] mt-0.5">
            Only finalized examinations can issue official QR report cards. Faculty remarks and signature fields are excluded by policy.
          </p>
        </div>

        {(data?.finalizedExams || []).length === 0 ? (
          <p className="p-6 text-sm text-[#6B6675]">
            No examinations have been submitted or completed yet. Create and approve an examination under Examinations &amp; CBT first.
          </p>
        ) : (
          <div className="divide-y divide-[#E8E3EF]">
            {(data?.finalizedExams || []).map((ex) => {
              const isFinalized = ex.approval?.status === 'finalized';
              const publishRanks = rankFlags[ex.id] !== false;
              return (
                <div
                  key={ex.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          isFinalized ? 'text-[#15803D]' : 'text-[#B45309]'
                        }`}
                      >
                        {isFinalized ? 'Finalized Official' : `Exam Status: ${ex.status.replace(/_/g, ' ')}`}
                      </span>
                      <span aria-hidden="true" className="text-[#6B6675]">·</span>
                      <span className="text-[#6B6675]">{ex.batchName}</span>
                      <span aria-hidden="true" className="text-[#6B6675]">·</span>
                      <span className="font-mono text-[#6B6675] tabular-nums">{ex.examDate}</span>
                    </div>
                    <p className="font-display text-sm font-bold text-[#171321] mt-1">{ex.title}</p>
                    <label className="mt-2 inline-flex items-center gap-2 text-xs text-[#171321] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publishRanks}
                        onChange={(e) => setRankFlags((prev) => ({ ...prev, [ex.id]: e.target.checked }))}
                        className="rounded border-[#E8E3EF] text-[#5420B8] focus:ring-[#5420B8]"
                      />
                      <span>Include Official Batch Rank on PDF Report Cards</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleFinalize(ex.id)}
                      disabled={busyId === `fin-${ex.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/50 cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#5420B8]" aria-hidden="true" />
                      <span>
                        {busyId === `fin-${ex.id}`
                          ? 'Finalizing...'
                          : isFinalized
                            ? 'Update Finalization'
                            : 'Finalize Result'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleIssue(ex.id)}
                      disabled={!isFinalized || busyId === `issue-${ex.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
                    >
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {busyId === `issue-${ex.id}` ? 'Generating PDFs...' : 'Issue QR PDF Report Cards'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Step 2: Issued Report Cards Registry */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
        <div className="p-5 border-b border-[#E8E3EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#171321]">
              Issued Report Cards ({filteredCards.length})
            </h3>
            <p className="text-xs text-[#6B6675] mt-0.5">
              Download stored PDFs, re-issue corrected versions, or revoke compromised tokens.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter report cards by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'revoked')}
              className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs font-medium text-[#171321]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="revoked">Revoked Only</option>
            </select>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#6B6675] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student or exam..."
                aria-label="Search issued report cards"
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs text-[#171321] w-52"
              />
            </div>
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <p className="p-6 text-sm text-[#6B6675]">No report cards match the selected filter yet.</p>
        ) : (
          <div className="divide-y divide-[#E8E3EF]">
            {filteredCards.map((card) => (
              <div key={card.id} className="p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          card.status === 'active' ? 'text-[#15803D]' : 'text-[#B42318]'
                        }`}
                      >
                        {card.status === 'active' ? 'Active' : 'Revoked'}
                      </span>
                      <span aria-hidden="true" className="text-[#6B6675]">·</span>
                      <span className="font-mono text-[#5420B8] font-semibold">v{card.version}</span>
                      <span aria-hidden="true" className="text-[#6B6675]">·</span>
                      <span className="font-mono text-[#6B6675]">{card.registrationNumber}</span>
                      <span aria-hidden="true" className="text-[#6B6675]">·</span>
                      <span className="text-[#6B6675]">{card.issuedAt.slice(0, 10)}</span>
                    </div>
                    <p className="text-sm font-bold text-[#171321] mt-1">
                      {card.studentName} — {card.examinationTitle}
                    </p>
                    <p className="text-xs text-[#6B6675] mt-0.5 tabular-nums">
                      Score: {card.snapshot.totalObtained}/{card.snapshot.totalMax} ({card.snapshot.percentage}%) ·
                      Attendance: {card.snapshot.attendancePercentage}%
                      {card.snapshot.officialRank !== null ? ` · Rank #${card.snapshot.officialRank}` : ''}
                    </p>
                    {card.status === 'revoked' && card.revokeReason && (
                      <p className="text-xs text-[#B42318] mt-1">Reason: {card.revokeReason}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleDownload(card)}
                      disabled={busyId === `dl-${card.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5 text-[#5420B8]" aria-hidden="true" />
                      <span>{busyId === `dl-${card.id}` ? 'Loading...' : 'Download PDF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleIssue(card.examinationId, card.studentId)}
                      disabled={busyId === `reissue-${card.studentId}-${card.examinationId}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Re-issue v{card.version + 1}</span>
                    </button>

                    {card.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRevokeTargetId(card.id);
                          setRevokeReason('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B42318]/30 bg-white text-xs font-semibold text-[#B42318] hover:bg-[#B42318]/5 cursor-pointer"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Revoke</span>
                      </button>
                    )}
                  </div>
                </div>

                {revokeTargetId === card.id && (
                  <div className="rounded-lg border border-[#B42318]/30 bg-[#B42318]/5 p-3 flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={revokeReason}
                      onChange={(e) => setRevokeReason(e.target.value)}
                      placeholder="Audit reason (e.g. Marksheet correction required)..."
                      aria-label="Revocation audit reason"
                      className="flex-1 rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs text-[#171321]"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRevoke(card.id)}
                        disabled={busyId === `revoke-${card.id}`}
                        className="px-3 py-1.5 rounded-lg bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm Revoke
                      </button>
                      <button
                        type="button"
                        onClick={() => setRevokeTargetId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs font-medium text-[#6B6675] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
