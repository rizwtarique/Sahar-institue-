import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Phone,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../../lib/api';
import type { Enquiry } from '../../lib/types';
import { isEnquiryDone } from '../../lib/advancedUtils';
import { buildTelHref, sanitizeCsvCell } from '../../lib/validation';

interface EnquiriesManagerProps {
  token: string;
  enquiries: Enquiry[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export const EnquiriesManager: React.FC<EnquiriesManagerProps> = ({
  token,
  enquiries,
  onRefresh,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [bucketFilter, setBucketFilter] = useState<'ALL' | 'PENDING' | 'DONE'>('ALL');
  const [programFilter, setProgramFilter] = useState<'ALL' | 'JEE' | 'NEET'>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const counts = useMemo(() => {
    let pending = 0;
    let done = 0;
    for (const item of enquiries) {
      if (isEnquiryDone(item.status)) done += 1;
      else pending += 1;
    }
    return { all: enquiries.length, pending, done };
  }, [enquiries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((item) => {
      const done = isEnquiryDone(item.status);
      if (bucketFilter === 'PENDING' && done) return false;
      if (bucketFilter === 'DONE' && !done) return false;
      if (programFilter !== 'ALL' && item.program !== programFilter) return false;
      if (!q) return true;
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.parentName.toLowerCase().includes(q) ||
        item.phone.includes(q) ||
        item.currentClass.toLowerCase().includes(q) ||
        item.adminNotes.toLowerCase().includes(q)
      );
    });
  }, [enquiries, bucketFilter, programFilter, search]);

  const handleToggleDone = async (enq: Enquiry) => {
    const currentlyDone = isEnquiryDone(enq.status);
    const nextStatus = currentlyDone ? 'new' : 'closed';
    setBusyId(enq.id);
    try {
      await api.updateEnquiryCrm(token, enq.id, { status: nextStatus });
      await onRefresh();
      onToast(
        currentlyDone
          ? `${enq.studentName} moved back to Pending.`
          : `${enq.studentName} marked as Done.`,
      );
    } catch (err) {
      onToast((err as Error).message || 'Unable to update enquiry status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveNotes = async (enq: Enquiry) => {
    setBusyId(enq.id);
    try {
      await api.updateEnquiryCrm(token, enq.id, { adminNotes: noteDraft.trim() });
      setEditingNotesId(null);
      await onRefresh();
      onToast('Call note saved.');
    } catch (err) {
      onToast((err as Error).message || 'Failed to save note.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await api.deleteEnquiry(token, id);
      setConfirmDeleteId(null);
      await onRefresh();
      onToast('Enquiry deleted.');
    } catch (err) {
      onToast((err as Error).message || 'Failed to delete enquiry.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const exportCsv = () => {
    const headers = [
      'ID',
      'Student Name',
      'Parent Name',
      'Phone',
      'Program',
      'Class',
      'Preferred Callback',
      'Status',
      'Created At',
      'Call Notes',
    ];
    const rows = filtered.map((e) =>
      [
        e.id,
        e.studentName,
        e.parentName,
        e.phone,
        e.program,
        e.currentClass,
        e.preferredCallbackTime,
        isEnquiryDone(e.status) ? 'Done' : 'Pending',
        e.createdAt,
        e.adminNotes,
      ]
        .map(sanitizeCsvCell)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sahar-enquiries.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#171321]">
            Manage Enquiries
          </h2>
          <p className="text-sm text-[#4F4A5C]">
            Review student enquiries, call the student or parent directly, and mark calls as done once completed.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#E8E3EF] bg-white px-3.5 py-2 text-xs font-semibold text-[#171321] hover:bg-[#F7F3FF] disabled:opacity-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E8E3EF] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'ALL', label: `All (${counts.all})` },
              { id: 'PENDING', label: `Pending (${counts.pending})` },
              { id: 'DONE', label: `Done (${counts.done})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBucketFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                bucketFilter === tab.id
                  ? 'bg-[#5420B8] text-white'
                  : 'bg-[#FAF8FE] text-[#4F4A5C] border border-[#E8E3EF] hover:border-[#5420B8]/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6675]" />
            <input
              type="search"
              placeholder="Search student, phone, class..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-[#E8E3EF] pl-9 pr-3 py-2 text-xs text-[#171321] focus:border-[#5420B8] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by program"
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value as 'ALL' | 'JEE' | 'NEET')}
            className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171321]"
          >
            <option value="ALL">All Programs</option>
            <option value="JEE">JEE</option>
            <option value="NEET">NEET</option>
          </select>
        </div>
      </div>

      {/* Enquiries List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6CEE6] bg-white p-10 text-center">
          <p className="font-display text-base font-bold text-[#171321]">No matching enquiries</p>
          <p className="mt-1 text-sm text-[#6B6675]">
            {enquiries.length === 0
              ? 'New student enquiries from the admission form will appear here.'
              : 'Try switching your filter or search query.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((enq) => {
            const done = isEnquiryDone(enq.status);
            const telHref = buildTelHref(enq.phone);
            const isBusy = busyId === enq.id;
            const isEditingNote = editingNotesId === enq.id;

            return (
              <article
                key={enq.id}
                className={`rounded-xl border bg-white p-4 sm:p-5 transition-colors ${
                  done ? 'border-[#E8E3EF] bg-[#FAF8FE]/60' : 'border-[#DDD6FE] shadow-xs'
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-[#171321]">
                        {enq.studentName}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          done
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {done ? 'Done' : 'Pending Call'}
                      </span>
                      <span className="rounded-md bg-[#F5F1FF] px-2 py-0.5 text-[11px] font-semibold text-[#5420B8]">
                        {enq.program}
                      </span>
                      {enq.currentClass && (
                        <span className="text-xs text-[#6B6675]">{enq.currentClass}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4F4A5C]">
                      <span className="font-mono font-semibold text-[#171321] tabular-nums">
                        {enq.phone}
                      </span>
                      {enq.parentName && <span>Parent: {enq.parentName}</span>}
                      {enq.preferredCallbackTime && (
                        <span>Callback: {enq.preferredCallbackTime}</span>
                      )}
                      <span className="text-[#6B6675]">
                        {new Date(enq.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    {enq.adminNotes && !isEditingNote && (
                      <p className="text-xs text-[#4F4A5C] bg-[#FAF8FE] border border-[#E8E3EF] rounded-lg px-3 py-2 mt-2">
                        <strong className="text-[#171321]">Call note:</strong> {enq.adminNotes}
                      </p>
                    )}
                  </div>

                  {/* Primary Call Student + Mark as Done actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {telHref && (
                      <a
                        href={telHref}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#5420B8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#431896] transition-colors"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Call Student</span>
                      </a>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleDone(enq)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        done
                          ? 'border border-[#E8E3EF] bg-white text-[#4F4A5C] hover:bg-[#F7F3FF]'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {done ? (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reopen</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mark as Done</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (isEditingNote) {
                          setEditingNotesId(null);
                        } else {
                          setEditingNotesId(enq.id);
                          setNoteDraft(enq.adminNotes || '');
                        }
                      }}
                      className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-semibold text-[#171321] hover:bg-[#F7F3FF] cursor-pointer"
                    >
                      {isEditingNote ? 'Cancel Note' : enq.adminNotes ? 'Edit Note' : 'Add Note'}
                    </button>

                    {confirmDeleteId === enq.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(enq.id)}
                          className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[#E8E3EF] px-2.5 py-2 text-xs text-[#6B6675] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete enquiry from ${enq.studentName}`}
                        onClick={() => setConfirmDeleteId(enq.id)}
                        className="rounded-lg border border-[#E8E3EF] p-2 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditingNote && (
                  <div className="mt-3 pt-3 border-t border-[#E8E3EF] flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Write call summary (e.g. parent interested in Class 11 JEE batch)..."
                      className="flex-1 rounded-lg border border-[#E8E3EF] px-3 py-2 text-xs text-[#171321] focus:border-[#5420B8] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSaveNotes(enq)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5420B8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#431896] cursor-pointer disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Save Note</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
