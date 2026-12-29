import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { AdminExamsOverview, ExamStatus, ExamType } from '../../lib/portalTypes';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Skeleton,
  StatTile,
  Table,
} from '../ui/DawnUI';

interface AdminExamsManagerProps {
  token: string | null;
  onNotify: (msg: string) => void;
}

const STATUS_LABELS: Record<ExamStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  live: 'Live CBT',
  completed: 'Completed',
  submitted_for_approval: 'Submitted for Approval',
  approved: 'Approved',
  returned: 'Returned',
};

const fieldClass =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

export function AdminExamsManager({ token, onNotify }: AdminExamsManagerProps) {
  const [data, setData] = useState<AdminExamsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterBatch, setFilterBatch] = useState('');
  const [viewTab, setViewTab] = useState<'exams' | 'templates' | 'marks'>('exams');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(null);

  const [tplBatchId, setTplBatchId] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplType, setTplType] = useState<ExamType>('online');
  const [tplDuration, setTplDuration] = useState('60');
  const [tplMarksQ, setTplMarksQ] = useState('4');
  const [tplNegQ, setTplNegQ] = useState('1');
  const [savingTpl, setSavingTpl] = useState(false);

  const [examBatchId, setExamBatchId] = useState('');
  const [examTitle, setExamTitle] = useState('');
  const [examType, setExamType] = useState<ExamType>('online');
  const [examDate, setExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [examDuration, setExamDuration] = useState('60');
  const [examTotalMarks, setExamTotalMarks] = useState('100');
  const [examSubjectId, setExamSubjectId] = useState('');
  const [examFacultyId, setExamFacultyId] = useState('');
  const [savingExam, setSavingExam] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await portalApi.adminExams.getOverview(token, {
        batchId: filterBatch || undefined,
      });
      setData(res);
      if (res.batches.length > 0) {
        setTplBatchId((p) => p || res.batches[0].id);
        setExamBatchId((p) => p || res.batches[0].id);
      }
      if (res.subjects.length > 0) {
        setExamSubjectId((p) => p || res.subjects[0].id);
      }
    } catch (err) {
      setError((err as Error).message || 'Unable to load examinations management.');
    } finally {
      setLoading(false);
    }
  }, [token, filterBatch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleCreateTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!tplBatchId) return;
    setSavingTpl(true);
    setError('');
    try {
      await portalApi.adminExams.createTemplate(token, {
        batchId: tplBatchId,
        name: tplName.trim(),
        examType: tplType,
        defaultDurationMinutes: Number(tplDuration),
        defaultMarksPerQuestion: Number(tplMarksQ),
        defaultNegativeMarks: Number(tplNegQ),
        isDefault: true,
      });
      setTplName('');
      onNotify('Batch exam template saved');
      await loadOverview();
    } catch (err) {
      setError((err as Error).message || 'Unable to create template.');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleCreateExam = async (e: FormEvent) => {
    e.preventDefault();
    if (!examBatchId || !examSubjectId) {
      setError('Select a batch and primary subject.');
      return;
    }
    setSavingExam(true);
    setError('');
    try {
      await portalApi.adminExams.createExam(token, {
        title: examTitle.trim(),
        examType,
        batchId: examBatchId,
        facultyId: examFacultyId || null,
        examDate,
        durationMinutes: Number(examDuration),
        totalMarks: Number(examTotalMarks),
        passingMarks: 0,
        status: 'scheduled',
        subjects: [{ subjectId: examSubjectId, maxMarks: Number(examTotalMarks) }],
      });
      setExamTitle('');
      onNotify('Examination scheduled');
      await loadOverview();
    } catch (err) {
      setError((err as Error).message || 'Unable to create examination.');
    } finally {
      setSavingExam(false);
    }
  };

  const handleReviewExam = async (examinationId: string, decision: 'approve' | 'return') => {
    setBusyId(examinationId);
    setError('');
    try {
      await portalApi.adminExams.reviewExam(token, { examinationId, decision });
      onNotify(decision === 'approve' ? 'Results approved and locked' : 'Returned to faculty');
      await loadOverview();
    } catch (err) {
      setError((err as Error).message || 'Unable to update approval status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteExam = async (examId: string) => {
    setBusyId(examId);
    setError('');
    try {
      await portalApi.adminExams.deleteExam(token, examId);
      setConfirmDeleteId(null);
      onNotify('Examination deleted');
      await loadOverview();
    } catch (err) {
      setError((err as Error).message || 'Unable to delete examination.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTemplate = async (tplId: string) => {
    setBusyId(tplId);
    setError('');
    try {
      await portalApi.adminExams.deleteTemplate(token, tplId);
      setConfirmDeleteTplId(null);
      onNotify('Template deleted');
      await loadOverview();
    } catch (err) {
      setError((err as Error).message || 'Unable to delete template.');
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    const list = data?.examinations || [];
    return {
      total: list.length,
      pendingApproval: list.filter((e) => e.status === 'submitted_for_approval').length,
      approved: list.filter((e) => e.status === 'approved').length,
      cbtAttempts: (data?.attempts || []).length,
    };
  }, [data]);

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-label="Loading admin examinations">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {data?.migrationRequired && (
        <div className="rounded-xl border border-[var(--warning)]/35 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)] flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong>Database migration pending:</strong>{' '}
            {data.migrationNote || 'Apply supabase/migrations/0012_examinations_cbt.sql.'}
          </div>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => void loadOverview()} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Total Examinations" value={counts.total} />
        <StatTile label="Awaiting Approval" value={counts.pendingApproval} tone="warning" />
        <StatTile label="Approved Results" value={counts.approved} tone="success" />
        <StatTile label="CBT Attempts Logged" value={counts.cbtAttempts} tone="sun" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Admin examinations sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl"
        >
          {[
            { id: 'exams' as const, label: 'Exams & Result Approvals' },
            { id: 'templates' as const, label: 'Batch Templates' },
            { id: 'marks' as const, label: 'Submitted Marks Log' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={viewTab === item.id}
              onClick={() => setViewTab(item.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                viewTab === item.id
                  ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by batch"
            value={filterBatch}
            onChange={(e) => setFilterBatch(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)]"
          >
            <option value="">All Batches</option>
            {(data?.batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <Button type="button" size="sm" variant="outline" onClick={() => void loadOverview()}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {viewTab === 'exams' && (
        <div className="space-y-6">
          <Card className="p-6">
            <form onSubmit={handleCreateExam} className="space-y-4">
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                Schedule Institute Examination
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  required
                  minLength={3}
                  aria-label="Examination title"
                  placeholder="Examination title"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  className={`${fieldClass} md:col-span-2`}
                />
                <select
                  aria-label="Examination mode"
                  value={examType}
                  onChange={(e) => setExamType(e.target.value as ExamType)}
                  className={fieldClass}
                >
                  <option value="online">Online CBT</option>
                  <option value="offline">Offline Classroom Exam</option>
                </select>

                <select
                  required
                  aria-label="Examination batch"
                  value={examBatchId}
                  onChange={(e) => setExamBatchId(e.target.value)}
                  className={fieldClass}
                >
                  {(data?.batches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>

                <select
                  required
                  aria-label="Primary examination subject"
                  value={examSubjectId}
                  onChange={(e) => setExamSubjectId(e.target.value)}
                  className={fieldClass}
                >
                  {(data?.subjects || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Assign faculty owner"
                  value={examFacultyId}
                  onChange={(e) => setExamFacultyId(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Assign Faculty Owner (Optional)</option>
                  {(data?.faculty || []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.displayName} ({f.subject})
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  required
                  aria-label="Examination date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
                <input
                  type="number"
                  min={5}
                  max={600}
                  required
                  aria-label="Duration in minutes"
                  placeholder="Duration (min)"
                  value={examDuration}
                  onChange={(e) => setExamDuration(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
                <input
                  type="number"
                  min={1}
                  max={5000}
                  required
                  aria-label="Total marks"
                  placeholder="Total marks"
                  value={examTotalMarks}
                  onChange={(e) => setExamTotalMarks(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <Button type="submit" size="sm" disabled={savingExam} loading={savingExam}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingExam ? 'Scheduling...' : 'Create Examination'}</span>
              </Button>
            </form>
          </Card>

          <Card className="divide-y divide-[var(--border)] overflow-hidden">
            {(data?.examinations || []).length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
                  title="No examinations found"
                  description="Schedule a new Online CBT or Offline Classroom examination above."
                />
              </div>
            ) : (
              (data?.examinations || []).map((ex) => (
                <div
                  key={ex.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-sm font-bold text-[var(--text)]">{ex.title}</h3>
                      <Badge
                        tone={
                          ex.status === 'approved'
                            ? 'success'
                            : ex.status === 'returned'
                              ? 'danger'
                              : ex.status === 'submitted_for_approval'
                                ? 'warning'
                                : 'sun'
                        }
                      >
                        {STATUS_LABELS[ex.status]}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span>{ex.examType === 'online' ? 'Online CBT' : 'Offline Exam'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ex.batchName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ex.facultyName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ex.examDate}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ex.durationMinutes} min</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ex.totalMarks} marks</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ex.status !== 'approved' && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === ex.id}
                        onClick={() => void handleReviewExam(ex.id, 'approve')}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve Results</span>
                      </Button>
                    )}

                    {ex.status !== 'returned' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === ex.id}
                        onClick={() => void handleReviewExam(ex.id, 'return')}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Return for Correction</span>
                      </Button>
                    )}

                    {confirmDeleteId === ex.id ? (
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={busyId === ex.id}
                          onClick={() => void handleDeleteExam(ex.id)}
                        >
                          Confirm
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <IconButton
                        label={`Delete ${ex.title}`}
                        onClick={() => setConfirmDeleteId(ex.id)}
                        className="hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </IconButton>
                    )}
                  </div>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {viewTab === 'templates' && (
        <div className="space-y-6">
          <Card className="p-6">
            <form onSubmit={handleCreateTemplate} className="space-y-4">
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                Create Batch Default Exam Template
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  required
                  aria-label="Template batch"
                  value={tplBatchId}
                  onChange={(e) => setTplBatchId(e.target.value)}
                  className={fieldClass}
                >
                  {(data?.batches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  minLength={3}
                  aria-label="Template name"
                  placeholder="Template name (e.g. NEET Full Mock)"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  className={fieldClass}
                />
                <select
                  aria-label="Template exam mode"
                  value={tplType}
                  onChange={(e) => setTplType(e.target.value as ExamType)}
                  className={fieldClass}
                >
                  <option value="online">Online CBT</option>
                  <option value="offline">Offline Exam</option>
                </select>
                <input
                  type="number"
                  min={5}
                  max={600}
                  required
                  aria-label="Default duration in minutes"
                  placeholder="Duration (min)"
                  value={tplDuration}
                  onChange={(e) => setTplDuration(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
                <input
                  type="number"
                  step="0.25"
                  min={0.25}
                  required
                  aria-label="Default marks per question"
                  placeholder="+ Marks/Q"
                  value={tplMarksQ}
                  onChange={(e) => setTplMarksQ(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  required
                  aria-label="Default negative marks per question"
                  placeholder="- Negative/Q"
                  value={tplNegQ}
                  onChange={(e) => setTplNegQ(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <Button type="submit" size="sm" disabled={savingTpl} loading={savingTpl}>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingTpl ? 'Saving...' : 'Save Batch Template'}</span>
              </Button>
            </form>
          </Card>

          <Card className="divide-y divide-[var(--border)] overflow-hidden">
            {(data?.templates || []).length === 0 ? (
              <p className="p-6 text-sm text-[var(--text-muted)]">No batch templates configured yet.</p>
            ) : (
              (data?.templates || []).map((tpl) => (
                <div key={tpl.id} className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-display text-sm font-bold text-[var(--text)]">{tpl.name}</p>
                      {tpl.isDefault && <Badge tone="sun">Default</Badge>}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {tpl.batchName} · {tpl.defaultDurationMinutes} min · +{tpl.defaultMarksPerQuestion} / -
                      {tpl.defaultNegativeMarks}
                    </p>
                  </div>
                  {confirmDeleteTplId === tpl.id ? (
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={busyId === tpl.id}
                        onClick={() => void handleDeleteTemplate(tpl.id)}
                      >
                        Confirm
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDeleteTplId(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <IconButton
                      onClick={() => setConfirmDeleteTplId(tpl.id)}
                      label={`Delete template ${tpl.name}`}
                      className="hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </IconButton>
                  )}
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {viewTab === 'marks' && (
        <Card className="overflow-hidden">
          {(data?.marks || []).length === 0 ? (
            <p className="p-6 text-sm text-[var(--text-muted)]">
              No faculty-submitted or CBT-synced student marks recorded yet.
            </p>
          ) : (
            <Table className="rounded-none border-0">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Exam</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium text-right">Marks</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(data?.marks || []).map((m, idx) => (
                  <tr key={m.id || `${m.examinationId}-${m.studentId}-${idx}`} className="hover:bg-[var(--surface-raised)]/50">
                    <td className="px-4 py-3 font-medium text-[var(--text)]">{m.examTitle}</td>
                    <td className="px-4 py-3 text-[var(--text)]">
                      {m.studentName}{' '}
                      <span className="font-mono text-xs text-[var(--text-muted)]">{m.admissionNumber}</span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{m.subjectName}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--text)] tabular-nums">
                      {m.obtainedMarks ?? '—'} / {m.maxMarks}
                    </td>
                    <td className="px-4 py-3 capitalize text-xs font-semibold text-[var(--accent-text)]">
                      {m.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}
