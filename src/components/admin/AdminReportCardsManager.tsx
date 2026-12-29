import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { AdminReportCardsOverview, ReportCardRecord } from '../../lib/portalTypes';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  SearchBar,
} from '../ui/DawnUI';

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
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            Official Result Finalization &amp; QR PDF Report Cards
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Admin-only result finalization, QR-verified PDF marksheet generation, versioned re-issuance, and revocation.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void loadOverview()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </Button>
      </div>

      {data?.migrationRequired && data.migrationNote && (
        <div className="rounded-xl border border-[var(--warning)]/35 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)] flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{data.migrationNote}</span>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => void loadOverview()} />}

      <Card className="overflow-hidden">
        <div className="p-5 border-b border-[var(--border)]">
          <h3 className="font-display text-base font-bold text-[var(--text)]">
            Examinations Ready for Finalization &amp; Report Card Issuance
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Only finalized examinations can issue official QR report cards. Faculty remarks and signature fields are excluded by policy.
          </p>
        </div>

        {(data?.finalizedExams || []).length === 0 ? (
          <p className="p-6 text-sm text-[var(--text-muted)]">
            No examinations have been submitted or completed yet. Create and approve an examination under Examinations &amp; CBT first.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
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
                      <Badge tone={isFinalized ? 'success' : 'warning'}>
                        {isFinalized ? 'Finalized Official' : `Exam Status: ${ex.status.replace(/_/g, ' ')}`}
                      </Badge>
                      <span className="text-[var(--text-muted)]">{ex.batchName}</span>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                      <span className="font-mono text-[var(--text-muted)] tabular-nums">{ex.examDate}</span>
                    </div>
                    <p className="font-display text-sm font-bold text-[var(--text)] mt-1">{ex.title}</p>
                    <label className="mt-2 inline-flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publishRanks}
                        onChange={(e) => setRankFlags((prev) => ({ ...prev, [ex.id]: e.target.checked }))}
                        className="h-4 w-4 rounded accent-[var(--sun-500)]"
                      />
                      <span>Include Official Batch Rank on PDF Report Cards</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleFinalize(ex.id)}
                      disabled={busyId === `fin-${ex.id}`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                      <span>
                        {busyId === `fin-${ex.id}`
                          ? 'Finalizing...'
                          : isFinalized
                            ? 'Update Finalization'
                            : 'Finalize Result'}
                      </span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleIssue(ex.id)}
                      disabled={!isFinalized || busyId === `issue-${ex.id}`}
                    >
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {busyId === `issue-${ex.id}` ? 'Generating PDFs...' : 'Issue QR PDF Report Cards'}
                      </span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="p-5 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[var(--text)]">
              Issued Report Cards ({filteredCards.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Download stored PDFs, re-issue corrected versions, or revoke compromised tokens.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter report cards by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'revoked')}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="revoked">Revoked Only</option>
            </select>
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search student or exam..."
              ariaLabel="Search issued report cards"
              className="w-56"
            />
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Award className="h-5 w-5" aria-hidden="true" />}
              title="No report cards match this filter"
              description="Finalize an examination above and click Issue QR PDF Report Cards to generate student report cards."
            />
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {filteredCards.map((card) => (
              <div key={card.id} className="p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge tone={card.status === 'active' ? 'success' : 'danger'}>
                        {card.status === 'active' ? 'Active' : 'Revoked'}
                      </Badge>
                      <span className="font-mono text-[var(--accent-text)] font-semibold">v{card.version}</span>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                      <span className="font-mono text-[var(--text-muted)]">{card.registrationNumber}</span>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                      <span className="text-[var(--text-muted)]">{card.issuedAt.slice(0, 10)}</span>
                    </div>
                    <p className="text-sm font-bold text-[var(--text)] mt-1">
                      {card.studentName} — {card.examinationTitle}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                      Score: {card.snapshot.totalObtained}/{card.snapshot.totalMax} ({card.snapshot.percentage}%) ·
                      Attendance: {card.snapshot.attendancePercentage}%
                      {card.snapshot.officialRank !== null ? ` · Rank #${card.snapshot.officialRank}` : ''}
                    </p>
                    {card.status === 'revoked' && card.revokeReason && (
                      <p className="text-xs text-[var(--danger)] mt-1">Reason: {card.revokeReason}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleDownload(card)}
                      disabled={busyId === `dl-${card.id}`}
                    >
                      <Download className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                      <span>{busyId === `dl-${card.id}` ? 'Loading...' : 'Download PDF'}</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleIssue(card.examinationId, card.studentId)}
                      disabled={busyId === `reissue-${card.studentId}-${card.examinationId}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Re-issue v{card.version + 1}</span>
                    </Button>

                    {card.status === 'active' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRevokeTargetId(card.id);
                          setRevokeReason('');
                        }}
                        className="border-[var(--danger)]/35 text-[var(--danger)] hover:bg-[var(--danger)]/10"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Revoke</span>
                      </Button>
                    )}
                  </div>
                </div>

                {revokeTargetId === card.id && (
                  <div className="rounded-lg border border-[var(--danger)]/35 bg-[var(--danger)]/8 p-3 flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={revokeReason}
                      onChange={(e) => setRevokeReason(e.target.value)}
                      placeholder="Audit reason (e.g. Marksheet correction required)..."
                      aria-label="Revocation audit reason"
                      className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)]"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        onClick={() => void handleRevoke(card.id)}
                        disabled={busyId === `revoke-${card.id}`}
                      >
                        Confirm Revoke
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setRevokeTargetId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
