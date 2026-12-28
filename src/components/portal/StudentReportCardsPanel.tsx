import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, FileText, RefreshCw } from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { ReportCardRecord, StudentReportCardsWorkspace } from '../../lib/portalTypes';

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
        <div className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
        <div className="h-48 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
      </div>
    );
  }

  const cards = data?.reportCards || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#171321]">
            Official QR-Verified PDF Report Cards
          </h2>
          <p className="text-xs text-[#6B6675] mt-0.5">
            Download finalized official marksheets issued by SAHAR INSTITUTE. Every active PDF contains an encrypted verification QR code.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadCards()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {data?.migrationPending && (
        <div className="rounded-xl border border-[#E8E3EF] bg-white p-4 text-xs text-[#6B6675]">
          Report card issuance awaits database migration activation (`0013_report_cards_qr.sql`) by administration.
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318]">
          {error}
        </div>
      )}

      {cards.length === 0 ? (
        <div className="rounded-xl border border-[#E8E3EF] bg-white p-8 text-center space-y-2">
          <Award className="h-8 w-8 text-[#5420B8] mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#171321]">No Official Report Cards Issued Yet</p>
          <p className="text-xs text-[#6B6675] max-w-md mx-auto">
            Once administration finalizes examination marks and generates your batch’s QR report cards, they will appear here for download.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {cards.map((card) => {
            const isActive = card.status === 'active';
            return (
              <article
                key={card.id}
                className="rounded-xl border border-[#E8E3EF] bg-white p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isActive ? 'text-[#15803D]' : 'text-[#B42318]'
                        }`}
                      >
                        {isActive && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                        {isActive ? 'Active Official PDF' : 'Revoked / Superseded'}
                      </span>
                      <span aria-hidden="true" className="text-[#6B6675]">·</span>
                      <span className="font-mono text-[#6B6675]">Version v{card.version}</span>
                      <span aria-hidden="true" className="text-[#6B6675]">·</span>
                      <span className="font-mono text-[#6B6675]">
                        Issued {card.issuedAt.slice(0, 10)}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[#171321] mt-1">
                      {card.snapshot.examinationTitle}
                    </h3>
                    <p className="text-xs text-[#6B6675] mt-0.5">
                      {card.snapshot.batchName} · Exam Date: {card.snapshot.examDate || '—'}
                    </p>
                  </div>

                  {isActive ? (
                    <button
                      type="button"
                      onClick={() => void handleDownload(card)}
                      disabled={downloadingId === card.id}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>{downloadingId === card.id ? 'Downloading...' : 'Download PDF Report Card'}</span>
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-[#B42318] shrink-0">
                      Revoked{card.revokeReason ? `: ${card.revokeReason}` : ''}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#E8E3EF] text-sm">
                  <div>
                    <p className="text-xs text-[#6B6675]">Total Score</p>
                    <p className="font-mono font-bold text-[#171321] tabular-nums mt-0.5">
                      {card.snapshot.totalObtained} / {card.snapshot.totalMax}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6B6675]">Percentage</p>
                    <p className="font-mono font-bold text-[#5420B8] tabular-nums mt-0.5">
                      {card.snapshot.percentage}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6B6675]">Attendance</p>
                    <p className="font-mono font-semibold text-[#171321] tabular-nums mt-0.5">
                      {card.snapshot.attendancePercentage}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6B6675]">Official Rank</p>
                    <p className="font-mono font-semibold text-[#171321] tabular-nums mt-0.5">
                      {card.snapshot.officialRank !== null ? `#${card.snapshot.officialRank}` : 'Not Published'}
                    </p>
                  </div>
                </div>

                {card.pdfSha256 && (
                  <p className="text-[11px] text-[#6B6675] flex items-center gap-1.5 truncate">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#5420B8]" aria-hidden="true" />
                    <span className="truncate font-mono">SHA-256: {card.pdfSha256}</span>
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
