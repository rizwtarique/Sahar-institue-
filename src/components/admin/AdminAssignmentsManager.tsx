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
  AdminAssignmentsOverview,
  AssignmentRecord,
  SubmissionRecord,
} from '../../lib/portalTypes';

interface AdminAssignmentsManagerProps {
  token: string | null;
  onNotify: (msg: string) => void;
}

export function AdminAssignmentsManager({
  token,
  onNotify,
}: AdminAssignmentsManagerProps) {
  const [data, setData] = useState<AdminAssignmentsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Create form
  const [batchId, setBatchId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().slice(0, 10);
  });
  const [maxMarks, setMaxMarks] = useState('20');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);

  // Filters
  const [filterBatch, setFilterBatch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Oversight grade edit
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [evalMarks, setEvalMarks] = useState('');
  const [evalStatus, setEvalStatus] = useState<'evaluated' | 'returned'>('evaluated');
  const [evalFeedback, setEvalFeedback] = useState('');
  const [evaluating, setEvaluating] = useState(false);

  // Signed downloads
  const [signedLinks, setSignedLinks] = useState<Record<string, { url: string; filename: string }>>({});
  const [fetchingFileId, setFetchingFileId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.adminAssignments.getOverview(token, {
        batchId: filterBatch || undefined,
      });
      setData(res);
      if (res.batches.length > 0) {
        setBatchId((prev) => prev || res.batches[0].id);
      }
      if (res.subjects.length > 0) {
        setSubjectId((prev) => prev || res.subjects[0].id);
      }
    } catch (err) {
      setError((err as Error).message || 'Unable to load assignments oversight.');
    } finally {
      setLoading(false);
    }
  }, [token, filterBatch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const refUrlCheck = useMemo(() => {
    if (!referenceUrl.trim()) return null;
    return validateGoogleDriveUrl(referenceUrl);
  }, [referenceUrl]);

  const filteredAssignments = useMemo(() => {
    const list = data?.assignments || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.batchName.toLowerCase().includes(q) ||
        a.subjectName.toLowerCase().includes(q) ||
        a.facultyName.toLowerCase().includes(q),
    );
  }, [data?.assignments, searchQuery]);

  const filteredSubmissions = useMemo(() => {
    const list = data?.submissions || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.studentName.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        (s.assignmentTitle || '').toLowerCase().includes(q) ||
        (s.batchName || '').toLowerCase().includes(q),
    );
  }, [data?.submissions, searchQuery]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    let cleanRef = '';
    if (referenceUrl.trim()) {
      const check = validateGoogleDriveUrl(referenceUrl);
      if (!check.valid || !check.normalizedUrl) {
        onNotify(check.error || 'Enter a valid Google Drive URL.');
        return;
      }
      cleanRef = check.normalizedUrl;
    }

    setSaving(true);
    try {
      await portalApi.adminAssignments.create(token, {
        title: title.trim(),
        description: description.trim(),
        batchId,
        subjectId,
        facultyId: facultyId || null,
        dueDate,
        maxMarks: Number(maxMarks) || 20,
        referenceUrl: cleanRef,
        isPublished,
      });
      setTitle('');
      setDescription('');
      setReferenceUrl('');
      onNotify('Assignment created');
      await loadOverview();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to create assignment.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (asg: AssignmentRecord) => {
    setBusyId(asg.id);
    try {
      await portalApi.adminAssignments.update(token, asg.id, {
        isPublished: !asg.isPublished,
      });
      onNotify(!asg.isPublished ? 'Assignment published' : 'Assignment hidden');
      await loadOverview();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to update assignment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (asg: AssignmentRecord) => {
    setBusyId(asg.id);
    try {
      await portalApi.adminAssignments.remove(token, asg.id);
      onNotify('Assignment deleted');
      await loadOverview();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to delete assignment.');
    } finally {
      setBusyId(null);
    }
  };

  const startEvaluate = (sub: SubmissionRecord) => {
    if (editingSubId === sub.id) {
      setEditingSubId(null);
      return;
    }
    setEditingSubId(sub.id);
    setEvalMarks(sub.evaluation ? String(sub.evaluation.marks) : '');
    setEvalStatus(sub.status === 'returned' ? 'returned' : 'evaluated');
    setEvalFeedback(sub.evaluation?.feedback || '');
  };

  const handleAdminEvaluate = async (e: FormEvent, sub: SubmissionRecord) => {
    e.preventDefault();
    const numericMarks = Number(evalMarks);
    const max = sub.maxMarks ?? 20;
    if (!Number.isFinite(numericMarks) || numericMarks < 0 || numericMarks > max) {
      onNotify(`Marks must be between 0 and ${max}.`);
      return;
    }
    setEvaluating(true);
    try {
      await portalApi.adminAssignments.evaluate(token, {
        submissionId: sub.id,
        marks: numericMarks,
        status: evalStatus,
        feedback: evalFeedback.trim(),
      });
      setEditingSubId(null);
      onNotify('Submission evaluation saved');
      await loadOverview();
    } catch (err) {
      onNotify((err as Error).message || 'Failed to evaluate submission.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleFetchFileLink = async (submissionId: string) => {
    setFetchingFileId(submissionId);
    try {
      const res = await portalApi.adminAssignments.getSubmissionFileUrl(token, submissionId);
      setSignedLinks((prev) => ({
        ...prev,
        [submissionId]: { url: res.signedUrl, filename: res.filename },
      }));
    } catch (err) {
      onNotify((err as Error).message || 'Unable to generate download link.');
    } finally {
      setFetchingFileId(null);
    }
  };

  return (
    <div className="space-y-6">
      {data?.migrationNote && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Database notice:</strong> {data.migrationNote}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318] flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="text-xs font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Admin Create Assignment */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#171321]">
              Create &amp; Oversee Batch Assignments
            </h2>
            <p className="text-xs text-[#6B6675] mt-0.5">
              Publish homework across batches, monitor submissions, and perform audited grade adjustments.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-3 border-t border-[#E8E3EF] pt-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <label className="text-xs text-[#6B6675] space-y-1">
              <span>Batch *</span>
              <select
                required
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
              >
                {(data?.batches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-[#6B6675] space-y-1">
              <span>Subject *</span>
              <select
                required
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
              >
                {(data?.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-[#6B6675] space-y-1">
              <span>Faculty (Optional)</span>
              <select
                value={facultyId}
                onChange={(e) => setFacultyId(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
              >
                <option value="">Administration</option>
                {(data?.faculty || []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.displayName} ({f.subject})
                  </option>
                ))}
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
                placeholder="e.g. Organic Chemistry Mechanisms Practice Sheet 05"
                className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
              />
            </label>

            <label className="text-xs text-[#6B6675] space-y-1">
              <span>Reference Google Drive Sheet (Optional)</span>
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
                  {refUrlCheck.valid ? `Verified ${refUrlCheck.resourceKind} link` : refUrlCheck.error}
                </p>
              )}
            </label>
          </div>

          <textarea
            rows={2}
            maxLength={1500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Instructions for students..."
            aria-label="Assignment instructions"
            className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#171321] cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="rounded border-[#E8E3EF] text-[#5420B8]"
              />
              <span>Publish to batch immediately</span>
            </label>

            <button
              type="submit"
              disabled={saving || !batchId || !subjectId}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] cursor-pointer disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Create Assignment'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Filter Toolbar */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            aria-label="Filter assignments by batch"
            value={filterBatch}
            onChange={(e) => setFilterBatch(e.target.value)}
            className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-xs text-[#171321]"
          >
            <option value="">All Batches</option>
            {(data?.batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <div className="relative sm:col-span-2">
            <Search
              className="h-3.5 w-3.5 text-[#6B6675] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search assignment, batch, subject, or student..."
              aria-label="Search assignments and submissions"
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs text-[#171321]"
            />
          </div>
        </div>

        {/* Assignments Oversight Table */}
        <div className="space-y-2 border-t border-[#E8E3EF] pt-4">
          <h3 className="font-display text-sm font-bold text-[#171321]">
            Published &amp; Draft Assignments ({filteredAssignments.length})
          </h3>
          {loading && !data ? (
            <div className="space-y-2">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-10 rounded bg-[#EDE5FF]/40 animate-pulse" />
              ))}
            </div>
          ) : filteredAssignments.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#6B6675]">
              No assignments match the active filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                    <th className="py-2.5 pr-4 font-medium">Title</th>
                    <th className="py-2.5 px-4 font-medium">Batch &amp; Subject</th>
                    <th className="py-2.5 px-4 font-medium">Due Date</th>
                    <th className="py-2.5 px-4 font-medium">Submissions</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 pl-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E3EF]">
                  {filteredAssignments.map((a) => {
                    const busy = busyId === a.id;
                    return (
                      <tr key={a.id}>
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-[#171321]">{a.title}</p>
                          <p className="text-xs text-[#6B6675]">{a.facultyName}</p>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <p className="font-medium text-[#171321]">{a.subjectName}</p>
                          <p className="text-[#6B6675]">{a.batchName}</p>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#171321] tabular-nums whitespace-nowrap">
                          {formatDueDateDisplay(a.dueDate)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#6B6675] tabular-nums whitespace-nowrap">
                          {a.submissionCount ?? 0} total · {a.evaluatedCount ?? 0} graded
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              a.isPublished
                                ? 'text-[#15803D] font-semibold'
                                : 'text-[#6B6675] font-medium'
                            }
                          >
                            {a.isPublished ? 'Published' : 'Hidden'}
                          </span>
                        </td>
                        <td className="py-3 pl-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {a.referenceUrl && (
                              <a
                                href={a.referenceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF]"
                              >
                                <span>Sheet</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggle(a)}
                              className="px-2.5 py-1 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer disabled:opacity-50"
                            >
                              {a.isPublished ? 'Hide' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDelete(a)}
                              aria-label={`Delete ${a.title}`}
                              className="p-1.5 rounded-lg border border-[#E8E3EF] text-[#B42318] hover:bg-[#B42318]/5 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Submissions Oversight */}
      <section className="rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#171321]">
            Student Submissions Monitor ({filteredSubmissions.length})
          </h3>
          <p className="text-xs text-[#6B6675] mt-0.5">
            Inspect uploaded files or Drive links and adjust evaluations with full audit logging.
          </p>
        </div>

        {filteredSubmissions.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#6B6675] border-t border-[#E8E3EF]">
            No student homework submissions recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-[#E8E3EF] border-t border-[#E8E3EF]">
            {filteredSubmissions.map((sub) => {
              const signed = signedLinks[sub.id];
              const isEditing = editingSubId === sub.id;
              const max = sub.maxMarks ?? 20;

              return (
                <div key={sub.id} className="py-4 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <p className="text-sm font-semibold text-[#171321]">{sub.studentName}</p>
                        <span className="font-mono text-xs text-[#6B6675] tabular-nums">
                          {sub.admissionNumber}
                        </span>
                        <span className={`text-xs ${getSubmissionStatusTextClass(sub.status)}`}>
                          {SUBMISSION_STATUS_LABELS[sub.status]}
                        </span>
                        {sub.evaluation && (
                          <span className="font-mono text-xs font-semibold text-[#15803D] tabular-nums">
                            {sub.evaluation.marks}/{sub.evaluation.maxMarks}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6B6675]">
                        {sub.assignmentTitle} · {sub.subjectName} · {sub.batchName} ·{' '}
                        <span className="font-mono tabular-nums">
                          {sub.submittedAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {sub.submissionUrl && (
                        <a
                          href={sub.submissionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF]"
                        >
                          <span>Drive</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                      {sub.hasUploadedFile && (
                        signed ? (
                          <a
                            href={signed.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#15803D]/40 bg-[#15803D]/5 text-xs font-semibold text-[#15803D]"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>Open File</span>
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled={fetchingFileId === sub.id}
                            onClick={() => void handleFetchFileLink(sub.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer disabled:opacity-60"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {fetchingFileId === sub.id ? 'Loading...' : 'Get File Link'}
                            </span>
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => startEvaluate(sub)}
                        className="px-2.5 py-1 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 cursor-pointer"
                      >
                        {isEditing ? 'Close Grade' : 'Grade / Return'}
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <form
                      onSubmit={(e) => void handleAdminEvaluate(e, sub)}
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
                          value={evalMarks}
                          onChange={(e) => setEvalMarks(e.target.value)}
                          className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs font-mono tabular-nums text-[#171321]"
                        />
                      </label>

                      <label className="md:col-span-3 text-xs text-[#6B6675] space-y-1">
                        <span>Status *</span>
                        <select
                          value={evalStatus}
                          onChange={(e) =>
                            setEvalStatus(e.target.value as 'evaluated' | 'returned')
                          }
                          className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs text-[#171321]"
                        >
                          <option value="evaluated">Evaluated</option>
                          <option value="returned">Return for Revision</option>
                        </select>
                      </label>

                      <label className="md:col-span-5 text-xs text-[#6B6675] space-y-1">
                        <span>Feedback</span>
                        <input
                          type="text"
                          maxLength={1200}
                          value={evalFeedback}
                          onChange={(e) => setEvalFeedback(e.target.value)}
                          placeholder="Feedback note..."
                          className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-1.5 text-xs text-[#171321]"
                        />
                      </label>

                      <div className="md:col-span-2">
                        <button
                          type="submit"
                          disabled={evaluating}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{evaluating ? 'Saving...' : 'Save'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
