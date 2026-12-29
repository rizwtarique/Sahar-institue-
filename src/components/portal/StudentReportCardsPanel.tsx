import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, FileText, RefreshCw, XCircle } from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { ReportCardRecord, StudentReportCardsWorkspace } from '../../lib/portalTypes';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '../ui/DawnUI';

interface StudentReportCardsPanelProps {
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
}

export function StudentReportCardsPanel({ token, onAuthError }: StudentReportCardsPanelProps) {
  const [data, setData] = useState<StudentReportCardsWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadCards = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const ws = await portalApi.student.getReportCards(token);
      setData(ws);
    } catch (err) {
      onAuthError(err, 'Unable to load your official report cards.');
    } finally {
      setLoading(false);
    }
  }, [token, onAuthError]);

  useEffect(() => {
    void loadCards();
  }, [loadCards]);

  const handleDownload = async (card: ReportCardRecord) => {
    setDownloadingId(card.id);
    setError('');
    try {
      const { blob, filename } = await portalApi.student.downloadReportCardBlob(token, card.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as Error).message || 'Unable to download PDF report card.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-label="Loading official report cards">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const cards = data?.reportCards || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            Official QR-Verified PDF Report Cards
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Download finalized official marksheets issued by SAHAR INSTITUTE. Every active PDF contains an encrypted verification QR code.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadCards()}
          disabled={loading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </Button>
      </div>

      {data?.migrationPending && (
        <Card className="p-4 text-xs text-[var(--text-muted)]">
          Report card issuance awaits database migration activation (`0013_report_cards_qr.sql`) by administration.
        </Card>
      )}

      {error && <ErrorState message={error} />}

      {cards.length === 0 ? (
        <EmptyState
          icon={<Award className="h-5 w-5" aria-hidden="true" />}
          title="No Official Report Cards Issued Yet"
          description="Once administration finalizes examination marks and generates your batch’s QR report cards, they will appear here for download."
        />
      ) : (
        <div className="space-y-4">
          {cards.map((card) => {
            const isActive = card.status === 'active';
            return (
              <Card key={card.id} className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge
                        tone={isActive ? 'success' : 'danger'}
                        icon={
                          isActive ? (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-3 w-3" aria-hidden="true" />
                          )
                        }
                      >
                        {isActive ? 'Active Official PDF' : 'Revoked / Superseded'}
                      </Badge>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                      <span className="font-mono text-[var(--text-muted)]">Version v{card.version}</span>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                      <span className="font-mono text-[var(--text-muted)]">
                        Issued {card.issuedAt.slice(0, 10)}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--text)] mt-1.5">
                      {card.snapshot.examinationTitle}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {card.snapshot.batchName} · Exam Date: {card.snapshot.examDate || '—'}
                    </p>
                  </div>

                  {isActive ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleDownload(card)}
                      disabled={downloadingId === card.id}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>{downloadingId === card.id ? 'Downloading...' : 'Download PDF Report Card'}</span>
                    </Button>
                  ) : (
                    <span className="text-xs font-medium text-[var(--danger)] shrink-0">
                      Revoked{card.revokeReason ? `: ${card.revokeReason}` : ''}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[var(--border)] text-sm">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">Total Score</p>
                    <p className="font-mono font-bold text-[var(--text)] tabular-nums mt-0.5">
                      {card.snapshot.totalObtained} / {card.snapshot.totalMax}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">Percentage</p>
                    <p className="font-mono font-bold text-[var(--accent-text)] tabular-nums mt-0.5">
                      {card.snapshot.percentage}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">Attendance</p>
                    <p className="font-mono font-semibold text-[var(--text)] tabular-nums mt-0.5">
                      {card.snapshot.attendancePercentage}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">Official Rank</p>
                    <p className="font-mono font-semibold text-[var(--text)] tabular-nums mt-0.5">
                      {card.snapshot.officialRank !== null ? `#${card.snapshot.officialRank}` : 'Not Published'}
                    </p>
                  </div>
                </div>

                {card.pdfSha256 && (
                  <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 truncate">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                    <span className="truncate font-mono">SHA-256: {card.pdfSha256}</span>
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
