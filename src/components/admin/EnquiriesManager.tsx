import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Phone,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { api } from '../../lib/api';
import type { Enquiry } from '../../lib/types';
import { isEnquiryDone } from '../../lib/advancedUtils';
import { buildTelHref, sanitizeCsvCell } from '../../lib/validation';
import { Badge, Button, Card, EmptyState, SearchBar } from '../ui/DawnUI';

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
          <h2 className="font-display text-xl font-bold text-[var(--text)]">
            Manage Enquiries
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Review student enquiries, call the student or parent directly, and mark calls as done once completed.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={exportCsv}
          disabled={filtered.length === 0}
          className="self-start"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Export CSV</span>
        </Button>
      </div>

      {/* Filters & Search */}
      <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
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
                  ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                  : 'bg-[var(--surface-raised)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search student, phone, class..."
            ariaLabel="Search enquiries"
            className="flex-1 sm:w-64 sm:flex-none"
          />
          <select
            aria-label="Filter by program"
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value as 'ALL' | 'JEE' | 'NEET')}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)]"
          >
            <option value="ALL">All Programs</option>
            <option value="JEE">JEE</option>
            <option value="NEET">NEET</option>
          </select>
        </div>
      </Card>

      {/* Enquiries List */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching enquiries"
          description={
            enquiries.length === 0
              ? 'New student enquiries from the admission form will appear here.'
              : 'Try switching your filter or search query.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((enq) => {
            const done = isEnquiryDone(enq.status);
            const telHref = buildTelHref(enq.phone);
            const isBusy = busyId === enq.id;
            const isEditingNote = editingNotesId === enq.id;

            return (
              <Card
                key={enq.id}
                raised={done}
                className={`p-4 sm:p-5 transition-colors ${!done ? 'border-[var(--sun-500)]/45' : ''}`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-[var(--text)]">
                        {enq.studentName}
                      </h3>
                      <Badge
                        tone={done ? 'success' : 'warning'}
                        icon={
                          done ? (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3 w-3" aria-hidden="true" />
                          )
                        }
                      >
                        {done ? 'Done' : 'Pending Call'}
                      </Badge>
                      <Badge tone="neutral">{enq.program}</Badge>
                      {enq.currentClass && (
                        <span className="text-xs text-[var(--text-muted)]">{enq.currentClass}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
                      <span className="font-mono font-semibold text-[var(--text)] tabular-nums">
                        {enq.phone}
                      </span>
                      {enq.parentName && <span>Parent: {enq.parentName}</span>}
                      {enq.preferredCallbackTime && (
                        <span>Callback: {enq.preferredCallbackTime}</span>
                      )}
                      <span>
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
                      <p className="text-xs text-[var(--text-muted)] bg-[var(--surface-raised)] border border-[var(--border)] rounded-lg px-3 py-2 mt-2">
                        <strong className="text-[var(--text)]">Call note:</strong> {enq.adminNotes}
                      </p>
                    )}
                  </div>

                  {/* Primary Call Student + Mark as Done actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {telHref && (
                      <a
                        href={telHref}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sun-500)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-950)] hover:bg-[var(--sun-300)] transition-colors"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Call Student</span>
                      </a>
                    )}

                    <Button
                      variant={done ? 'outline' : 'secondary'}
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleToggleDone(enq)}
                    >
                      {done ? (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reopen</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
                          <span>Mark as Done</span>
                        </>
                      )}
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (isEditingNote) {
                          setEditingNotesId(null);
                        } else {
                          setEditingNotesId(enq.id);
                          setNoteDraft(enq.adminNotes || '');
                        }
                      }}
                    >
                      {isEditingNote ? 'Cancel Note' : enq.adminNotes ? 'Edit Note' : 'Add Note'}
                    </Button>

                    {confirmDeleteId === enq.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleDelete(enq.id)}
                        >
                          Confirm Delete
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete enquiry from ${enq.studentName}`}
                        onClick={() => setConfirmDeleteId(enq.id)}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditingNote && (
                  <div className="mt-3 pt-3 border-t border-[var(--border)] flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Write call summary (e.g. parent interested in Class 11 JEE batch)..."
                      className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleSaveNotes(enq)}
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Save Note</span>
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
