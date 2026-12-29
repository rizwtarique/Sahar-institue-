import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  IndianRupee,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { AdminFeesOverview } from '../../lib/portalTypes';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  SearchBar,
  Table,
} from '../ui/DawnUI';

interface AdminFeesManagerProps {
  token: string;
  onNotify: (msg: string) => void;
}

type FeeTab = 'accounts' | 'payments' | 'structures';

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

const fieldClass =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

export function AdminFeesManager({ token, onNotify }: AdminFeesManagerProps) {
  const [data, setData] = useState<AdminFeesOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [subTab, setSubTab] = useState<FeeTab>('accounts');
  const [search, setSearch] = useState('');

  const [structForm, setStructForm] = useState({
    courseId: '',
    academicSessionId: '',
    name: '',
    totalAmount: '95000',
    installmentCount: '3',
    description: '',
  });
  const [confirmDeleteStructId, setConfirmDeleteStructId] = useState<string | null>(null);

  const [accountForm, setAccountForm] = useState({
    studentId: '',
    feeStructureId: '',
    totalAmount: '95000',
    discountAmount: '0',
    notes: '',
  });
  const [installmentRows, setInstallmentRows] = useState<
    Array<{ title: string; amount: string; dueDate: string }>
  >([
    { title: 'Admission & Term 1', amount: '45000', dueDate: new Date().toISOString().slice(0, 10) },
    { title: 'Term 2 Installment', amount: '50000', dueDate: new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10) },
  ]);

  const [payForm, setPayForm] = useState({
    studentId: '',
    entryType: 'payment' as 'payment' | 'adjustment' | 'refund',
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'upi' as 'upi' | 'cash' | 'bank_transfer' | 'cheque' | 'card' | 'adjustment',
    receiptNumber: '',
    referenceNote: '',
  });

  const loadFees = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.adminFees.getOverview(token);
      setData(res);
      setStructForm((prev) => ({
        ...prev,
        courseId: prev.courseId || res.courses[0]?.id || '',
      }));
      setAccountForm((prev) => ({
        ...prev,
        studentId: prev.studentId || res.students[0]?.id || '',
      }));
      setPayForm((prev) => ({
        ...prev,
        studentId: prev.studentId || res.students[0]?.id || '',
      }));
    } catch (err) {
      setError((err as Error).message || 'Unable to load fee management workspace.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadFees();
  }, [loadFees]);

  const handleStructureCreate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await portalApi.adminFees.createStructure(token, {
        courseId: structForm.courseId,
        academicSessionId: structForm.academicSessionId || null,
        name: structForm.name,
        totalAmount: Number(structForm.totalAmount),
        installmentCount: Number(structForm.installmentCount),
        description: structForm.description,
      });
      setStructForm((prev) => ({ ...prev, name: '', description: '' }));
      onNotify('Fee structure created.');
      await loadFees();
    } catch (err) {
      setError((err as Error).message || 'Failed to create fee structure.');
    } finally {
      setBusy(false);
    }
  };

  const handleStructureDelete = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      await portalApi.adminFees.deleteStructure(token, id);
      setConfirmDeleteStructId(null);
      onNotify('Fee structure removed.');
      await loadFees();
    } catch (err) {
      setError((err as Error).message || 'Failed to delete fee structure.');
    } finally {
      setBusy(false);
    }
  };

  const handleAccountSave = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await portalApi.adminFees.saveAccount(token, {
        studentId: accountForm.studentId,
        feeStructureId: accountForm.feeStructureId || null,
        totalAmount: Number(accountForm.totalAmount),
        discountAmount: Number(accountForm.discountAmount || 0),
        notes: accountForm.notes,
        installments: installmentRows
          .filter((r) => r.title.trim() && Number(r.amount) > 0 && r.dueDate)
          .map((r) => ({
            title: r.title.trim(),
            amount: Number(r.amount),
            dueDate: r.dueDate,
          })),
      });
      onNotify('Student fee account & installment schedule saved.');
      await loadFees();
    } catch (err) {
      setError((err as Error).message || 'Failed to save student fee account.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await portalApi.adminFees.recordPayment(token, {
        studentId: payForm.studentId,
        entryType: payForm.entryType,
        amount: Number(payForm.amount),
        paymentDate: payForm.paymentDate,
        paymentMethod: payForm.entryType === 'adjustment' ? 'adjustment' : payForm.paymentMethod,
        receiptNumber: payForm.receiptNumber,
        referenceNote: payForm.referenceNote,
      });
      setPayForm((prev) => ({
        ...prev,
        amount: '',
        receiptNumber: '',
        referenceNote: '',
      }));
      onNotify(`Ledger entry recorded (${res.receiptNumber}).`);
      await loadFees();
    } catch (err) {
      setError((err as Error).message || 'Failed to record payment entry.');
    } finally {
      setBusy(false);
    }
  };

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.accounts || []).filter((acc) => {
      if (!q) return true;
      return (
        acc.studentName.toLowerCase().includes(q) ||
        acc.registrationNumber.toLowerCase().includes(q) ||
        acc.batchName.toLowerCase().includes(q)
      );
    });
  }, [data?.accounts, search]);

  const selectedPayAccount = useMemo(
    () => (data?.accounts || []).find((a) => a.studentId === payForm.studentId) || null,
    [data?.accounts, payForm.studentId],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            Fee Structures, Student Accounts &amp; Payment Ledger
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Strict append-only payment ledger: past receipts are immutable; corrections post as audited adjustments or refunds.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void loadFees()} disabled={loading}>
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

      {error && <ErrorState message={error} onRetry={() => void loadFees()} />}

      <div
        role="tablist"
        aria-label="Fee management sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl"
      >
        {[
          { id: 'accounts' as const, label: 'Student Fee Accounts' },
          { id: 'payments' as const, label: 'Record Payment & Receipts' },
          { id: 'structures' as const, label: 'Fee Structures' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={subTab === item.id}
            onClick={() => setSubTab(item.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              subTab === item.id
                ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {subTab === 'accounts' && (
        <div className="space-y-6">
          <Card className="p-6">
            <form onSubmit={handleAccountSave} className="space-y-4">
              <h3 className="font-display text-base font-bold text-[var(--text)]">
                Configure Student Fee Account &amp; Installments
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="fee-acc-student" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Student
                  </label>
                  <select
                    id="fee-acc-student"
                    required
                    value={accountForm.studentId}
                    onChange={(e) => setAccountForm((p) => ({ ...p, studentId: e.target.value }))}
                    className={fieldClass}
                  >
                    {(data?.students || []).map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.admissionNumber})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fee-acc-structure" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Fee Structure Preset
                  </label>
                  <select
                    id="fee-acc-structure"
                    value={accountForm.feeStructureId}
                    onChange={(e) => {
                      const fId = e.target.value;
                      const chosen = (data?.structures || []).find((s) => s.id === fId);
                      setAccountForm((p) => ({
                        ...p,
                        feeStructureId: fId,
                        totalAmount: chosen ? String(chosen.totalAmount) : p.totalAmount,
                      }));
                    }}
                    className={fieldClass}
                  >
                    <option value="">Custom Fee Plan</option>
                    {(data?.structures || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({formatInr(s.totalAmount)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fee-acc-total" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Total Fee (₹)
                  </label>
                  <input
                    id="fee-acc-total"
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={accountForm.totalAmount}
                    onChange={(e) => setAccountForm((p) => ({ ...p, totalAmount: e.target.value }))}
                    className={`${fieldClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="fee-acc-discount" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Scholarship / Discount (₹)
                  </label>
                  <input
                    id="fee-acc-discount"
                    type="number"
                    min={0}
                    step="1"
                    value={accountForm.discountAmount}
                    onChange={(e) => setAccountForm((p) => ({ ...p, discountAmount: e.target.value }))}
                    className={`${fieldClass} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="fee-acc-notes" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Notes
                </label>
                <input
                  id="fee-acc-notes"
                  type="text"
                  value={accountForm.notes}
                  onChange={(e) => setAccountForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Scholarship reference or special billing note..."
                  className={fieldClass}
                />
              </div>

              <div className="space-y-2 border-t border-[var(--border)] pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[var(--text)]">Installment Schedule</p>
                  <button
                    type="button"
                    onClick={() =>
                      setInstallmentRows((prev) => [
                        ...prev,
                        {
                          title: `Installment ${prev.length + 1}`,
                          amount: '25000',
                          dueDate: new Date().toISOString().slice(0, 10),
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Installment</span>
                  </button>
                </div>
                {installmentRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Title"
                      aria-label={`Installment ${idx + 1} title`}
                      value={row.title}
                      onChange={(e) =>
                        setInstallmentRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r)),
                        )
                      }
                      className={`${fieldClass} sm:col-span-5 text-xs py-1.5`}
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Amount"
                      aria-label={`Installment ${idx + 1} amount`}
                      value={row.amount}
                      onChange={(e) =>
                        setInstallmentRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r)),
                        )
                      }
                      className={`${fieldClass} sm:col-span-3 text-xs py-1.5 tabular-nums`}
                    />
                    <input
                      type="date"
                      aria-label={`Installment ${idx + 1} due date`}
                      value={row.dueDate}
                      onChange={(e) =>
                        setInstallmentRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, dueDate: e.target.value } : r)),
                        )
                      }
                      className={`${fieldClass} sm:col-span-3 text-xs py-1.5`}
                    />
                    <button
                      type="button"
                      aria-label={`Remove installment ${idx + 1}`}
                      onClick={() =>
                        setInstallmentRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="sm:col-span-1 text-xs text-[var(--danger)] hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <Button type="submit" size="sm" disabled={busy || !accountForm.studentId} loading={busy}>
                {busy ? 'Saving...' : 'Save Student Fee Account'}
              </Button>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <div className="p-5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-[var(--text)]">
                Active Student Fee Balances ({filteredAccounts.length})
              </h3>
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder="Search student or registration #..."
                ariaLabel="Search student fee accounts"
                className="w-64"
              />
            </div>
            {filteredAccounts.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<IndianRupee className="h-5 w-5" aria-hidden="true" />}
                  title="No student fee accounts found"
                  description="Configure a student fee account above to track installments and payments."
                />
              </div>
            ) : (
              <Table className="rounded-none border-0">
                <thead className="bg-[var(--surface-raised)] border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium">Reg ID</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium text-right">Net Payable</th>
                    <th className="px-4 py-3 font-medium text-right">Paid</th>
                    <th className="px-4 py-3 font-medium text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredAccounts.map((acc) => (
                    <tr key={acc.id} className="hover:bg-[var(--surface-raised)]/50">
                      <td className="px-4 py-3 font-medium text-[var(--text)]">{acc.studentName}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">{acc.registrationNumber}</td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{acc.structureName}</td>
                      <td className="px-4 py-3 text-right font-mono text-[var(--text)] tabular-nums">
                        {formatInr(acc.netPayable)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[var(--success)] tabular-nums">
                        {formatInr(acc.paidAmount)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                          acc.dueAmount > 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'
                        }`}
                      >
                        {formatInr(acc.dueAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}

      {subTab === 'payments' && (
        <div className="space-y-6">
          <Card className="p-6">
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <h3 className="font-display text-base font-bold text-[var(--text)]">
                Append Payment Receipt or Audited Adjustment
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="fee-pay-student" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Student
                  </label>
                  <select
                    id="fee-pay-student"
                    required
                    value={payForm.studentId}
                    onChange={(e) => setPayForm((p) => ({ ...p, studentId: e.target.value }))}
                    className={fieldClass}
                  >
                    {(data?.students || []).map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.admissionNumber})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fee-pay-type" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Entry Type
                  </label>
                  <select
                    id="fee-pay-type"
                    value={payForm.entryType}
                    onChange={(e) =>
                      setPayForm((p) => ({
                        ...p,
                        entryType: e.target.value as 'payment' | 'adjustment' | 'refund',
                      }))
                    }
                    className={fieldClass}
                  >
                    <option value="payment">Fee Payment</option>
                    <option value="adjustment">Audit Adjustment (+ / −)</option>
                    <option value="refund">Fee Refund</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="fee-pay-amount" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Amount (₹)
                  </label>
                  <input
                    id="fee-pay-amount"
                    type="number"
                    step="0.01"
                    required
                    placeholder={payForm.entryType === 'adjustment' ? 'e.g. -2500 or 2500' : 'e.g. 25000'}
                    value={payForm.amount}
                    onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))}
                    className={`${fieldClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="fee-pay-date" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Payment Date
                  </label>
                  <input
                    id="fee-pay-date"
                    type="date"
                    required
                    value={payForm.paymentDate}
                    onChange={(e) => setPayForm((p) => ({ ...p, paymentDate: e.target.value }))}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="fee-pay-method" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Payment Method
                  </label>
                  <select
                    id="fee-pay-method"
                    value={payForm.entryType === 'adjustment' ? 'adjustment' : payForm.paymentMethod}
                    disabled={payForm.entryType === 'adjustment'}
                    onChange={(e) =>
                      setPayForm((p) => ({
                        ...p,
                        paymentMethod: e.target.value as 'upi' | 'cash' | 'bank_transfer' | 'cheque' | 'card' | 'adjustment',
                      }))
                    }
                    className={fieldClass}
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer / NEFT</option>
                    <option value="card">Debit / Credit Card</option>
                    <option value="cheque">Cheque</option>
                    {payForm.entryType === 'adjustment' && <option value="adjustment">Adjustment</option>}
                  </select>
                </div>
                <div>
                  <label htmlFor="fee-pay-receipt" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Receipt # (optional)
                  </label>
                  <input
                    id="fee-pay-receipt"
                    type="text"
                    value={payForm.receiptNumber}
                    onChange={(e) => setPayForm((p) => ({ ...p, receiptNumber: e.target.value }))}
                    placeholder="Auto-generated if blank"
                    className={`${fieldClass} font-mono`}
                  />
                </div>
              </div>

              {selectedPayAccount && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2.5 text-xs text-[var(--text)] flex flex-wrap gap-4 tabular-nums">
                  <span>
                    Net Payable: <strong>{formatInr(selectedPayAccount.netPayable)}</strong>
                  </span>
                  <span>
                    Paid: <strong className="text-[var(--success)]">{formatInr(selectedPayAccount.paidAmount)}</strong>
                  </span>
                  <span>
                    Balance Due:{' '}
                    <strong className={selectedPayAccount.dueAmount > 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'}>
                      {formatInr(selectedPayAccount.dueAmount)}
                    </strong>
                  </span>
                </div>
              )}

              <div>
                <label htmlFor="fee-pay-note" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Reference Note {payForm.entryType === 'adjustment' ? '(Required for adjustments)' : '(Optional)'}
                </label>
                <input
                  id="fee-pay-note"
                  type="text"
                  required={payForm.entryType === 'adjustment'}
                  value={payForm.referenceNote}
                  onChange={(e) => setPayForm((p) => ({ ...p, referenceNote: e.target.value }))}
                  placeholder="Transaction UTR, cheque number, or correction audit reason..."
                  className={fieldClass}
                />
              </div>

              <Button type="submit" size="sm" disabled={busy || !payForm.studentId} loading={busy}>
                <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{busy ? 'Recording...' : 'Append Ledger Entry'}</span>
              </Button>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <div className="p-5 border-b border-[var(--border)]">
              <h3 className="font-display text-base font-bold text-[var(--text)]">
                Append-Only Fee Ledger ({(data?.payments || []).length})
              </h3>
            </div>
            {(data?.payments || []).length === 0 ? (
              <p className="p-6 text-sm text-[var(--text-muted)]">No payment receipts recorded yet.</p>
            ) : (
              <Table className="rounded-none border-0">
                <thead className="bg-[var(--surface-raised)] border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Receipt #</th>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Method</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium">Audit Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {(data?.payments || []).map((pay) => (
                    <tr key={pay.id} className="hover:bg-[var(--surface-raised)]/50">
                      <td className="px-4 py-3 font-mono text-xs text-[var(--accent-text)] font-semibold whitespace-nowrap">
                        {pay.receiptNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--text)]">{pay.studentName}</p>
                        <p className="text-xs font-mono text-[var(--text-muted)]">{pay.registrationNumber}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {pay.paymentDate}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-[var(--text)]">{pay.entryType}</td>
                      <td className="px-4 py-3 text-xs uppercase text-[var(--text-muted)]">
                        {pay.paymentMethod.replace('_', ' ')}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          pay.entryType === 'refund' || pay.amount < 0
                            ? 'text-[var(--danger)]'
                            : 'text-[var(--success)]'
                        }`}
                      >
                        {pay.entryType === 'refund' ? `−${formatInr(pay.amount)}` : formatInr(pay.amount)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{pay.referenceNote || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}

      {subTab === 'structures' && (
        <div className="space-y-6">
          <Card className="p-6">
            <form onSubmit={handleStructureCreate} className="space-y-4">
              <h3 className="font-display text-base font-bold text-[var(--text)]">Create Course Fee Structure</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="fee-struct-course" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Course
                  </label>
                  <select
                    id="fee-struct-course"
                    required
                    value={structForm.courseId}
                    onChange={(e) => setStructForm((p) => ({ ...p, courseId: e.target.value }))}
                    className={fieldClass}
                  >
                    {(data?.courses || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.program})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fee-struct-session" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Academic Session
                  </label>
                  <select
                    id="fee-struct-session"
                    value={structForm.academicSessionId}
                    onChange={(e) => setStructForm((p) => ({ ...p, academicSessionId: e.target.value }))}
                    className={fieldClass}
                  >
                    <option value="">All Sessions</option>
                    {(data?.sessions || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fee-struct-name" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Plan Name
                  </label>
                  <input
                    id="fee-struct-name"
                    type="text"
                    required
                    placeholder="e.g. JEE 2-Year Standard"
                    value={structForm.name}
                    onChange={(e) => setStructForm((p) => ({ ...p, name: e.target.value }))}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="fee-struct-amount" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Total Fee (₹)
                  </label>
                  <input
                    id="fee-struct-amount"
                    type="number"
                    min={100}
                    required
                    value={structForm.totalAmount}
                    onChange={(e) => setStructForm((p) => ({ ...p, totalAmount: e.target.value }))}
                    className={`${fieldClass} tabular-nums`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="fee-struct-inst" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Installments
                  </label>
                  <input
                    id="fee-struct-inst"
                    type="number"
                    min={1}
                    max={24}
                    required
                    value={structForm.installmentCount}
                    onChange={(e) => setStructForm((p) => ({ ...p, installmentCount: e.target.value }))}
                    className={fieldClass}
                  />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="fee-struct-desc" className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Description
                  </label>
                  <input
                    id="fee-struct-desc"
                    type="text"
                    value={structForm.description}
                    onChange={(e) => setStructForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Includes study material kit & CBT test series..."
                    className={fieldClass}
                  />
                </div>
              </div>
              <Button type="submit" size="sm" disabled={busy || !structForm.courseId} loading={busy}>
                <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{busy ? 'Creating...' : 'Create Fee Structure'}</span>
              </Button>
            </form>
          </Card>

          <Card className="divide-y divide-[var(--border)] overflow-hidden">
            {(data?.structures || []).length === 0 ? (
              <p className="p-6 text-sm text-[var(--text-muted)]">No fee structures created yet.</p>
            ) : (
              (data?.structures || []).map((st) => (
                <div key={st.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-[var(--text)] text-sm">{st.name}</p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {st.courseName} · {st.sessionName} · {st.installmentCount} installment(s)
                    </p>
                    {st.description && <p className="text-xs text-[var(--text-muted)] mt-1">{st.description}</p>}
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-base font-bold text-[var(--accent-text)] tabular-nums">
                      {formatInr(st.totalAmount)}
                    </span>
                    {confirmDeleteStructId === st.id ? (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() => void handleStructureDelete(st.id)}
                        >
                          Confirm Delete
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setConfirmDeleteStructId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <IconButton
                        label={`Delete fee structure ${st.name}`}
                        onClick={() => setConfirmDeleteStructId(st.id)}
                        className="hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                    )}
                  </div>
                </div>
              ))
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
