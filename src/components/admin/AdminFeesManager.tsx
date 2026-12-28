import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  IndianRupee,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { AdminFeesOverview } from '../../lib/portalTypes';

interface AdminFeesManagerProps {
  token: string;
  onNotify: (msg: string) => void;
}

type FeeTab = 'accounts' | 'payments' | 'structures';

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function AdminFeesManager({ token, onNotify }: AdminFeesManagerProps) {
  const [data, setData] = useState<AdminFeesOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [subTab, setSubTab] = useState<FeeTab>('accounts');
  const [search, setSearch] = useState('');

  // Fee Structure form
  const [structForm, setStructForm] = useState({
    courseId: '',
    academicSessionId: '',
    name: '',
    totalAmount: '95000',
    installmentCount: '3',
    description: '',
  });
  const [confirmDeleteStructId, setConfirmDeleteStructId] = useState<string | null>(null);

  // Student Fee Account form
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

  // Payment / Audit Adjustment form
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
          <h2 className="font-display text-lg font-bold text-[#171321]">
            Fee Structures, Student Accounts &amp; Payment Ledger
          </h2>
          <p className="text-xs text-[#6B6675] mt-0.5">
            Strict append-only payment ledger: past receipts are immutable; corrections post as audited adjustments or refunds.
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

      {/* Sub-navigation */}
      <div
        role="tablist"
        aria-label="Fee management sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-white border border-[#E8E3EF] rounded-lg"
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
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              subTab === item.id
                ? 'bg-[#F7F3FF] text-[#5420B8]'
                : 'text-[#6B6675] hover:text-[#171321]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {subTab === 'accounts' && (
        <div className="space-y-6">
          <form onSubmit={handleAccountSave} className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#171321]">
              Configure Student Fee Account &amp; Installments
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="fee-acc-student" className="block text-xs font-medium text-[#6B6675] mb-1">Student</label>
                <select
                  id="fee-acc-student"
                  required
                  value={accountForm.studentId}
                  onChange={(e) => setAccountForm((p) => ({ ...p, studentId: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
                >
                  {(data?.students || []).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.admissionNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="fee-acc-structure" className="block text-xs font-medium text-[#6B6675] mb-1">Fee Structure Preset</label>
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
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                <label htmlFor="fee-acc-total" className="block text-xs font-medium text-[#6B6675] mb-1">Total Fee (₹)</label>
                <input
                  id="fee-acc-total"
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={accountForm.totalAmount}
                  onChange={(e) => setAccountForm((p) => ({ ...p, totalAmount: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="fee-acc-discount" className="block text-xs font-medium text-[#6B6675] mb-1">Scholarship / Discount (₹)</label>
                <input
                  id="fee-acc-discount"
                  type="number"
                  min={0}
                  step="1"
                  value={accountForm.discountAmount}
                  onChange={(e) => setAccountForm((p) => ({ ...p, discountAmount: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="fee-acc-notes" className="block text-xs font-medium text-[#6B6675] mb-1">Notes</label>
              <input
                id="fee-acc-notes"
                type="text"
                value={accountForm.notes}
                onChange={(e) => setAccountForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Scholarship reference or special billing note..."
                className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-2 border-t border-[#E8E3EF] pt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#171321]">Installment Schedule</p>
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#5420B8] cursor-pointer"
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
                    className="sm:col-span-5 rounded-lg border border-[#E8E3EF] px-3 py-1.5 text-xs"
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
                    className="sm:col-span-3 rounded-lg border border-[#E8E3EF] px-3 py-1.5 text-xs tabular-nums"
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
                    className="sm:col-span-3 rounded-lg border border-[#E8E3EF] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    aria-label={`Remove installment ${idx + 1}`}
                    onClick={() =>
                      setInstallmentRows((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="sm:col-span-1 text-xs text-[#B42318] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy || !accountForm.studentId}
              className="px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save Student Fee Account'}
            </button>
          </form>

          <section className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
            <div className="p-5 border-b border-[#E8E3EF] flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-[#171321]">
                Active Student Fee Balances ({filteredAccounts.length})
              </h3>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student or registration #..."
                aria-label="Search student fee accounts"
                className="rounded-lg border border-[#E8E3EF] px-3 py-1.5 text-xs w-60"
              />
            </div>
            {filteredAccounts.length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">No student fee accounts configured yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF8FE] border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Student</th>
                      <th className="px-4 py-3 font-medium">Reg ID</th>
                      <th className="px-4 py-3 font-medium">Plan</th>
                      <th className="px-4 py-3 font-medium text-right">Net Payable</th>
                      <th className="px-4 py-3 font-medium text-right">Paid</th>
                      <th className="px-4 py-3 font-medium text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E3EF]">
                    {filteredAccounts.map((acc) => (
                      <tr key={acc.id}>
                        <td className="px-4 py-3 font-medium text-[#171321]">{acc.studentName}</td>
                        <td className="px-4 py-3 font-mono text-xs text-[#6B6675]">{acc.registrationNumber}</td>
                        <td className="px-4 py-3 text-xs text-[#6B6675]">{acc.structureName}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatInr(acc.netPayable)}</td>
                        <td className="px-4 py-3 text-right font-mono text-[#15803D] tabular-nums">
                          {formatInr(acc.paidAmount)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                            acc.dueAmount > 0 ? 'text-[#B42318]' : 'text-[#15803D]'
                          }`}
                        >
                          {formatInr(acc.dueAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'payments' && (
        <div className="space-y-6">
          <form onSubmit={handleRecordPayment} className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#171321]">
              Append Payment Receipt or Audited Adjustment
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label htmlFor="fee-pay-student" className="block text-xs font-medium text-[#6B6675] mb-1">Student</label>
                <select
                  id="fee-pay-student"
                  required
                  value={payForm.studentId}
                  onChange={(e) => setPayForm((p) => ({ ...p, studentId: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
                >
                  {(data?.students || []).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.admissionNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="fee-pay-type" className="block text-xs font-medium text-[#6B6675] mb-1">Entry Type</label>
                <select
                  id="fee-pay-type"
                  value={payForm.entryType}
                  onChange={(e) =>
                    setPayForm((p) => ({
                      ...p,
                      entryType: e.target.value as 'payment' | 'adjustment' | 'refund',
                    }))
                  }
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
                >
                  <option value="payment">Fee Payment</option>
                  <option value="adjustment">Audit Adjustment (+ / −)</option>
                  <option value="refund">Fee Refund</option>
                </select>
              </div>
              <div>
                <label htmlFor="fee-pay-amount" className="block text-xs font-medium text-[#6B6675] mb-1">Amount (₹)</label>
                <input
                  id="fee-pay-amount"
                  type="number"
                  step="0.01"
                  required
                  placeholder={payForm.entryType === 'adjustment' ? 'e.g. -2500 or 2500' : 'e.g. 25000'}
                  value={payForm.amount}
                  onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="fee-pay-date" className="block text-xs font-medium text-[#6B6675] mb-1">Payment Date</label>
                <input
                  id="fee-pay-date"
                  type="date"
                  required
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm((p) => ({ ...p, paymentDate: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="fee-pay-method" className="block text-xs font-medium text-[#6B6675] mb-1">Payment Method</label>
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
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                <label htmlFor="fee-pay-receipt" className="block text-xs font-medium text-[#6B6675] mb-1">Receipt # (optional)</label>
                <input
                  id="fee-pay-receipt"
                  type="text"
                  value={payForm.receiptNumber}
                  onChange={(e) => setPayForm((p) => ({ ...p, receiptNumber: e.target.value }))}
                  placeholder="Auto-generated if blank"
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            {selectedPayAccount && (
              <div className="rounded-lg bg-[#F7F3FF] px-4 py-2.5 text-xs text-[#171321] flex flex-wrap gap-4 tabular-nums">
                <span>Net Payable: <strong>{formatInr(selectedPayAccount.netPayable)}</strong></span>
                <span>Paid: <strong className="text-[#15803D]">{formatInr(selectedPayAccount.paidAmount)}</strong></span>
                <span>Balance Due: <strong className="text-[#B42318]">{formatInr(selectedPayAccount.dueAmount)}</strong></span>
              </div>
            )}

            <div>
              <label htmlFor="fee-pay-note" className="block text-xs font-medium text-[#6B6675] mb-1">
                Reference Note {payForm.entryType === 'adjustment' ? '(Required for adjustments)' : '(Optional)'}
              </label>
              <input
                id="fee-pay-note"
                type="text"
                required={payForm.entryType === 'adjustment'}
                value={payForm.referenceNote}
                onChange={(e) => setPayForm((p) => ({ ...p, referenceNote: e.target.value }))}
                placeholder="Transaction UTR, cheque number, or correction audit reason..."
                className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !payForm.studentId}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
            >
              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busy ? 'Recording...' : 'Append Ledger Entry'}</span>
            </button>
          </form>

          <section className="rounded-xl border border-[#E8E3EF] bg-white overflow-hidden">
            <div className="p-5 border-b border-[#E8E3EF]">
              <h3 className="font-display text-base font-bold text-[#171321]">
                Append-Only Fee Ledger ({(data?.payments || []).length})
              </h3>
            </div>
            {(data?.payments || []).length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">No payment receipts recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF8FE] border-b border-[#E8E3EF] text-xs text-[#6B6675]">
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
                  <tbody className="divide-y divide-[#E8E3EF]">
                    {(data?.payments || []).map((pay) => (
                      <tr key={pay.id}>
                        <td className="px-4 py-3 font-mono text-xs text-[#5420B8] font-semibold whitespace-nowrap">
                          {pay.receiptNumber}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#171321]">{pay.studentName}</p>
                          <p className="text-xs font-mono text-[#6B6675]">{pay.registrationNumber}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#6B6675] whitespace-nowrap">
                          {pay.paymentDate}
                        </td>
                        <td className="px-4 py-3 text-xs capitalize">{pay.entryType}</td>
                        <td className="px-4 py-3 text-xs uppercase text-[#6B6675]">
                          {pay.paymentMethod.replace('_', ' ')}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            pay.entryType === 'refund' || pay.amount < 0 ? 'text-[#B42318]' : 'text-[#15803D]'
                          }`}
                        >
                          {pay.entryType === 'refund' ? `−${formatInr(pay.amount)}` : formatInr(pay.amount)}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#6B6675]">{pay.referenceNote || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'structures' && (
        <div className="space-y-6">
          <form onSubmit={handleStructureCreate} className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#171321]">Create Course Fee Structure</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="fee-struct-course" className="block text-xs font-medium text-[#6B6675] mb-1">Course</label>
                <select
                  id="fee-struct-course"
                  required
                  value={structForm.courseId}
                  onChange={(e) => setStructForm((p) => ({ ...p, courseId: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
                >
                  {(data?.courses || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.program})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="fee-struct-session" className="block text-xs font-medium text-[#6B6675] mb-1">Academic Session</label>
                <select
                  id="fee-struct-session"
                  value={structForm.academicSessionId}
                  onChange={(e) => setStructForm((p) => ({ ...p, academicSessionId: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                <label htmlFor="fee-struct-name" className="block text-xs font-medium text-[#6B6675] mb-1">Plan Name</label>
                <input
                  id="fee-struct-name"
                  type="text"
                  required
                  placeholder="e.g. JEE 2-Year Standard"
                  value={structForm.name}
                  onChange={(e) => setStructForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="fee-struct-amount" className="block text-xs font-medium text-[#6B6675] mb-1">Total Fee (₹)</label>
                <input
                  id="fee-struct-amount"
                  type="number"
                  min={100}
                  required
                  value={structForm.totalAmount}
                  onChange={(e) => setStructForm((p) => ({ ...p, totalAmount: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label htmlFor="fee-struct-inst" className="block text-xs font-medium text-[#6B6675] mb-1">Installments</label>
                <input
                  id="fee-struct-inst"
                  type="number"
                  min={1}
                  max={24}
                  required
                  value={structForm.installmentCount}
                  onChange={(e) => setStructForm((p) => ({ ...p, installmentCount: e.target.value }))}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="fee-struct-desc" className="block text-xs font-medium text-[#6B6675] mb-1">Description</label>
                <input
                  id="fee-struct-desc"
                  type="text"
                  value={structForm.description}
                  onChange={(e) => setStructForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Includes study material kit & CBT test series..."
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy || !structForm.courseId}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] cursor-pointer"
            >
              <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busy ? 'Creating...' : 'Create Fee Structure'}</span>
            </button>
          </form>

          <section className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
            {(data?.structures || []).length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">No fee structures created yet.</p>
            ) : (
              (data?.structures || []).map((st) => (
                <div key={st.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-[#171321] text-sm">{st.name}</p>
                    <p className="text-xs text-[#6B6675] mt-0.5">
                      {st.courseName} · {st.sessionName} · {st.installmentCount} installment(s)
                    </p>
                    {st.description && <p className="text-xs text-[#6B6675] mt-1">{st.description}</p>}
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-base font-bold text-[#5420B8] tabular-nums">
                      {formatInr(st.totalAmount)}
                    </span>
                    {confirmDeleteStructId === st.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleStructureDelete(st.id)}
                          className="px-2.5 py-1 rounded bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteStructId(null)}
                          className="px-2.5 py-1 rounded border border-[#E8E3EF] text-xs text-[#6B6675] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete fee structure ${st.name}`}
                        onClick={() => setConfirmDeleteStructId(st.id)}
                        className="p-1.5 rounded-lg text-[#6B6675] hover:text-[#B42318] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
}
