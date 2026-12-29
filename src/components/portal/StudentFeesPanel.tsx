import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, IndianRupee, Receipt, RefreshCw } from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { FeeInstallmentStatus, StudentFeesWorkspace } from '../../lib/portalTypes';
import { Badge, Button, Card, EmptyState, Skeleton, StatTile, Table } from '../ui/DawnUI';

interface StudentFeesPanelProps {
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function InstallmentStatusBadge({ status }: { status: FeeInstallmentStatus }) {
  if (status === 'paid') {
    return (
      <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
        Paid
      </Badge>
    );
  }
  if (status === 'overdue') {
    return (
      <Badge tone="danger" icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}>
        Overdue
      </Badge>
    );
  }
  if (status === 'partial') {
    return (
      <Badge tone="warning" icon={<Clock className="h-3 w-3" aria-hidden="true" />}>
        Partial
      </Badge>
    );
  }
  return (
    <Badge tone="neutral" icon={<Clock className="h-3 w-3" aria-hidden="true" />}>
      {status}
    </Badge>
  );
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
            <Skeleton key={n} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-48 w-full" />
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
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            Fee Ledger, Installments &amp; Receipts
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Track your assigned course fee plan, upcoming due dates, and official institute receipts.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadFees()}
          disabled={loading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </Button>
      </div>

      {data?.migrationPending && (
        <Card className="p-4 text-xs text-[var(--text-muted)]">
          Fee tracking awaits database migration (`0014_fee_management.sql`) activation by administration.
        </Card>
      )}

      {!account ? (
        <EmptyState
          icon={<IndianRupee className="h-5 w-5" aria-hidden="true" />}
          title="Fee Account Not Configured Yet"
          description="Your course fee schedule will appear here once assigned by the SAHAR INSTITUTE accounts office."
        />
      ) : (
        <>
          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile
              label="Net Payable"
              value={formatInr(account.netPayable)}
              sublabel={`${account.structureName}${
                account.discountAmount > 0 ? ` (−${formatInr(account.discountAmount)} scholarship)` : ''
              }`}
            />
            <StatTile
              label="Total Paid"
              value={formatInr(account.paidAmount)}
              sublabel="Verified ledger receipts"
              tone="success"
            />
            <StatTile
              label="Balance Due"
              value={formatInr(account.dueAmount)}
              sublabel={account.dueAmount === 0 ? 'All dues cleared' : 'Outstanding fee balance'}
              tone={account.dueAmount > 0 ? 'danger' : 'success'}
            />
            <StatTile
              label="Installments"
              value={`${installments.filter((i) => i.status === 'paid').length} / ${installments.length}`}
              sublabel="Installments completed"
              tone="sun"
            />
          </div>

          {account.notes && (
            <Card raised className="px-5 py-3 text-xs text-[var(--text-muted)]">
              <strong className="text-[var(--text)]">Accounts Note:</strong> {account.notes}
            </Card>
          )}

          {/* Installments Schedule */}
          <Card className="overflow-hidden">
            <div className="p-5 border-b border-[var(--border)]">
              <h3 className="font-display text-base font-bold text-[var(--text)]">Installment Schedule</h3>
            </div>
            {installments.length === 0 ? (
              <p className="p-6 text-sm text-[var(--text-muted)]">
                No installment breakdown configured; fee is tracked at account level.
              </p>
            ) : (
              <Table className="border-0 rounded-none">
                <thead className="bg-[var(--surface-raised)] border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="px-5 py-3 font-medium">#</th>
                    <th className="px-5 py-3 font-medium">Installment</th>
                    <th className="px-5 py-3 font-medium">Due Date</th>
                    <th className="px-5 py-3 font-medium text-right">Amount</th>
                    <th className="px-5 py-3 font-medium text-right">Paid</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {installments.map((inst) => (
                    <tr key={inst.id} className="hover:bg-[var(--surface-raised)]/50 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                        {inst.installmentNumber}
                      </td>
                      <td className="px-5 py-3 font-medium text-[var(--text)]">{inst.title}</td>
                      <td className="px-5 py-3 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                        {inst.dueDate}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-[var(--text)] tabular-nums">
                        {formatInr(inst.amount)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-[var(--success)] tabular-nums">
                        {formatInr(inst.paidAmount)}
                      </td>
                      <td className="px-5 py-3 capitalize">
                        <InstallmentStatusBadge status={inst.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          {/* Payment & Adjustment Receipts */}
          <Card className="overflow-hidden">
            <div className="p-5 border-b border-[var(--border)] flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-[var(--text)]">
                Payment History &amp; Receipts
              </h3>
            </div>
            {payments.length === 0 ? (
              <p className="p-6 text-sm text-[var(--text-muted)]">No payments recorded yet.</p>
            ) : (
              <Table className="border-0 rounded-none">
                <thead className="bg-[var(--surface-raised)] border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Receipt #</th>
                    <th className="px-5 py-3 font-medium">Date</th>
                    <th className="px-5 py-3 font-medium">Type</th>
                    <th className="px-5 py-3 font-medium">Method</th>
                    <th className="px-5 py-3 font-medium text-right">Amount</th>
                    <th className="px-5 py-3 font-medium">Reference Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {payments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-[var(--surface-raised)]/50 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-[var(--accent-text)] whitespace-nowrap">
                        {pay.receiptNumber}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                        {pay.paymentDate}
                      </td>
                      <td className="px-5 py-3 text-xs capitalize text-[var(--text)]">{pay.entryType}</td>
                      <td className="px-5 py-3 text-xs uppercase text-[var(--text-muted)]">
                        {pay.paymentMethod.replace('_', ' ')}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          pay.entryType === 'refund' || pay.amount < 0
                            ? 'text-[var(--danger)]'
                            : 'text-[var(--success)]'
                        }`}
                      >
                        {pay.entryType === 'refund' ? `−${formatInr(pay.amount)}` : formatInr(pay.amount)}
                      </td>
                      <td className="px-5 py-3 text-xs text-[var(--text-muted)]">{pay.referenceNote || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
