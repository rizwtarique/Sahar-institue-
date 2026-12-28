import { useCallback, useEffect, useState } from 'react';
import { IndianRupee, Receipt, RefreshCw } from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { FeeInstallmentStatus, StudentFeesWorkspace } from '../../lib/portalTypes';

interface StudentFeesPanelProps {
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function getInstallmentClass(status: FeeInstallmentStatus): string {
  if (status === 'paid') return 'text-[#15803D] font-semibold';
  if (status === 'overdue') return 'text-[#B42318] font-semibold';
  if (status === 'partial') return 'text-[#B45309] font-semibold';
  return 'text-[#6B6675] font-medium';
}

export function StudentFeesPanel({ token, onAuthError }: StudentFeesPanelProps) {
  const [data, setData] = useState<StudentFeesWorkspace | null>(null);
  const [loading, setLoading] = useState(true);

  const loadFees = useCallback(async () => {
    setLoading(true);
    try {
      const ws = await portalApi.student.getFees(token);
      setData(ws);
    } catch (err) {
      onAuthError(err, 'Unable to load fee ledger.');
    } finally {
      setLoading(false);
    }
  }, [token, onAuthError]);

  useEffect(() => {
    void loadFees();
  }, [loadFees]);

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-label="Loading fee ledger">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
          ))}
        </div>
        <div className="h-48 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
      </div>
    );
  }

  const account = data?.account || null;
  const installments = data?.installments || [];
  const payments = data?.payments || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#171321]">
            Fee Ledger, Installments &amp; Receipts
          </h2>
          <p className="text-xs text-[#6B6675] mt-0.5">
            Track your assigned course fee plan, upcoming due dates, and official institute receipts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadFees()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {data?.migrationPending && (
        <div className="rounded-xl border border-[#E8E3EF] bg-white p-4 text-xs text-[#6B6675]">
          Fee tracking awaits database migration (`0014_fee_management.sql`) activation by administration.
        </div>
      )}

      {!account ? (
        <div className="rounded-xl border border-[#E8E3EF] bg-white p-8 text-center space-y-2">
          <IndianRupee className="h-8 w-8 text-[#5420B8] mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#171321]">Fee Account Not Configured Yet</p>
          <p className="text-xs text-[#6B6675] max-w-md mx-auto">
            Your course fee schedule will appear here once assigned by the SAHAR INSTITUTE accounts office.
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
              <p className="text-xs text-[#6B6675]">Net Payable</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                {formatInr(account.netPayable)}
              </p>
              <p className="mt-1 text-xs text-[#6B6675] truncate">
                {account.structureName}
                {account.discountAmount > 0 ? ` (−${formatInr(account.discountAmount)} scholarship)` : ''}
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
              <p className="text-xs text-[#6B6675]">Total Paid</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#15803D] tabular-nums">
                {formatInr(account.paidAmount)}
              </p>
              <p className="mt-1 text-xs text-[#6B6675]">Verified ledger receipts</p>
            </div>
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
              <p className="text-xs text-[#6B6675]">Balance Due</p>
              <p
                className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                  account.dueAmount > 0 ? 'text-[#B42318]' : 'text-[#15803D]'
                }`}
              >
                {formatInr(account.dueAmount)}
              </p>
              <p className="mt-1 text-xs text-[#6B6675]">
                {account.dueAmount === 0 ? 'All dues cleared' : 'Outstanding fee balance'}
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E3EF] bg-white p-5">
              <p className="text-xs text-[#6B6675]">Installments</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
                {installments.filter((i) => i.status === 'paid').length} / {installments.length}
              </p>
              <p className="mt-1 text-xs text-[#6B6675]">Installments completed</p>
            </div>
          </div>

          {account.notes && (
            <div className="rounded-xl border border-[#E8E3EF] bg-white px-5 py-3 text-xs text-[#6B6675]">
              <strong className="text-[#171321]">Accounts Note:</strong> {account.notes}
            </div>
          )}

          {/* Installments Schedule */}
          <section className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
            <div className="p-5 border-b border-[#E8E3EF]">
              <h3 className="font-display text-base font-bold text-[#171321]">Installment Schedule</h3>
            </div>
            {installments.length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">No installment breakdown configured; fee is tracked at account level.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF8FE] border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                    <tr>
                      <th className="px-5 py-3 font-medium">#</th>
                      <th className="px-5 py-3 font-medium">Installment</th>
                      <th className="px-5 py-3 font-medium">Due Date</th>
                      <th className="px-5 py-3 font-medium text-right">Amount</th>
                      <th className="px-5 py-3 font-medium text-right">Paid</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E3EF]">
                    {installments.map((inst) => (
                      <tr key={inst.id}>
                        <td className="px-5 py-3 font-mono text-xs text-[#6B6675] tabular-nums">
                          {inst.installmentNumber}
                        </td>
                        <td className="px-5 py-3 font-medium text-[#171321]">{inst.title}</td>
                        <td className="px-5 py-3 font-mono text-xs text-[#6B6675] tabular-nums">
                          {inst.dueDate}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-[#171321] tabular-nums">
                          {formatInr(inst.amount)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-[#15803D] tabular-nums">
                          {formatInr(inst.paidAmount)}
                        </td>
                        <td className={`px-5 py-3 text-xs capitalize ${getInstallmentClass(inst.status)}`}>
                          {inst.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Payment & Adjustment Receipts */}
          <section className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
            <div className="p-5 border-b border-[#E8E3EF] flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[#5420B8]" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-[#171321]">
                Payment History &amp; Receipts
              </h3>
            </div>
            {payments.length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">No payments recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF8FE] border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Receipt #</th>
                      <th className="px-5 py-3 font-medium">Date</th>
                      <th className="px-5 py-3 font-medium">Type</th>
                      <th className="px-5 py-3 font-medium">Method</th>
                      <th className="px-5 py-3 font-medium text-right">Amount</th>
                      <th className="px-5 py-3 font-medium">Reference Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E3EF]">
                    {payments.map((pay) => (
                      <tr key={pay.id}>
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-[#5420B8] whitespace-nowrap">
                          {pay.receiptNumber}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-[#6B6675] tabular-nums whitespace-nowrap">
                          {pay.paymentDate}
                        </td>
                        <td className="px-5 py-3 text-xs capitalize text-[#171321]">{pay.entryType}</td>
                        <td className="px-5 py-3 text-xs uppercase text-[#6B6675]">
                          {pay.paymentMethod.replace('_', ' ')}
                        </td>
                        <td
                          className={`px-5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            pay.entryType === 'refund' || pay.amount < 0
                              ? 'text-[#B42318]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {pay.entryType === 'refund' ? `−${formatInr(pay.amount)}` : formatInr(pay.amount)}
                        </td>
                        <td className="px-5 py-3 text-xs text-[#6B6675]">{pay.referenceNote || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
