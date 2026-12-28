import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  formatDueDateDisplay,
  getSubmissionStatusTextClass,
  SUBMISSION_STATUS_LABELS,
} from '../../lib/assignmentsValidation';
import { validateGoogleDriveUrl } from '../../lib/materialsValidation';
import { portalApi } from '../../lib/portalApi';
import type {
  AssignmentRecord,
  FacultyAssignmentsResponse,
  SubmissionRecord,
} from '../../lib/portalTypes';

interface FacultyAssignmentsPanelProps {
  mode: 'assignments' | 'evaluation';
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
  onNavigate: (path: string) => void;
}

export function FacultyAssignmentsPanel({
  mode,
  token,
  onAuthError,
  onNavigate,
}: FacultyAssignmentsPanelProps) {
  const [data, setData] = useState<FacultyAssignmentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // Create Assignment Form
  const [batchId, setBatchId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [maxMarks, setMaxMarks] = useState('20');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);

  // Filters
  const [filterBatch, setFilterBatch] = useState('');
  const [evalAssignmentFilter, setEvalAssignmentFilter] = useState('');
  const [evalStatusFilter, setEvalStatusFilter] = useState<'all' | 'pending' | 'evaluated' | 'returned'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Evaluation draft state keyed by submissionId
  const [draftMarks, setDraftMarks] = useState<Record<string, string>>({});
  const [draftFeedback, setDraftFeedback] = useState<Record<string, string>>({});
  const [draftStatus, setDraftStatus] = useState<Record<string, 'evaluated' | 'returned'>>({});
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);

  // Signed file links keyed by submissionId
  const [signedLinks, setSignedLinks] = useState<Record<string, { url: string; filename: string }>>({});
  const [fetchingFileId, setFetchingFileId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await portalApi.faculty.getAssignments(token);
      setData(res);
      if (res.batches.length > 0 && !batchId) {
        const first = res.batches[0];
        setBatchId(first.batchId);
        if (first.subjects.length > 0 && !subjectId) {
          setSubjectId(first.subjects[0].id);
        }
      }
    } catch (err) {
      onAuthError(err, 'Unable to load faculty assignments workspace.');
    } finally {
      setLoading(false);
    }
  }, [token, onAuthError, batchId, subjectId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const selectedBatch = useMemo(
    () => (data?.batches || []).find((b) => b.batchId === batchId) || null,
    [data?.batches, batchId],
  );
  const availableSubjects = useMemo(() => selectedBatch?.subjects || [], [selectedBatch]);

  const refUrlCheck = useMemo(() => {
    if (!referenceUrl.trim()) return null;
    return validateGoogleDriveUrl(referenceUrl);
  }, [referenceUrl]);

  const handleBatchChange = (nextBatchId: string) => {
    setBatchId(nextBatchId);
    const found = (data?.batches || []).find((b) => b.batchId === nextBatchId);
    setSubjectId(found?.subjects[0]?.id || '');
  };

  const handleCreateAssignment = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    let cleanRef = '';
    if (referenceUrl.trim()) {
      const check = validateGoogleDriveUrl(referenceUrl);
      if (!check.valid || !check.normalizedUrl) {
        setErrorMessage(check.error || 'Enter a valid Google Drive link.');
        return;
      }
      cleanRef = check.normalizedUrl;
    }

    if (!batchId || !subjectId) {
      setErrorMessage('Select an assigned batch and subject.');
      return;
    }

    setSaving(true);
    try {
      await portalApi.faculty.createAssignment(token, {
        title: title.trim(),
        description: description.trim(),
        batchId,
        subjectId,
        dueDate,
        maxMarks: Number(maxMarks) || 20,
        referenceUrl: cleanRef,
        isPublished,
      });
      setTitle('');
      setDescription('');
      setReferenceUrl('');
      setStatusMessage(
        isPublished
          ? 'Homework assignment published to batch students.'
          : 'Assignment saved as hidden draft.',
      );
      await loadWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to create assignment.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (asg: AssignmentRecord) => {
    setBusyId(asg.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await portalApi.faculty.updateAssignment(token, asg.id, { isPublished: !asg.isPublished });
      setStatusMessage(!asg.isPublished ? `Published "${asg.title}".` : `Hid "${asg.title}".`);
      await loadWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to update assignment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAssignment = async (asg: AssignmentRecord) => {
    setBusyId(asg.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await portalApi.faculty.deleteAssignment(token, asg.id);
      setStatusMessage(`Deleted "${asg.title}".`);
      await loadWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to delete assignment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEvaluate = async (e: FormEvent, sub: SubmissionRecord) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const rawMarks = draftMarks[sub.id] ?? (sub.evaluation ? String(sub.evaluation.marks) : '');
    const numericMarks = Number(rawMarks);
    const max = sub.maxMarks ?? 20;
    if (!Number.isFinite(numericMarks) || numericMarks < 0 || numericMarks > max) {
      setErrorMessage(`Enter valid marks between 0 and ${max}.`);
      return;
    }

    const nextStatus = draftStatus[sub.id] ?? (sub.status === 'returned' ? 'returned' : 'evaluated');
    const feedback = draftFeedback[sub.id] ?? (sub.evaluation?.feedback || '');

    setEvaluatingId(sub.id);
    try {
      await portalApi.faculty.evaluateSubmission(token, {
        submissionId: sub.id,
        marks: numericMarks,
        status: nextStatus,
        feedback: feedback.trim(),
      });
      setStatusMessage(`Saved evaluation for ${sub.studentName} (${numericMarks}/${max}).`);
      await loadWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to save submission evaluation.');
    } finally {
      setEvaluatingId(null);
    }
  };

  const handleFetchFileLink = async (submissionId: string) => {
    setFetchingFileId(submissionId);
    setErrorMessage('');
    try {
      const res = await portalApi.faculty.getSubmissionFileUrl(token, submissionId);
      setSignedLinks((prev) => ({
        ...prev,
        [submissionId]: { url: res.signedUrl, filename: res.filename },
      }));
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to prepare signed file link.');
    } finally {
      setFetchingFileId(null);
    }
  };

  const filteredAssignments = useMemo(() => {
    const list = data?.assignments || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((a) => {
      if (filterBatch && a.batchId !== filterBatch) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.subjectName.toLowerCase().includes(q) ||
        a.batchName.toLowerCase().includes(q)
      );
    });
  }, [data?.assignments, filterBatch, searchQuery]);

  const filteredSubmissions = useMemo(() => {
    const list = data?.submissions || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((s) => {
      if (evalAssignmentFilter && s.assignmentId !== evalAssignmentFilter) return false;
      if (evalStatusFilter === 'pending' && s.status !== 'submitted' && s.status !== 'late') {
        return false;
      }
      if (evalStatusFilter === 'evaluated' && s.status !== 'evaluated') return false;
      if (evalStatusFilter === 'returned' && s.status !== 'returned') return false;
      if (!q) return true;
      return (
        s.studentName.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        (s.assignmentTitle || '').toLowerCase().includes(q) ||
        (s.subjectName || '').toLowerCase().includes(q)
      );
    });
  }, [data?.submissions, evalAssignmentFilter, evalStatusFilter, searchQuery]);

  const assignedBatches = data?.batches || [];

  return (
    <div className="space-y-6">
      {data?.migrationPending && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Database notice:</strong> Assignments and submissions require applying{' '}
          <span className="font-mono">supabase/migrations/0011_assignments_system.sql</span>.
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318]"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-[#15803D]/30 bg-[#15803D]/5 px-4 py-3 text-sm text-[#15803D] font-medium"
        >
          {statusMessage}
        </div>
      )}

      {/* Workspace Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Faculty assignment workspace views"
          className="inline-flex items-center gap-1 p-1 bg-white border border-[#E8E3EF] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'assignments'}
            onClick={() => onNavigate('/faculty/assignments')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'assignments'
                ? 'bg-[#F7F3FF] text-[#5420B8]'
                : 'text-[#6B6675] hover:text-[#171321]'
            }`}
          >
            Manage Assignments ({data?.assignments.length ?? 0})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'evaluation'}
            onClick={() => onNavigate('/faculty/evaluation')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'evaluation'
                ? 'bg-[#F7F3FF] text-[#5420B8]'
                : 'text-[#6B6675] hover:text-[#171321]'
            }`}
          >
            Evaluate Submissions ({data?.submissions.length ?? 0})
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadWorkspace()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {mode === 'assignments' && (
        <>
          {/* Create Assignment */}
          <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#171321]">
                Create Batch Homework Assignment
              </h2>
              <p className="text-xs text-[#6B6675] mt-0.5">
                Assign homework problems, due date, and maximum marks to students in your assigned batch and subject.
              </p>
            </div>

            {assignedBatches.length === 0 ? (
              <p className="border-t border-[#E8E3EF] pt-4 text-xs text-[#6B6675]">
                You do not have any assigned batches or subjects yet. Ask Admin to configure your faculty assignments first.
              </p>
            ) : (
              <form onSubmit={handleCreateAssignment} className="space-y-4 border-t border-[#E8E3EF] pt-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <label className="text-xs text-[#6B6675] space-y-1">
                    <span>Assigned Batch *</span>
                    <select
                      required
                      value={batchId}
                      onChange={(e) => handleBatchChange(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171321]"
                    >
                      {assignedBatches.map((b) => (
                        <option key={b.batchId} value={b.batchId}>
                          {b.batchName} ({b.studentCount})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs text-[#6B6675] space-y-1">
                    <span>Assigned Subject *</span>
                    <select
                      required
                      value={subjectId}
                      onChange={(e) => setSubjectId(e.target.value)}
                      disabled={availableSubjects.length === 0}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-medium text-[#171321]"
                    >
                      {availableSubjects.length === 0 ? (
                        <option value="">No subject assigned</option>
                      ) : (
                        availableSubjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.name}
                          </option>
                        ))
                      )}
                    </select>
                  </label>

                  <label className="text-xs text-[#6B6675] space-y-1">
                    <span>Due Date *</span>
                    <input
                      required
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-mono text-[#171321]"
                    />
                  </label>

                  <label className="text-xs text-[#6B6675] space-y-1">
                    <span>Max Marks *</span>
                    <input
                      required
                      type="number"
                      min={1}
                      max={1000}
                      step="0.5"
                      value={maxMarks}
                      onChange={(e) => setMaxMarks(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#171321]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="text-xs text-[#6B6675] space-y-1">
                    <span>Assignment Title *</span>
                    <input
                      required
                      minLength={3}
                      maxLength={150}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Rotational Dynamics Problem Set 02"
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
                    />
                  </label>

                  <label className="text-xs text-[#6B6675] space-y-1">
                    <span>Optional Google Drive Question Sheet URL</span>
                    <input
                      type="url"
                      maxLength={600}
                      value={referenceUrl}
                      onChange={(e) => setReferenceUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/..."
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs font-mono text-[#171321]"
                    />
                    {refUrlCheck && (
                      <p
                        className={`text-[11px] font-medium ${
                          refUrlCheck.valid ? 'text-[#15803D]' : 'text-[#B42318]'
                        }`}
                      >
                        {refUrlCheck.valid
                          ? `Verified ${refUrlCheck.resourceKind} link`
                          : refUrlCheck.error}
                      </p>
                    )}
                  </label>
                </div>

                <label className="block text-xs text-[#6B6675] space-y-1">
                  <span>Instructions &amp; Submission Guidelines</span>
                  <textarea
                    rows={2}
                    maxLength={1500}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Specify chapters, textbook question numbers, and submission format (PDF scan or Drive doc)..."
                    className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-[#171321] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPublished}
                      onChange={(e) => setIsPublished(e.target.checked)}
                      className="rounded border-[#E8E3EF] text-[#5420B8]"
                    />
                    <span>Publish immediately to {selectedBatch?.batchName || 'selected batch'} students</span>
                  </label>

                  <button
                    type="submit"
                    disabled={saving || availableSubjects.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{saving ? 'Saving...' : 'Create Assignment'}</span>
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Assignments List */}
          <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-[#171321]">
                Assigned Batch Homework ({filteredAssignments.length})
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter assignments by batch"
                  value={filterBatch}
                  onChange={(e) => setFilterBatch(e.target.value)}
                  className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs text-[#171321]"
                >
                  <option value="">All Batches</option>
                  {assignedBatches.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      {b.batchName}
                    </option>
                  ))}
                </select>

                <div className="relative">
                  <Search
                    className="h-3.5 w-3.5 text-[#6B6675] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title or subject..."
                    aria-label="Search assignments"
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs text-[#171321] w-48"
                  />
                </div>
              </div>
            </div>

            {loading && !data ? (
              <div className="space-y-2 border-t border-[#E8E3EF] pt-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-14 rounded bg-[#EDE5FF]/40 animate-pulse" />
                ))}
              </div>
            ) : filteredAssignments.length === 0 ? (
              <div className="py-10 text-center space-y-1.5 border-t border-[#E8E3EF]">
                <p className="text-sm font-medium text-[#171321]">No Assignments Created Yet</p>
                <p className="text-xs text-[#6B6675]">
                  Create a homework assignment above to start collecting and grading student submissions.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E8E3EF] border-t border-[#E8E3EF]">
                {filteredAssignments.map((asg) => {
                  const busy = busyId === asg.id;
                  return (
                    <div
                      key={asg.id}
                      className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <p className="text-sm font-semibold text-[#171321]">{asg.title}</p>
                          <span
                            className={`text-xs font-semibold ${
                              asg.isPublished ? 'text-[#15803D]' : 'text-[#6B6675]'
                            }`}
                          >
                            {asg.isPublished ? 'Published' : 'Hidden'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
                          <span className="font-medium text-[#5420B8]">{asg.subjectName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{asg.batchName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Due {formatDueDateDisplay(asg.dueDate)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {asg.submissionCount ?? 0} submitted / {asg.evaluatedCount ?? 0} evaluated
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Max {asg.maxMarks}</span>
                        </div>
                        {asg.description && (
                          <p className="text-xs text-[#6B6675] leading-relaxed">{asg.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {asg.referenceUrl && (
                          <a
                            href={asg.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF]"
                          >
                            <span>Sheet</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setEvalAssignmentFilter(asg.id);
                            onNavigate('/faculty/evaluation');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#F7F3FF] text-xs font-semibold text-[#5420B8] hover:bg-[#EDE5FF] cursor-pointer whitespace-nowrap"
                        >
                          Evaluate ({asg.submissionCount ?? 0})
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTogglePublish(asg)}
                          className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer disabled:opacity-50"
                        >
                          {asg.isPublished ? 'Hide' : 'Publish'}
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteAssignment(asg)}
                          aria-label={`Delete ${asg.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#B42318] hover:bg-[#B42318]/5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {mode === 'evaluation' && (
        <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#171321]">
                Student Submissions &amp; Grading ({filteredSubmissions.length})
              </h2>
              <p className="text-xs text-[#6B6675] mt-0.5">
                Inspect student uploads or Drive links, assign marks, or return homework for revision.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter submissions by assignment"
                value={evalAssignmentFilter}
                onChange={(e) => setEvalAssignmentFilter(e.target.value)}
                className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs text-[#171321]"
              >
                <option value="">All Assignments</option>
                {(data?.assignments || []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.batchName})
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter submissions by grading status"
                value={evalStatusFilter}
                onChange={(e) =>
                  setEvalStatusFilter(
                    e.target.value as 'all' | 'pending' | 'evaluated' | 'returned',
                  )
                }
                className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs text-[#171321]"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Needs Evaluation</option>
                <option value="evaluated">Evaluated</option>
                <option value="returned">Returned</option>
              </select>

              <div className="relative">
                <Search
                  className="h-3.5 w-3.5 text-[#6B6675] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Student or assignment..."
                  aria-label="Search submissions"
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs text-[#171321] w-48"
                />
              </div>
            </div>
          </div>

          {loading && !data ? (
            <div className="space-y-3 border-t border-[#E8E3EF] pt-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-24 rounded bg-[#EDE5FF]/40 animate-pulse" />
              ))}
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="py-10 text-center space-y-1.5 border-t border-[#E8E3EF]">
              <p className="text-sm font-medium text-[#171321]">No Submissions Match Filter</p>
              <p className="text-xs text-[#6B6675]">
                Student homework submissions for your assigned batches will appear here once submitted.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E8E3EF] border-t border-[#E8E3EF]">
              {filteredSubmissions.map((sub) => {
                const max = sub.maxMarks ?? 20;
                const marksVal =
                  draftMarks[sub.id] ?? (sub.evaluation ? String(sub.evaluation.marks) : '');
                const feedbackVal =
                  draftFeedback[sub.id] ?? (sub.evaluation?.feedback || '');
                const statusVal =
                  draftStatus[sub.id] ??
                  (sub.status === 'returned' ? 'returned' : 'evaluated');
                const signed = signedLinks[sub.id];
                const isSaving = evaluatingId === sub.id;

                return (
                  <div key={sub.id} className="py-5 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <p className="text-sm font-semibold text-[#171321]">
                            {sub.studentName}
                          </p>
                          <span className="font-mono text-xs text-[#6B6675] tabular-nums">
                            {sub.admissionNumber}
                          </span>
                          <span className={`text-xs ${getSubmissionStatusTextClass(sub.status)}`}>
                            {SUBMISSION_STATUS_LABELS[sub.status]}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
                          <span className="font-medium text-[#5420B8]">
                            {sub.assignmentTitle}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{sub.subjectName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{sub.batchName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Submitted {sub.submittedAt.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                        {sub.submissionNotes && (
                          <p className="text-xs text-[#171321] bg-[#FAF8FE] border border-[#E8E3EF] rounded-lg px-3 py-2 mt-1">
                            {sub.submissionNotes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {sub.submissionUrl && (
                          <a
                            href={sub.submissionUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF]"
                          >
                            <span>Open Drive Submission</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}

                        {sub.hasUploadedFile && (
                          signed ? (
                            <a
                              href={signed.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#15803D]/40 bg-[#15803D]/5 text-xs font-semibold text-[#15803D]"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Open {signed.filename}</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled={fetchingFileId === sub.id}
                              onClick={() => void handleFetchFileLink(sub.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer disabled:opacity-60"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {fetchingFileId === sub.id
                                  ? 'Preparing...'
                                  : `Fetch ${sub.submissionFilename || 'File'}`}
                              </span>
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {/* Inline Evaluation Form */}
                    <form
                      onSubmit={(e) => void handleEvaluate(e, sub)}
                      className="rounded-xl border border-[#E8E3EF] bg-[#FAF8FE] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                    >
                      <label className="md:col-span-2 text-xs text-[#6B6675] space-y-1">
                        <span>Marks (/{max}) *</span>
                        <input
                          required
                          type="number"
                          min={0}
                          max={max}
                          step="0.5"
                          value={marksVal}
                          onChange={(e) =>
                            setDraftMarks((prev) => ({ ...prev, [sub.id]: e.target.value }))
                          }
                          placeholder={`0–${max}`}
                          className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs font-mono tabular-nums text-[#171321]"
                        />
                      </label>

                      <label className="md:col-span-3 text-xs text-[#6B6675] space-y-1">
                        <span>Decision *</span>
                        <select
                          value={statusVal}
                          onChange={(e) =>
                            setDraftStatus((prev) => ({
                              ...prev,
                              [sub.id]: e.target.value as 'evaluated' | 'returned',
                            }))
                          }
                          className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs font-medium text-[#171321]"
                        >
                          <option value="evaluated">Evaluated (Final)</option>
                          <option value="returned">Return for Revision</option>
                        </select>
                      </label>

                      <label className="md:col-span-5 text-xs text-[#6B6675] space-y-1">
                        <span>Feedback for Student</span>
                        <input
                          type="text"
                          maxLength={1200}
                          value={feedbackVal}
                          onChange={(e) =>
                            setDraftFeedback((prev) => ({ ...prev, [sub.id]: e.target.value }))
                          }
                          placeholder="Corrections, strong points, or revision instructions..."
                          className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs text-[#171321]"
                        />
                      </label>

                      <div className="md:col-span-2 flex justify-end">
                        <button
                          type="submit"
                          disabled={isSaving}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isSaving ? 'Saving...' : 'Save Grade'}</span>
                        </button>
                      </div>
                    </form>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
