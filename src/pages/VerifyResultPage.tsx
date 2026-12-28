import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, ShieldAlert, ShieldCheck } from 'lucide-react';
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
    <main className="min-h-[calc(100vh-4rem)] bg-[#FAF8FE] py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5420B8]">
              SAHAR INSTITUTE · Result Authentication
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#171321] mt-1">
              Official Marksheet Verification
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-4 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer"
          >
            Back to Home
          </button>
        </div>

        {loading ? (
          <div
            className="rounded-2xl border border-[#E8E3EF] bg-white p-8 space-y-4"
            aria-label="Verifying report card"
          >
            <div className="h-7 w-56 rounded bg-[#EDE5FF] animate-pulse" />
            <div className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
            <div className="h-44 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
          </div>
        ) : !payload || payload.status === 'invalid' || !snap ? (
          <section className="rounded-2xl border border-[#B42318]/30 bg-white p-7 sm:p-8 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-7 w-7 text-[#B42318] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-bold text-[#171321]">
                  Verification Failed — Invalid Token
                </h2>
                <p className="mt-1 text-sm text-[#6B6675] leading-relaxed">
                  {payload?.message ||
                    'This QR verification link does not match any official report card issued by SAHAR INSTITUTE.'}
                </p>
              </div>
            </div>
            <p className="text-xs text-[#6B6675] border-t border-[#E8E3EF] pt-4">
              If you believe this document is authentic, ask the student to download their latest active PDF marksheet from the Student Portal.
            </p>
          </section>
        ) : (
          <div className="space-y-6">
            {/* Status Banner */}
            {payload.status === 'verified' ? (
              <section className="rounded-2xl border border-[#15803D]/30 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-[#15803D]">
                      Authentic &amp; Active Official Marksheet
                    </p>
                    <p className="text-xs text-[#6B6675] mt-0.5">{payload.message}</p>
                  </div>
                </div>
                <div className="text-xs font-mono text-[#6B6675] tabular-nums shrink-0">
                  Version v{payload.version ?? 1} · Issued {(payload.issuedAt || '').slice(0, 10)}
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-[#B42318]/40 bg-[#B42318]/5 p-6 space-y-2">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-6 w-6 text-[#B42318] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-[#B42318]">
                      Revoked Version (v{payload.version ?? 1})
                    </p>
                    <p className="text-xs text-[#171321] mt-0.5">{payload.message}</p>
                    {payload.revokeReason && (
                      <p className="text-xs text-[#B42318] mt-1 font-medium">
                        Audit Reason: {payload.revokeReason}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Official Non-PII Marksheet Snapshot */}
            <section className="rounded-2xl border border-[#E8E3EF] bg-white overflow-hidden">
              <div className="bg-[#5420B8] px-6 py-5 text-white flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-white/80">{snap.instituteAddress}</p>
                  <h2 className="font-display text-lg font-bold mt-0.5">{snap.instituteName}</h2>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/95">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>{snap.examinationTitle}</span>
                </div>
              </div>

              <div className="p-6 space-y-6">
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-[#6B6675]">Student Name</dt>
                    <dd className="font-semibold text-[#171321] mt-0.5">{snap.studentName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Registration Number</dt>
                    <dd className="font-mono text-[#171321] tabular-nums mt-0.5">
                      {snap.registrationNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Course &amp; Program</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">{snap.courseName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Batch &amp; Session</dt>
                    <dd className="font-medium text-[#171321] mt-0.5">
                      {snap.batchName} · {snap.sessionName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Examination Date</dt>
                    <dd className="font-mono text-[#171321] tabular-nums mt-0.5">
                      {snap.examDate || '—'} ({snap.examType === 'offline' ? 'Offline' : 'Online CBT'})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B6675]">Attendance Percentage</dt>
                    <dd className="font-mono font-semibold text-[#171321] tabular-nums mt-0.5">
                      {snap.attendancePercentage}%
                    </dd>
                  </div>
                </dl>

                {/* Highlight KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2 border-t border-[#E8E3EF]">
                  <div className="rounded-xl bg-[#F7F3FF] p-4">
                    <p className="text-xs text-[#6B6675]">Aggregate Marks</p>
                    <p className="font-display text-xl font-bold text-[#171321] tabular-nums mt-1">
                      {snap.totalObtained} / {snap.totalMax}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F7F3FF] p-4">
                    <p className="text-xs text-[#6B6675]">Percentage</p>
                    <p className="font-display text-xl font-bold text-[#5420B8] tabular-nums mt-1">
                      {snap.percentage}%
                    </p>
                  </div>
                  {snap.officialRank !== null && (
                    <div className="rounded-xl bg-[#F7F3FF] p-4 col-span-2 sm:col-span-1">
                      <p className="text-xs text-[#6B6675]">Official Rank</p>
                      <p className="font-display text-xl font-bold text-[#15803D] tabular-nums mt-1">
                        #{snap.officialRank}
                      </p>
                    </div>
                  )}
                </div>

                {/* Subject Marks */}
                <div className="overflow-x-auto border border-[#E8E3EF] rounded-xl">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#FAF8FE] border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                      <tr>
                        <th className="px-4 py-3 font-medium">Subject</th>
                        <th className="px-4 py-3 font-medium text-right">Max Marks</th>
                        <th className="px-4 py-3 font-medium text-right">Obtained</th>
                        <th className="px-4 py-3 font-medium text-right">Percentage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E3EF]">
                      {snap.subjects.map((sub, idx) => {
                        const pct =
                          sub.maxMarks > 0 ? Math.round((sub.obtainedMarks / sub.maxMarks) * 1000) / 10 : 0;
                        return (
                          <tr key={`${sub.subjectName}-${idx}`}>
                            <td className="px-4 py-3 font-medium text-[#171321]">{sub.subjectName}</td>
                            <td className="px-4 py-3 text-right font-mono text-[#6B6675] tabular-nums">
                              {sub.maxMarks}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-[#171321] tabular-nums">
                              {sub.obtainedMarks}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-[#5420B8] tabular-nums">
                              {pct}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {payload.pdfSha256 && (
                  <div className="flex items-center gap-2 text-xs text-[#6B6675] border-t border-[#E8E3EF] pt-4">
                    <FileText className="h-4 w-4 shrink-0 text-[#5420B8]" aria-hidden="true" />
                    <span className="truncate">
                      PDF SHA-256 Digest:{' '}
                      <code className="font-mono text-[#171321]">{payload.pdfSha256}</code>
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
