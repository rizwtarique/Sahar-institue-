import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileUp,
  RefreshCw,
  Send,
} from 'lucide-react';
import {
  formatDueDateDisplay,
  getSubmissionStatusTextClass,
  MAX_SUBMISSION_FILE_BYTES,
  SUBMISSION_STATUS_LABELS,
} from '../../lib/assignmentsValidation';
import { validateGoogleDriveUrl } from '../../lib/materialsValidation';
import { portalApi } from '../../lib/portalApi';
import type {
  StudentAssignmentItem,
  StudentAssignmentsResponse,
} from '../../lib/portalTypes';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  SearchBar,
  Skeleton,
  StatTile,
  ToastBanner,
} from '../ui/DawnUI';

interface StudentAssignmentsPanelProps {
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
}

type StatusFilter = 'all' | 'pending' | 'submitted' | 'evaluated' | 'returned';

export function StudentAssignmentsPanel({
  token,
  onAuthError,
}: StudentAssignmentsPanelProps) {
  const [data, setData] = useState<StudentAssignmentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [batchFilter, setBatchFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Active inline submission editor
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(null);
  const [submissionUrl, setSubmissionUrl] = useState('');
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [fileDataUrl, setFileDataUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Short-lived signed file URLs keyed by submissionId
  const [signedLinks, setSignedLinks] = useState<
    Record<string, { url: string; filename: string }>
  >({});
  const [fetchingFileId, setFetchingFileId] = useState<string | null>(null);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await portalApi.student.getAssignments(token);
      setData(res);
    } catch (err) {
      onAuthError(err, 'Unable to load batch homework assignments.');
    } finally {
      setLoading(false);
    }
  }, [token, onAuthError]);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  const counts = useMemo(() => {
    const items = data?.assignments || [];
    let pending = 0;
    let submitted = 0;
    let evaluated = 0;
    for (const a of items) {
      if (!a.mySubmission) {
        pending += 1;
      } else if (a.mySubmission.status === 'evaluated') {
        evaluated += 1;
      } else if (a.mySubmission.status === 'returned') {
        pending += 1;
      } else {
        submitted += 1;
      }
    }
    return { total: items.length, pending, submitted, evaluated };
  }, [data?.assignments]);

  const filteredAssignments = useMemo(() => {
    const list = data?.assignments || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((a) => {
      if (batchFilter && a.batchId !== batchFilter) return false;
      const st = a.mySubmission?.status || 'pending';
      if (statusFilter === 'pending' && st !== 'pending') return false;
      if (statusFilter === 'submitted' && st !== 'submitted' && st !== 'late') return false;
      if (statusFilter === 'evaluated' && st !== 'evaluated') return false;
      if (statusFilter === 'returned' && st !== 'returned') return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.subjectName.toLowerCase().includes(q) ||
        a.batchName.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q)
      );
    });
  }, [data?.assignments, batchFilter, statusFilter, searchQuery]);

  const driveCheck = useMemo(() => {
    if (!submissionUrl.trim()) return null;
    return validateGoogleDriveUrl(submissionUrl);
  }, [submissionUrl]);

  const openEditor = (item: StudentAssignmentItem) => {
    setErrorMessage('');
    setStatusMessage('');
    if (activeAssignmentId === item.id) {
      setActiveAssignmentId(null);
      return;
    }
    setActiveAssignmentId(item.id);
    setSubmissionUrl(item.mySubmission?.submissionUrl || '');
    setSubmissionNotes(item.mySubmission?.submissionNotes || '');
    setFileDataUrl('');
    setFileName('');
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMessage('');
    const file = e.target.files?.[0];
    if (!file) {
      setFileDataUrl('');
      setFileName('');
      return;
    }
    if (file.size > MAX_SUBMISSION_FILE_BYTES) {
      setErrorMessage(
        `Selected file (${(file.size / 1_000_000).toFixed(2)} MB) exceeds the 2.5 MB direct upload limit. Compress your PDF or paste a Google Drive link instead.`,
      );
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFileDataUrl(reader.result);
        setFileName(file.name);
      }
    };
    reader.onerror = () => {
      setErrorMessage('Could not read the selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent, assignmentId: string) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    let cleanUrl = '';
    if (submissionUrl.trim()) {
      const check = validateGoogleDriveUrl(submissionUrl);
      if (!check.valid || !check.normalizedUrl) {
        setErrorMessage(check.error || 'Enter a valid Google Drive link.');
        return;
      }
      cleanUrl = check.normalizedUrl;
    }

    if (!cleanUrl && !fileDataUrl && submissionNotes.trim().length < 5) {
      setErrorMessage(
        'Upload a PDF/image file, paste a Google Drive link, or write solution notes (at least 5 characters).',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await portalApi.student.submitAssignment(token, {
        assignmentId,
        submissionUrl: cleanUrl,
        submissionNotes: submissionNotes.trim(),
        fileDataUrl,
        fileName,
      });
      setStatusMessage(
        res.status === 'late'
          ? 'Homework submitted (marked late after due date).'
          : 'Homework submitted successfully.',
      );
      setActiveAssignmentId(null);
      setFileDataUrl('');
      setFileName('');
      await loadAssignments();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to submit assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFetchFileLink = async (submissionId: string) => {
    setFetchingFileId(submissionId);
    setErrorMessage('');
    try {
      const res = await portalApi.student.getSubmissionFileUrl(token, submissionId);
      setSignedLinks((prev) => ({
        ...prev,
        [submissionId]: { url: res.signedUrl, filename: res.filename },
      }));
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to fetch signed download link.');
    } finally {
      setFetchingFileId(null);
    }
  };

  return (
    <div className="space-y-6">
      {data?.migrationPending && (
        <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)]">
          <strong>Notice:</strong> Assignment tables await activation by an institute administrator (
          <span className="font-mono">supabase/migrations/0011_assignments_system.sql</span>).
        </div>
      )}

      {errorMessage && <ErrorState message={errorMessage} />}
      {statusMessage && (
        <ToastBanner
          message={statusMessage}
          tone="success"
          onDismiss={() => setStatusMessage('')}
        />
      )}

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Total Assignments" value={counts.total} />
        <StatTile label="Action Needed" value={counts.pending} tone="warning" icon={<Clock className="h-4 w-4" />} />
        <StatTile label="Awaiting Grading" value={counts.submitted} tone="sun" />
        <StatTile label="Evaluated" value={counts.evaluated} tone="success" icon={<CheckCircle2 className="h-4 w-4" />} />
      </div>

      {/* Filters & Assignments List */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text)]">
              Batch Homework &amp; Submissions ({filteredAssignments.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Upload solved PDFs/images or attach a shared Google Drive homework link before each due date.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadAssignments()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <div
            role="tablist"
            aria-label="Filter assignments by submission status"
            className="flex flex-wrap items-center gap-1 p-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl"
          >
            {(
              [
                ['all', 'All'],
                ['pending', 'Pending'],
                ['submitted', 'Submitted'],
                ['evaluated', 'Evaluated'],
                ['returned', 'Returned'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={statusFilter === key}
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === key
                    ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter assignments by batch"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
            >
              <option value="">All Enrolled Batches</option>
              {(data?.batches || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search title or subject..."
              ariaLabel="Search assignments"
              className="w-52"
            />
          </div>
        </div>

        {loading && !data ? (
          <div className="space-y-3 border-t border-[var(--border)] pt-4" aria-label="Loading assignments">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-24 w-full" />
            ))}
          </div>
        ) : filteredAssignments.length === 0 ? (
          <div className="border-t border-[var(--border)] pt-4">
            <EmptyState
              title="No Assignments Found"
              description={
                (data?.assignments || []).length === 0
                  ? 'Your faculty have not published any homework assignments for your batches yet.'
                  : 'Clear one of the active filters above to see all published assignments.'
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {filteredAssignments.map((item) => {
              const sub = item.mySubmission;
              const statusKey = sub?.status || 'pending';
              const canSubmit = statusKey !== 'evaluated';
              const isOpen = activeAssignmentId === item.id;
              const signed = sub ? signedLinks[sub.id] : undefined;

              return (
                <article key={item.id} className="py-5 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <h3 className="font-display text-sm font-bold text-[var(--text)]">
                          {item.title}
                        </h3>
                        <span className={`text-xs ${getSubmissionStatusTextClass(statusKey)}`}>
                          {SUBMISSION_STATUS_LABELS[statusKey]}
                        </span>
                        {!sub && item.isOverdue && (
                          <span className="text-xs font-semibold text-[var(--danger)]">Overdue</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="font-semibold text-[var(--accent-text)]">{item.subjectName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.batchName}</span>
                        <span aria-hidden="true">·</span>
                        <span>By {item.facultyName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Due {formatDueDateDisplay(item.dueDate)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">Max {item.maxMarks} marks</span>
                      </div>

                      {item.description && (
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">{item.description}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.referenceUrl && (
                        <a
                          href={item.referenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)] whitespace-nowrap"
                        >
                          <span>Question Sheet</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      )}

                      {canSubmit && (
                        <Button
                          variant={isOpen ? 'outline' : 'primary'}
                          size="sm"
                          onClick={() => openEditor(item)}
                          aria-expanded={isOpen}
                        >
                          <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {isOpen
                              ? 'Close Form'
                              : sub
                                ? 'Update Submission'
                                : 'Submit Homework'}
                          </span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Existing submission summary + faculty feedback */}
                  {sub && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-[var(--text)]">
                          Your Submission{' '}
                          <span className="font-mono font-normal text-[var(--text-muted)] tabular-nums ml-1">
                            ({sub.submittedAt.slice(0, 16).replace('T', ' ')})
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {sub.submissionUrl && (
                            <a
                              href={sub.submissionUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline"
                            >
                              <span>Open Drive Link</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                          {sub.hasUploadedFile && (
                            signed ? (
                              <a
                                href={signed.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-[var(--success)] hover:underline"
                              >
                                <Download className="h-3 w-3" aria-hidden="true" />
                                <span>Download {signed.filename}</span>
                              </a>
                            ) : (
                              <button
                                type="button"
                                disabled={fetchingFileId === sub.id}
                                onClick={() => void handleFetchFileLink(sub.id)}
                                className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline cursor-pointer disabled:opacity-60"
                              >
                                <Download className="h-3 w-3" aria-hidden="true" />
                                <span>
                                  {fetchingFileId === sub.id
                                    ? 'Preparing file...'
                                    : `Download ${sub.submissionFilename || 'Uploaded File'}`}
                                </span>
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {sub.submissionNotes && (
                        <p className="text-[var(--text-muted)] leading-relaxed">{sub.submissionNotes}</p>
                      )}

                      {sub.evaluation && (
                        <div className="pt-2 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                          <div>
                            <span className="font-semibold text-[var(--text)]">
                              Awarded Score:{' '}
                              <span className="font-mono text-[var(--success)] tabular-nums">
                                {sub.evaluation.marks} / {sub.evaluation.maxMarks}
                              </span>
                            </span>
                            {sub.evaluation.feedback && (
                              <p className="text-[var(--text-muted)] mt-1">
                                Faculty Feedback: {sub.evaluation.feedback}
                              </p>
                            )}
                          </div>
                          <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                            Reviewed by {sub.evaluation.evaluatorName}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Inline submission form */}
                  {isOpen && canSubmit && (
                    <form
                      onSubmit={(e) => void handleSubmit(e, item.id)}
                      className="rounded-xl border border-[var(--sun-500)]/50 bg-[var(--surface)] p-4 space-y-3"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="text-xs text-[var(--text-muted)] space-y-1">
                          <span>Upload PDF or Image (Max 2.5 MB)</span>
                          <input
                            type="file"
                            accept=".pdf,image/png,image/jpeg,image/webp"
                            onChange={handleFileSelect}
                            className="block w-full text-xs text-[var(--text)] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[var(--border)] file:text-xs file:font-semibold file:bg-[var(--surface-raised)] file:text-[var(--text)] hover:file:border-[var(--sun-500)]"
                          />
                          {fileName && (
                            <p className="text-[11px] font-medium text-[var(--success)]">
                              Attached: {fileName}
                            </p>
                          )}
                        </label>

                        <label className="text-xs text-[var(--text-muted)] space-y-1">
                          <span>Or Paste Google Drive Submission Link (HTTPS)</span>
                          <input
                            type="url"
                            maxLength={600}
                            value={submissionUrl}
                            onChange={(e) => setSubmissionUrl(e.target.value)}
                            placeholder="https://drive.google.com/file/d/..."
                            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                          />
                          {driveCheck && (
                            <p
                              className={`text-[11px] font-medium ${
                                driveCheck.valid ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                              }`}
                            >
                              {driveCheck.valid
                                ? `Verified ${driveCheck.resourceKind} link`
                                : driveCheck.error}
                            </p>
                          )}
                        </label>
                      </div>

                      <label className="block text-xs text-[var(--text-muted)] space-y-1">
                        <span>Solution Notes / Remarks for Faculty</span>
                        <textarea
                          rows={2}
                          maxLength={2000}
                          value={submissionNotes}
                          onChange={(e) => setSubmissionNotes(e.target.value)}
                          placeholder="Add notes, question numbers attempted, or brief working summary..."
                          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none"
                        />
                      </label>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveAssignmentId(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          disabled={submitting}
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{submitting ? 'Submitting...' : 'Confirm Submission'}</span>
                        </Button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
