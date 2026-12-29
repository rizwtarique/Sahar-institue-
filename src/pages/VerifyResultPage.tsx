import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, Printer, ShieldAlert, ShieldCheck } from 'lucide-react';
import { portalApi } from '../lib/portalApi';
import type { PublicVerifiedReportPayload } from '../lib/portalTypes';

interface VerifyResultPageProps {
  token: string;
  onNavigate: (path: string) => void;
}

export function VerifyResultPage({ token, onNavigate }: VerifyResultPageProps) {
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<PublicVerifiedReportPayload | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    portalApi.public
      .verifyResult(token)
      .then((res) => {
        if (active) setPayload(res);
      })
      .catch(() => {
        if (active) {
          setPayload({
            found: false,
            status: 'invalid',
            message: 'Unable to verify report card token right now.',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const snap = payload?.snapshot;

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[var(--surface-raised)] py-12 px-4 sm:px-6 text-[var(--text)]">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-text)]">
              SAHAR INSTITUTE · Result Authentication
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text)] mt-1">
              Official Marksheet Verification
            </h1>
          </div>
          <div className="flex items-center gap-2 no-print">
            {snap && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--sun-500)] text-[var(--ink-950)] text-xs font-semibold hover:bg-[var(--sun-300)] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print Sheet</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)] cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>

        {loading ? (
          <div
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 space-y-4"
            aria-label="Verifying report card"
          >
            <div className="h-7 w-56 rounded bg-[var(--surface-raised)] animate-pulse" />
            <div className="h-24 rounded-xl bg-[var(--surface-raised)] animate-pulse" />
            <div className="h-44 rounded-xl bg-[var(--surface-raised)] animate-pulse" />
          </div>
        ) : !payload || payload.status === 'invalid' || !snap ? (
          <section className="rounded-2xl border border-[var(--danger)]/35 bg-[var(--surface)] p-7 sm:p-8 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-7 w-7 text-[var(--danger)] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text)]">
                  Verification Failed — Invalid Token
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)] leading-relaxed">
                  {payload?.message ||
                    'This QR verification link does not match any official report card issued by SAHAR INSTITUTE.'}
                </p>
              </div>
            </div>
            <p className="text-xs text-[var(--text-muted)] border-t border-[var(--border)] pt-4">
              If you believe this document is authentic, ask the student to download their latest active PDF marksheet from the Student Portal.
            </p>
          </section>
        ) : (
          <div className="space-y-6">
            {payload.status === 'verified' ? (
              <section className="rounded-2xl border border-[var(--success)]/35 bg-[var(--surface)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-[var(--success)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-[var(--success)]">
                      Authentic &amp; Active Official Marksheet
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">{payload.message}</p>
                  </div>
                </div>
                <div className="text-xs font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                  Version v{payload.version ?? 1} · Issued {(payload.issuedAt || '').slice(0, 10)}
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger)]/8 p-6 space-y-2">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-6 w-6 text-[var(--danger)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-[var(--danger)]">
                      Revoked Version (v{payload.version ?? 1})
                    </p>
                    <p className="text-xs text-[var(--text)] mt-0.5">{payload.message}</p>
                    {payload.revokeReason && (
                      <p className="text-xs text-[var(--danger)] mt-1 font-medium">
                        Audit Reason: {payload.revokeReason}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              <div className="relative overflow-hidden dawn-gradient px-6 py-5 text-white flex flex-wrap items-center justify-between gap-3">
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 dawn-rays opacity-40" />
                <div className="relative z-10">
                  <p className="text-xs text-white/85">{snap.instituteAddress}</p>
                  <h2 className="font-display text-lg font-bold mt-0.5">{snap.instituteName}</h2>
                </div>
                <div className="relative z-10 inline-flex items-center gap-1.5 rounded-md bg-[var(--sun-500)] px-3 py-1 text-xs font-bold text-[var(--ink-950)]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>{snap.examinationTitle}</span>
                </div>
              </div>

              <div className="p-6 space-y-6">
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Student Name</dt>
                    <dd className="font-semibold text-[var(--text)] mt-0.5">{snap.studentName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Registration Number</dt>
                    <dd className="font-mono text-[var(--text)] tabular-nums mt-0.5">
                      {snap.registrationNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Course &amp; Program</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">{snap.courseName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Batch &amp; Session</dt>
                    <dd className="font-medium text-[var(--text)] mt-0.5">
                      {snap.batchName} · {snap.sessionName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Examination Date</dt>
                    <dd className="font-mono text-[var(--text)] tabular-nums mt-0.5">
                      {snap.examDate || '—'} ({snap.examType === 'offline' ? 'Offline' : 'Online CBT'})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Attendance Percentage</dt>
                    <dd className="font-mono font-semibold text-[var(--text)] tabular-nums mt-0.5">
                      {snap.attendancePercentage}%
                    </dd>
                  </div>
                </dl>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2 border-t border-[var(--border)]">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
                    <p className="text-xs text-[var(--text-muted)]">Aggregate Marks</p>
                    <p className="font-display text-xl font-bold text-[var(--text)] tabular-nums mt-1">
                      {snap.totalObtained} / {snap.totalMax}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[var(--brand-600)] p-4 text-white">
                    <p className="text-xs font-semibold text-white/90">Percentage</p>
                    <p className="font-display text-xl font-extrabold tabular-nums mt-1">
                      {snap.percentage}%
                    </p>
                  </div>
                  {snap.officialRank !== null && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 col-span-2 sm:col-span-1">
                      <p className="text-xs text-[var(--text-muted)]">Official Rank</p>
                      <p className="font-display text-xl font-bold text-[var(--success)] tabular-nums mt-1">
                        #{snap.officialRank}
                      </p>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto border border-[var(--border)] rounded-xl">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[var(--surface-raised)] border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                      <tr>
                        <th className="px-4 py-3 font-medium">Subject</th>
                        <th className="px-4 py-3 font-medium text-right">Max Marks</th>
                        <th className="px-4 py-3 font-medium text-right">Obtained</th>
                        <th className="px-4 py-3 font-medium text-right">Percentage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {snap.subjects.map((sub, idx) => {
                        const pct =
                          sub.maxMarks > 0 ? Math.round((sub.obtainedMarks / sub.maxMarks) * 1000) / 10 : 0;
                        return (
                          <tr key={`${sub.subjectName}-${idx}`}>
                            <td className="px-4 py-3 font-medium text-[var(--text)]">{sub.subjectName}</td>
                            <td className="px-4 py-3 text-right font-mono text-[var(--text-muted)] tabular-nums">
                              {sub.maxMarks}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--text)] tabular-nums">
                              {sub.obtainedMarks}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--accent-text)] tabular-nums">
                              {pct}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {payload.pdfSha256 && (
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] border-t border-[var(--border)] pt-4">
                    <FileText className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                    <span className="truncate">
                      PDF SHA-256 Digest:{' '}
                      <code className="font-mono text-[var(--text)]">{payload.pdfSha256}</code>
                    </span>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
