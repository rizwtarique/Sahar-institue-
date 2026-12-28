import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type { AdminExamsOverview, ExamStatus, ExamType } from '../../lib/portalTypes';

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

export function AdminExamsManager({ token, onNotify }: AdminExamsManagerProps) {
  const [data, setData] = useState<AdminExamsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterBatch, setFilterBatch] = useState('');
  const [viewTab, setViewTab] = useState<'exams' | 'templates' | 'marks'>('exams');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(null);

  // Create Batch Template Form
  const [tplBatchId, setTplBatchId] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplType, setTplType] = useState<ExamType>('online');
  const [tplDuration, setTplDuration] = useState('60');
  const [tplMarksQ, setTplMarksQ] = useState('4');
  const [tplNegQ, setTplNegQ] = useState('1');
  const [savingTpl, setSavingTpl] = useState(false);

  // Create Examination Form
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
            <div key={n} className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
          ))}
        </div>
        <div className="h-56 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {data?.migrationRequired && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Database migration pending:</strong>{' '}
          {data.migrationNote || 'Apply supabase/migrations/0012_examinations_cbt.sql.'}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318]"
        >
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Total Examinations', counts.total],
          ['Awaiting Approval', counts.pendingApproval],
          ['Approved Results', counts.approved],
          ['CBT Attempts Logged', counts.cbtAttempts],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-xl border border-[#E8E3EF] bg-white p-5">
            <p className="text-xs text-[#6B6675]">{label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#171321] tabular-nums">
              {val}
            </p>
          </div>
        ))}
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Admin examinations sections"
          className="inline-flex items-center gap-1 p-1 bg-white border border-[#E8E3EF] rounded-lg"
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
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                viewTab === item.id
                  ? 'bg-[#F7F3FF] text-[#5420B8]'
                  : 'text-[#6B6675] hover:text-[#171321]'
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
            className="px-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-medium text-[#171321]"
          >
            <option value="">All Batches</option>
            {(data?.batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {viewTab === 'exams' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateExam}
            className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[#171321]">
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
                className="md:col-span-2 rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
              />
              <select
                aria-label="Examination mode"
                value={examType}
                onChange={(e) => setExamType(e.target.value as ExamType)}
                className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
              >
                <option value="online">Online CBT</option>
                <option value="offline">Offline Classroom Exam</option>
              </select>

              <select
                required
                aria-label="Examination batch"
                value={examBatchId}
                onChange={(e) => setExamBatchId(e.target.value)}
                className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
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
                className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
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
                className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <button
              type="submit"
              disabled={savingExam}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{savingExam ? 'Scheduling...' : 'Create Examination'}</span>
            </button>
          </form>

          <section className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
            {(data?.examinations || []).length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">No examinations found.</p>
            ) : (
              (data?.examinations || []).map((ex) => (
                <div
                  key={ex.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h3 className="font-display text-sm font-bold text-[#171321]">{ex.title}</h3>
                      <span
                        className={`text-xs font-semibold ${
                          ex.status === 'approved'
                            ? 'text-[#15803D]'
                            : ex.status === 'returned'
                              ? 'text-[#B42318]'
                              : 'text-[#5420B8]'
                        }`}
                      >
                        {STATUS_LABELS[ex.status]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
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
                      <button
                        type="button"
                        disabled={busyId === ex.id}
                        onClick={() => void handleReviewExam(ex.id, 'approve')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve Results</span>
                      </button>
                    )}

                    {ex.status !== 'returned' && (
                      <button
                        type="button"
                        disabled={busyId === ex.id}
                        onClick={() => void handleReviewExam(ex.id, 'return')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:bg-[#FAF8FE] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Return for Correction</span>
                      </button>
                    )}

                    {confirmDeleteId === ex.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === ex.id}
                          onClick={() => void handleDeleteExam(ex.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-[#6B6675] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete ${ex.title}`}
                        onClick={() => setConfirmDeleteId(ex.id)}
                        className="p-2 rounded-lg border border-[#E8E3EF] text-[#6B6675] hover:text-[#B42318] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {viewTab === 'templates' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateTemplate}
            className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[#171321]">
              Create Batch Default Exam Template
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                required
                aria-label="Template batch"
                value={tplBatchId}
                onChange={(e) => setTplBatchId(e.target.value)}
                className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm"
              />
              <select
                aria-label="Template exam mode"
                value={tplType}
                onChange={(e) => setTplType(e.target.value as ExamType)}
                className="rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm"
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
                className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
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
                className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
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
                className="rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <button
              type="submit"
              disabled={savingTpl}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{savingTpl ? 'Saving...' : 'Save Batch Template'}</span>
            </button>
          </form>

          <section className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
            {(data?.templates || []).length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">No batch templates configured yet.</p>
            ) : (
              (data?.templates || []).map((tpl) => (
                <div key={tpl.id} className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-display text-sm font-bold text-[#171321]">
                      {tpl.name}
                      {tpl.isDefault ? ' (Default)' : ''}
                    </p>
                    <p className="text-xs text-[#6B6675] mt-0.5">
                      {tpl.batchName} · {tpl.defaultDurationMinutes} min · +{tpl.defaultMarksPerQuestion} / -
                      {tpl.defaultNegativeMarks}
                    </p>
                  </div>
                  {confirmDeleteTplId === tpl.id ? (
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === tpl.id}
                        onClick={() => void handleDeleteTemplate(tpl.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTplId(null)}
                        className="px-2 py-1.5 text-xs text-[#6B6675] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTplId(tpl.id)}
                      aria-label={`Delete template ${tpl.name}`}
                      className="p-2 rounded-lg border border-[#E8E3EF] text-[#6B6675] hover:text-[#B42318] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {viewTab === 'marks' && (
        <section className="rounded-xl border border-[#E8E3EF] bg-white overflow-x-auto">
          {(data?.marks || []).length === 0 ? (
            <p className="p-6 text-sm text-[#6B6675]">
              No faculty-submitted or CBT-synced student marks recorded yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8E3EF] bg-[#FAF8FE] text-xs text-[#6B6675]">
                <tr>
                  <th className="px-4 py-3 font-medium">Exam</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium text-right">Marks</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3EF]">
                {(data?.marks || []).map((m, idx) => (
                  <tr key={m.id || `${m.examinationId}-${m.studentId}-${idx}`}>
                    <td className="px-4 py-3 font-medium text-[#171321]">{m.examTitle}</td>
                    <td className="px-4 py-3 text-[#171321]">
                      {m.studentName}{' '}
                      <span className="font-mono text-xs text-[#6B6675]">{m.admissionNumber}</span>
                    </td>
                    <td className="px-4 py-3 text-[#6B6675]">{m.subjectName}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {m.obtainedMarks ?? '—'} / {m.maxMarks}
                    </td>
                    <td className="px-4 py-3 capitalize text-xs font-semibold text-[#5420B8]">
                      {m.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
