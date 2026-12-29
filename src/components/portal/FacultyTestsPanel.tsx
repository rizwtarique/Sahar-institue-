import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type {
  ExamOption,
  ExamStatus,
  ExamTemplateRecord,
  ExamType,
  FacultyExamQuestion,
  FacultyExamsWorkspace,
  FacultyMarksWorkspace,
  QuestionType,
} from '../../lib/portalTypes';
import { Badge, Button, Card, ErrorState, Skeleton, Table, ToastBanner } from '../ui/DawnUI';

interface FacultyTestsPanelProps {
  mode: 'tests' | 'results';
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
  onNavigate?: (path: string) => void;
}

type BuilderTab = 'exams' | 'questions' | 'templates';

const STATUS_LABELS: Record<ExamStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  live: 'Live for CBT',
  completed: 'Completed',
  submitted_for_approval: 'Submitted to Admin',
  approved: 'Approved & Locked',
  returned: 'Returned for Revision',
};

function getStatusTextClass(status: ExamStatus): string {
  switch (status) {
    case 'approved':
    case 'live':
      return 'text-[var(--success)] font-semibold';
    case 'returned':
      return 'text-[var(--danger)] font-semibold';
    case 'submitted_for_approval':
    case 'scheduled':
      return 'text-[var(--warning)] font-semibold';
    default:
      return 'text-[var(--text-muted)] font-medium';
  }
}

function defaultOptions(count: number = 4): ExamOption[] {
  return Array.from({ length: count }, (_, idx) => {
    const letter = String.fromCharCode(65 + idx);
    return { id: `opt-${idx + 1}`, label: letter, text: '' };
  });
}

const INPUT_CLASS =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

export function FacultyTestsPanel({
  mode,
  token,
  onAuthError,
  onNavigate,
}: FacultyTestsPanelProps) {
  // Tests & Templates Workspace State
  const [testsData, setTestsData] = useState<FacultyExamsWorkspace | null>(null);
  const [loadingTests, setLoadingTests] = useState(mode === 'tests');
  const [builderTab, setBuilderTab] = useState<BuilderTab>('exams');

  // Results / Marks Entry Workspace State
  const [marksData, setMarksData] = useState<FacultyMarksWorkspace | null>(null);
  const [loadingMarks, setLoadingMarks] = useState(mode === 'results');
  const [selectedExamIdForMarks, setSelectedExamIdForMarks] = useState<string>('');

  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteExamId, setConfirmDeleteExamId] = useState<string | null>(null);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(null);
  const [confirmDeleteQId, setConfirmDeleteQId] = useState<string | null>(null);

  // Batch Template Form
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplBatchId, setTplBatchId] = useState('');
  const [tplSubjectId, setTplSubjectId] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplExamType, setTplExamType] = useState<ExamType>('online');
  const [tplDuration, setTplDuration] = useState('60');
  const [tplMarksPerQ, setTplMarksPerQ] = useState('4');
  const [tplNegativeMarks, setTplNegativeMarks] = useState('1');
  const [tplInstructions, setTplInstructions] = useState(
    'Attempt all questions carefully. Ensure stable internet before clicking Start CBT.',
  );
  const [tplIsDefault, setTplIsDefault] = useState(true);
  const [savingTpl, setSavingTpl] = useState(false);

  // Examination Create Form
  const [examBatchId, setExamBatchId] = useState('');
  const [examTemplateId, setExamTemplateId] = useState('');
  const [examTitle, setExamTitle] = useState('');
  const [examType, setExamType] = useState<ExamType>('online');
  const [examDate, setExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [examDuration, setExamDuration] = useState('60');
  const [examTotalMarks, setExamTotalMarks] = useState('100');
  const [examPassingMarks, setExamPassingMarks] = useState('35');
  const [examStatus, setExamStatus] = useState<'draft' | 'scheduled' | 'live'>('live');
  const [examShowImmediate, setExamShowImmediate] = useState(true);
  const [examInstructions, setExamInstructions] = useState('');
  const [examSubjectMarks, setExamSubjectMarks] = useState<Record<string, { selected: boolean; maxMarks: string }>>({});
  const [savingExam, setSavingExam] = useState(false);

  // Question Builder State
  const [builderExamId, setBuilderExamId] = useState('');
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [qType, setQType] = useState<QuestionType>('single_choice');
  const [qSubjectId, setQSubjectId] = useState('');
  const [qText, setQText] = useState('');
  const [qMarks, setQMarks] = useState('4');
  const [qNegativeMarks, setQNegativeMarks] = useState('1');
  const [qOptions, setQOptions] = useState<ExamOption[]>(() => defaultOptions(4));
  const [qCorrectIds, setQCorrectIds] = useState<string[]>(['opt-1']);
  const [qExplanation, setQExplanation] = useState('');
  const [savingQ, setSavingQ] = useState(false);
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkJson, setBulkJson] = useState('');
  const [savingBulk, setSavingBulk] = useState(false);

  // Marks Entry Draft Map: `${examSubjectId}:${studentId}` -> { marks, remarks }
  const [markDrafts, setMarkDrafts] = useState<Record<string, { marks: string; remarks: string }>>({});
  const [savingMarks, setSavingMarks] = useState(false);

  const syncBatchSubjects = useCallback(
    (batches: FacultyExamsWorkspace['batches'], nextBatchId: string) => {
      const found = batches.find((b) => b.batchId === nextBatchId);
      const nextMap: Record<string, { selected: boolean; maxMarks: string }> = {};
      if (found) {
        found.subjects.forEach((s, idx) => {
          nextMap[s.id] = { selected: idx === 0, maxMarks: '100' };
        });
      }
      setExamSubjectMarks(nextMap);
    },
    [],
  );

  const applyTemplateToExamForm = useCallback(
    (tpl: ExamTemplateRecord | undefined) => {
      if (!tpl) return;
      setExamTemplateId(tpl.id);
      setExamType(tpl.examType);
      setExamDuration(String(tpl.defaultDurationMinutes));
      setExamInstructions(tpl.instructions || '');
      setQMarks(String(tpl.defaultMarksPerQuestion));
      setQNegativeMarks(String(tpl.defaultNegativeMarks));
    },
    [],
  );

  const loadTestsWorkspace = useCallback(async () => {
    setLoadingTests(true);
    setErrorMessage('');
    try {
      const res = await portalApi.faculty.getTests(token);
      setTestsData(res);
      if (res.batches.length > 0) {
        setTplBatchId((prev) => prev || res.batches[0].batchId);
        setExamBatchId((prev) => {
          const resolved = prev || res.batches[0].batchId;
          if (!prev) {
            syncBatchSubjects(res.batches, resolved);
            const batchTpl =
              res.templates.find((t) => t.batchId === resolved && t.isDefault) ||
              res.templates.find((t) => t.batchId === resolved);
            if (batchTpl) applyTemplateToExamForm(batchTpl);
          }
          return resolved;
        });
      }
      if (res.examinations.length > 0) {
        setBuilderExamId((prev) => prev || res.examinations[0].id);
      }
    } catch (err) {
      onAuthError(err, 'Unable to load examinations and templates.');
    } finally {
      setLoadingTests(false);
    }
  }, [token, onAuthError, syncBatchSubjects, applyTemplateToExamForm]);

  const loadMarksWorkspace = useCallback(
    async (examIdOverride?: string) => {
      setLoadingMarks(true);
      setErrorMessage('');
      try {
        const res = await portalApi.faculty.getResults(
          token,
          examIdOverride || selectedExamIdForMarks || undefined,
        );
        setMarksData(res);
        if (res.selectedExamId) {
          setSelectedExamIdForMarks(res.selectedExamId);
        }
        const drafts: Record<string, { marks: string; remarks: string }> = {};
        for (const m of res.marks) {
          drafts[`${m.examSubjectId}:${m.studentId}`] = {
            marks: m.obtainedMarks === null ? '' : String(m.obtainedMarks),
            remarks: m.remarks || '',
          };
        }
        setMarkDrafts(drafts);
      } catch (err) {
        onAuthError(err, 'Unable to load marks entry workspace.');
      } finally {
        setLoadingMarks(false);
      }
    },
    [token, selectedExamIdForMarks, onAuthError],
  );

  useEffect(() => {
    if (mode === 'tests') {
      void loadTestsWorkspace();
    } else {
      void loadMarksWorkspace();
    }
  }, [mode, loadTestsWorkspace, loadMarksWorkspace]);

  const batches = testsData?.batches || [];
  const templates = testsData?.templates || [];
  const examinations = testsData?.examinations || [];

  const selectedExamForBuilder = useMemo(
    () => examinations.find((e) => e.id === builderExamId) || null,
    [examinations, builderExamId],
  );

  const builderQuestions = useMemo(
    () => (builderExamId ? testsData?.questionsByExam[builderExamId] || [] : []),
    [testsData?.questionsByExam, builderExamId],
  );

  const builderBatchSubjects = useMemo(() => {
    if (!selectedExamForBuilder) return [];
    const batch = batches.find((b) => b.batchId === selectedExamForBuilder.batchId);
    return batch?.subjects || [];
  }, [selectedExamForBuilder, batches]);

  const templatesForExamBatch = useMemo(
    () => templates.filter((t) => !examBatchId || t.batchId === examBatchId),
    [templates, examBatchId],
  );

  const selectedExamBatchSubjects = useMemo(() => {
    const batch = batches.find((b) => b.batchId === examBatchId);
    return batch?.subjects || [];
  }, [batches, examBatchId]);

  const templatesForTplBatch = useMemo(() => {
    const batch = batches.find((b) => b.batchId === tplBatchId);
    return batch?.subjects || [];
  }, [batches, tplBatchId]);

  const handleBatchSelectionChange = (nextBatchId: string) => {
    setExamBatchId(nextBatchId);
    syncBatchSubjects(batches, nextBatchId);
    const defaultTpl =
      templates.find((t) => t.batchId === nextBatchId && t.isDefault) ||
      templates.find((t) => t.batchId === nextBatchId);
    if (defaultTpl) {
      applyTemplateToExamForm(defaultTpl);
    } else {
      setExamTemplateId('');
    }
  };

  const resetTemplateForm = () => {
    setEditingTplId(null);
    setTplName('');
    setTplSubjectId('');
    setTplExamType('online');
    setTplDuration('60');
    setTplMarksPerQ('4');
    setTplNegativeMarks('1');
    setTplIsDefault(true);
  };

  const handleSaveTemplate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    if (!tplBatchId) {
      setErrorMessage('Select an assigned batch for this template.');
      return;
    }
    setSavingTpl(true);
    try {
      const payload = {
        batchId: tplBatchId,
        subjectId: tplSubjectId || null,
        name: tplName.trim(),
        examType: tplExamType,
        defaultDurationMinutes: Number(tplDuration),
        defaultMarksPerQuestion: Number(tplMarksPerQ),
        defaultNegativeMarks: Number(tplNegativeMarks),
        instructions: tplInstructions.trim(),
        isDefault: tplIsDefault,
      };
      if (editingTplId) {
        await portalApi.faculty.updateExamTemplate(token, editingTplId, payload);
        setStatusMessage('Batch exam template updated.');
      } else {
        await portalApi.faculty.createExamTemplate(token, payload);
        setStatusMessage('Batch exam template created.');
      }
      resetTemplateForm();
      await loadTestsWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to save batch template.');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleEditTemplate = (tpl: ExamTemplateRecord) => {
    setEditingTplId(tpl.id);
    setTplBatchId(tpl.batchId);
    setTplSubjectId(tpl.subjectId || '');
    setTplName(tpl.name);
    setTplExamType(tpl.examType);
    setTplDuration(String(tpl.defaultDurationMinutes));
    setTplMarksPerQ(String(tpl.defaultMarksPerQuestion));
    setTplNegativeMarks(String(tpl.defaultNegativeMarks));
    setTplInstructions(tpl.instructions);
    setTplIsDefault(tpl.isDefault);
    setBuilderTab('templates');
  };

  const handleDeleteTemplate = async (tplId: string) => {
    setBusyId(tplId);
    setErrorMessage('');
    try {
      await portalApi.faculty.deleteExamTemplate(token, tplId);
      setConfirmDeleteTplId(null);
      setStatusMessage('Exam template deleted.');
      await loadTestsWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to delete exam template.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateExam = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const selectedSubjects = Object.entries(examSubjectMarks)
      .filter(([, cfg]) => cfg.selected)
      .map(([subjectId, cfg]) => ({
        subjectId,
        maxMarks: Math.max(1, Number(cfg.maxMarks) || 100),
      }));

    if (!examBatchId) {
      setErrorMessage('Select an assigned batch.');
      return;
    }
    if (selectedSubjects.length === 0) {
      setErrorMessage('Select at least one subject for this examination.');
      return;
    }

    setSavingExam(true);
    try {
      const created = await portalApi.faculty.createExam(token, {
        title: examTitle.trim(),
        examType,
        templateId: examTemplateId || null,
        batchId: examBatchId,
        examDate,
        durationMinutes: Number(examDuration),
        totalMarks: Number(examTotalMarks),
        passingMarks: Number(examPassingMarks || 0),
        status: examStatus,
        showResultsImmediately: examShowImmediate,
        instructions: examInstructions.trim(),
        subjects: selectedSubjects,
      });
      setExamTitle('');
      setStatusMessage(
        examType === 'online'
          ? 'Online CBT created. Add questions in Question Builder before students start.'
          : 'Offline classroom exam created.',
      );
      await loadTestsWorkspace();
      if (created.id && examType === 'online') {
        setBuilderExamId(created.id);
        setBuilderTab('questions');
      }
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to create examination.');
    } finally {
      setSavingExam(false);
    }
  };

  const handleExamStatusUpdate = async (examId: string, nextStatus: ExamStatus) => {
    setBusyId(examId);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await portalApi.faculty.updateExam(token, examId, { status: nextStatus });
      setStatusMessage(`Examination status updated to ${STATUS_LABELS[nextStatus]}.`);
      await loadTestsWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to update examination status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteExam = async (examId: string) => {
    setBusyId(examId);
    setErrorMessage('');
    try {
      await portalApi.faculty.deleteExam(token, examId);
      setConfirmDeleteExamId(null);
      setStatusMessage('Examination deleted.');
      if (builderExamId === examId) setBuilderExamId('');
      await loadTestsWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to delete examination.');
    } finally {
      setBusyId(null);
    }
  };

  const resetQuestionForm = () => {
    setEditingQId(null);
    setQText('');
    setQOptions(defaultOptions(4));
    setQCorrectIds(['opt-1']);
    setQExplanation('');
  };

  const handleLoadQuestionForEdit = (q: FacultyExamQuestion) => {
    setEditingQId(q.id);
    setQType(q.questionType);
    setQSubjectId(q.subjectId || '');
    setQText(q.questionText);
    setQMarks(String(q.marks));
    setQNegativeMarks(String(q.negativeMarks));
    setQOptions(q.options.length >= 2 ? q.options : defaultOptions(4));
    setQCorrectIds(q.correctOptionIds.length > 0 ? q.correctOptionIds : [q.options[0]?.id || 'opt-1']);
    setQExplanation(q.explanation || '');
    setBuilderTab('questions');
  };

  const handleAddOption = () => {
    if (qOptions.length >= 8) return;
    const idx = qOptions.length;
    const nextId = `opt-${Date.now().toString(36).slice(-4)}-${idx + 1}`;
    const letter = String.fromCharCode(65 + idx);
    setQOptions([...qOptions, { id: nextId, label: letter, text: '' }]);
  };

  const handleRemoveOption = (optId: string) => {
    if (qOptions.length <= 2) return;
    const next = qOptions.filter((o) => o.id !== optId);
    setQOptions(next);
    const remainingCorrect = qCorrectIds.filter((id) => id !== optId);
    setQCorrectIds(remainingCorrect.length > 0 ? remainingCorrect : [next[0].id]);
  };

  const handleToggleCorrectOption = (optId: string) => {
    if (qType === 'single_choice') {
      setQCorrectIds([optId]);
      return;
    }
    setQCorrectIds((prev) => {
      if (prev.includes(optId)) {
        return prev.length > 1 ? prev.filter((id) => id !== optId) : prev;
      }
      return [...prev, optId];
    });
  };

  const handleSaveQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!builderExamId) {
      setErrorMessage('Select an examination first.');
      return;
    }
    setErrorMessage('');
    setStatusMessage('');

    const cleanedOptions = qOptions.map((o, idx) => ({
      id: o.id,
      label: o.label.trim() || String.fromCharCode(65 + idx),
      text: o.text.trim(),
    }));
    if (cleanedOptions.some((o) => !o.text)) {
      setErrorMessage('Fill in the text for every answer option or remove unused options.');
      return;
    }

    setSavingQ(true);
    try {
      await portalApi.faculty.saveExamQuestions(
        token,
        builderExamId,
        {
          subjectId: qSubjectId || null,
          questionType: qType,
          questionText: qText.trim(),
          options: cleanedOptions,
          correctOptionIds: qType === 'single_choice' ? [qCorrectIds[0]] : qCorrectIds,
          marks: Number(qMarks),
          negativeMarks: Number(qNegativeMarks || 0),
          explanation: qExplanation.trim(),
        },
        editingQId || undefined,
      );
      setStatusMessage(editingQId ? 'CBT question updated.' : 'CBT question added to exam.');
      resetQuestionForm();
      await loadTestsWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to save CBT question.');
    } finally {
      setSavingQ(false);
    }
  };

  const handleBulkJsonUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!builderExamId) {
      setErrorMessage('Select an examination first.');
      return;
    }
    setErrorMessage('');
    setStatusMessage('');

    let parsed: unknown;
    try {
      parsed = JSON.parse(bulkJson);
    } catch {
      setErrorMessage('Invalid JSON syntax. Click Insert Sample Format to verify structure.');
      return;
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      setErrorMessage('JSON must be a non-empty array of question objects.');
      return;
    }

    setSavingBulk(true);
    try {
      const normalized = parsed.map((item: Record<string, unknown>) => ({
        subjectId: (item.subjectId as string) || qSubjectId || null,
        questionType: item.questionType === 'multiple_choice' ? 'multiple_choice' : 'single_choice',
        questionText: String(item.questionText || ''),
        options: Array.isArray(item.options) ? item.options : [],
        correctOptionIds: Array.isArray(item.correctOptionIds) ? item.correctOptionIds : [],
        marks: Number(item.marks ?? qMarks ?? 4),
        negativeMarks: Number(item.negativeMarks ?? qNegativeMarks ?? 0),
        explanation: String(item.explanation || ''),
      }));
      const res = await portalApi.faculty.saveExamQuestions(token, builderExamId, {
        questions: normalized,
      });
      setStatusMessage(`Uploaded ${res.ids.length} question(s) successfully.`);
      setBulkJson('');
      setShowBulkPaste(false);
      await loadTestsWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to upload bulk questions.');
    } finally {
      setSavingBulk(false);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!builderExamId) return;
    setBusyId(questionId);
    setErrorMessage('');
    try {
      await portalApi.faculty.deleteExamQuestion(token, builderExamId, questionId);
      setConfirmDeleteQId(null);
      setStatusMessage('Question removed from CBT.');
      if (editingQId === questionId) resetQuestionForm();
      await loadTestsWorkspace();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to delete question.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveMarks = async (submitForApproval: boolean) => {
    if (!marksData?.selectedExamId) return;
    const exam = marksData.examinations.find((e) => e.id === marksData.selectedExamId);
    if (!exam) return;

    const entries: Array<{
      examSubjectId: string;
      studentId: string;
      obtainedMarks: number;
      remarks: string;
    }> = [];

    for (const row of marksData.marks) {
      const key = `${row.examSubjectId}:${row.studentId}`;
      const draft = markDrafts[key];
      if (!draft || draft.marks.trim() === '') continue;
      const numericMarks = Number(draft.marks);
      if (!Number.isFinite(numericMarks) || numericMarks < 0) {
        setErrorMessage(`Enter valid non-negative marks for ${row.studentName} (${row.subjectName}).`);
        return;
      }
      if (numericMarks > row.maxMarks) {
        setErrorMessage(
          `${row.studentName}'s marks (${numericMarks}) exceed ${row.subjectName} maximum (${row.maxMarks}).`,
        );
        return;
      }
      entries.push({
        examSubjectId: row.examSubjectId,
        studentId: row.studentId,
        obtainedMarks: numericMarks,
        remarks: draft.remarks.trim(),
      });
    }

    if (entries.length === 0) {
      setErrorMessage('Enter at least one student mark before saving.');
      return;
    }

    setSavingMarks(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await portalApi.faculty.saveStudentMarks(token, {
        examinationId: exam.id,
        submitForApproval,
        entries,
      });
      setStatusMessage(
        submitForApproval
          ? `Submitted ${res.savedCount} mark entry(s) for Admin approval.`
          : `Saved ${res.savedCount} draft mark entry(s).`,
      );
      await loadMarksWorkspace(exam.id);
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to save student marks.');
    } finally {
      setSavingMarks(false);
    }
  };

  /* =========================== RESULTS / MARKS ENTRY MODE =========================== */
  if (mode === 'results') {
    if (loadingMarks && !marksData) {
      return (
        <div className="space-y-4" aria-label="Loading marks entry workspace">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      );
    }

    const activeExam =
      marksData?.examinations.find((e) => e.id === marksData.selectedExamId) || null;
    const isLocked = activeExam?.status === 'approved';

    return (
      <div className="space-y-6">
        {marksData?.migrationPending && (
          <Card className="px-4 py-3 text-xs text-[var(--text-muted)]">
            Examination and marks tables await activation (`0012_examinations_cbt.sql`) by Admin.
          </Card>
        )}

        {errorMessage && <ErrorState message={errorMessage} />}
        {statusMessage && (
          <ToastBanner
            message={statusMessage}
            tone="success"
            onDismiss={() => setStatusMessage('')}
          />
        )}

        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-[var(--text)] flex items-center gap-2">
              <span>Select Examination:</span>
              <select
                value={marksData?.selectedExamId || ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedExamIdForMarks(nextId);
                  void loadMarksWorkspace(nextId);
                }}
                className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] focus:outline-none focus:border-[var(--sun-500)]"
              >
                {(marksData?.examinations || []).length === 0 ? (
                  <option value="">No examinations available</option>
                ) : (
                  (marksData?.examinations || []).map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.batchName} · {ex.examType === 'online' ? 'CBT' : 'Offline'})
                    </option>
                  ))
                )}
              </select>
            </label>

            {activeExam && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <span className={getStatusTextClass(activeExam.status)}>
                  {STATUS_LABELS[activeExam.status]}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{activeExam.examDate}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Max {activeExam.totalMarks}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onNavigate && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate('/faculty/tests')}
              >
                Manage Tests &amp; Questions
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadMarksWorkspace(marksData?.selectedExamId || undefined)}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingMarks ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          </div>
        </Card>

        {activeExam && (marksData?.cbtAttempts || []).length > 0 && (
          <Card className="p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[var(--text)]">
              Online CBT Attempt Scores
            </h2>
            <Table>
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                  <th className="py-2.5 px-4 font-medium">Student</th>
                  <th className="py-2.5 px-4 font-medium">Reg ID</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Score</th>
                  <th className="py-2.5 px-4 font-medium text-right">C / W / Blank</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(marksData?.cbtAttempts || []).map((att) => (
                  <tr key={att.id}>
                    <td className="py-2.5 px-4 font-semibold text-[var(--text)]">
                      {att.studentName || 'Student'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {att.admissionNumber || '—'}
                    </td>
                    <td className="py-2.5 px-4 capitalize text-xs text-[var(--success)] font-semibold">
                      {att.status.replace('_', ' ')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-[var(--text)] tabular-nums">
                      {att.autoScore}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {att.correctCount} / {att.wrongCount} / {att.unansweredCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )}

        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                Subject-Wise Marks Entry
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Faculty can save drafts and submit marks for Admin review. Only Admin can approve and finalize official results.
              </p>
            </div>
            {isLocked && (
              <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}>
                Approved &amp; Locked by Admin
              </Badge>
            )}
          </div>

          {!activeExam ? (
            <p className="py-6 text-sm text-[var(--text-muted)]">
              Create an online or offline examination first to enter or review student marks.
            </p>
          ) : (marksData?.marks || []).length === 0 ? (
            <p className="py-6 text-sm text-[var(--text-muted)]">
              No active enrolled students found in this examination&apos;s batch.
            </p>
          ) : (
            <>
              <Table>
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                    <th className="py-3 px-4 font-medium">Student</th>
                    <th className="py-3 px-4 font-medium">Reg ID</th>
                    <th className="py-3 px-4 font-medium">Subject</th>
                    <th className="py-3 px-4 font-medium">Obtained / Max</th>
                    <th className="py-3 px-4 font-medium">Remarks</th>
                    <th className="py-3 px-4 font-medium">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {(marksData?.marks || []).map((row) => {
                    const key = `${row.examSubjectId}:${row.studentId}`;
                    const draft = markDrafts[key] || { marks: '', remarks: '' };
                    return (
                      <tr key={key}>
                        <td className="py-3 px-4 font-semibold text-[var(--text)] whitespace-nowrap">
                          {row.studentName}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                          {row.admissionNumber}
                        </td>
                        <td className="py-3 px-4 text-[var(--text)] whitespace-nowrap">
                          {row.subjectName}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={row.maxMarks}
                              step="0.25"
                              disabled={isLocked}
                              aria-label={`Marks for ${row.studentName} in ${row.subjectName}`}
                              value={draft.marks}
                              onChange={(e) =>
                                setMarkDrafts((prev) => ({
                                  ...prev,
                                  [key]: { ...draft, marks: e.target.value },
                                }))
                              }
                              className="w-24 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] font-mono text-xs tabular-nums focus:outline-none focus:border-[var(--sun-500)] disabled:bg-[var(--surface-raised)]"
                            />
                            <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                              / {row.maxMarks}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            maxLength={200}
                            disabled={isLocked}
                            placeholder="Optional note..."
                            aria-label={`Remarks for ${row.studentName}`}
                            value={draft.remarks}
                            onChange={(e) =>
                              setMarkDrafts((prev) => ({
                                ...prev,
                                [key]: { ...draft, remarks: e.target.value },
                              }))
                            }
                            className="w-44 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-xs focus:outline-none focus:border-[var(--sun-500)] disabled:bg-[var(--surface-raised)]"
                          />
                        </td>
                        <td className="py-3 px-4 text-xs capitalize whitespace-nowrap text-[var(--text-muted)]">
                          {row.status}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>

              {!isLocked && (
                <div className="pt-3 flex flex-wrap items-center justify-end gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={savingMarks}
                    onClick={() => void handleSaveMarks(false)}
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save Draft Marks</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={savingMarks}
                    onClick={() => void handleSaveMarks(true)}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{savingMarks ? 'Submitting...' : 'Submit for Admin Approval'}</span>
                  </Button>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    );
  }

  /* =========================== TESTS, QUESTION BUILDER & TEMPLATES MODE =========================== */
  if (loadingTests && !testsData) {
    return (
      <div className="space-y-4" aria-label="Loading tests and question builder">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {testsData?.migrationPending && (
        <Card className="px-4 py-3 text-xs text-[var(--text-muted)]">
          Examinations and CBT tables (`0012_examinations_cbt.sql`) await database activation by Admin.
        </Card>
      )}

      {errorMessage && <ErrorState message={errorMessage} />}
      {statusMessage && (
        <ToastBanner
          message={statusMessage}
          tone="success"
          onDismiss={() => setStatusMessage('')}
        />
      )}

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Test builder sections"
          className="inline-flex items-center gap-1 p-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl overflow-x-auto max-w-full"
        >
          {[
            { id: 'exams' as const, label: 'Examinations & CBT', icon: ClipboardList },
            { id: 'questions' as const, label: 'Question Builder', icon: Upload },
            { id: 'templates' as const, label: 'Batch Exam Templates', icon: Layers },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={builderTab === id}
              onClick={() => setBuilderTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                builderTab === id
                  ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadTestsWorkspace()}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingTests ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </Button>
      </div>

      {/* TAB 1: EXAMINATIONS & CBT */}
      {builderTab === 'exams' && (
        <div className="space-y-6">
          <Card className="p-6">
            <form onSubmit={handleCreateExam} className="space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--text)]">
                  Create Online CBT or Offline Examination
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Configure timing, marks scheme, and subject breakdown—or pre-fill from a batch template.
                </p>
              </div>

              {batches.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  No batches assigned to your faculty profile yet. Contact Admin for batch assignment.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[var(--text)]">Batch</span>
                      <select
                        required
                        value={examBatchId}
                        onChange={(e) => handleBatchSelectionChange(e.target.value)}
                        className={INPUT_CLASS}
                      >
                        {batches.map((b) => (
                          <option key={b.batchId} value={b.batchId}>
                            {b.batchName}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[var(--text)]">Apply Batch Template</span>
                      <select
                        value={examTemplateId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExamTemplateId(val);
                          const tpl = templates.find((t) => t.id === val);
                          if (tpl) applyTemplateToExamForm(tpl);
                        }}
                        className={INPUT_CLASS}
                      >
                        <option value="">Custom settings (no template)</option>
                        {templatesForExamBatch.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.defaultDurationMinutes} min · +{t.defaultMarksPerQuestion}/-{t.defaultNegativeMarks})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[var(--text)]">Mode</span>
                      <select
                        value={examType}
                        onChange={(e) => setExamType(e.target.value as ExamType)}
                        className={INPUT_CLASS}
                      >
                        <option value="online">Online CBT</option>
                        <option value="offline">Offline Classroom Exam</option>
                      </select>
                    </label>

                    <label className="md:col-span-2 space-y-1 text-xs">
                      <span className="font-medium text-[var(--text)]">Examination Title</span>
                      <input
                        required
                        minLength={3}
                        placeholder="e.g. JEE Main Part Test 04 — Mechanics & Thermodynamics"
                        value={examTitle}
                        onChange={(e) => setExamTitle(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[var(--text)]">Exam Date</span>
                      <input
                        type="date"
                        required
                        value={examDate}
                        onChange={(e) => setExamDate(e.target.value)}
                        className={`${INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[var(--text)]">Duration (Minutes)</span>
                      <input
                        type="number"
                        required
                        min={5}
                        max={600}
                        value={examDuration}
                        onChange={(e) => setExamDuration(e.target.value)}
                        className={`${INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[var(--text)]">Total Marks</span>
                      <input
                        type="number"
                        required
                        min={1}
                        max={5000}
                        value={examTotalMarks}
                        onChange={(e) => setExamTotalMarks(e.target.value)}
                        className={`${INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[var(--text)]">Passing Marks</span>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={examPassingMarks}
                        onChange={(e) => setExamPassingMarks(e.target.value)}
                        className={`${INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </label>
                  </div>

                  {/* Subjects Selection */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[var(--text)]">
                      Included Subjects &amp; Subject Maximum Marks
                    </p>
                    {selectedExamBatchSubjects.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        No subjects assigned for this batch yet.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {selectedExamBatchSubjects.map((sub) => {
                          const cfg = examSubjectMarks[sub.id] || { selected: false, maxMarks: '100' };
                          return (
                            <div
                              key={sub.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)]/40 px-3 py-2"
                            >
                              <label className="flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={cfg.selected}
                                  onChange={(e) =>
                                    setExamSubjectMarks((prev) => ({
                                      ...prev,
                                      [sub.id]: { ...cfg, selected: e.target.checked },
                                    }))
                                  }
                                  className="rounded accent-[var(--sun-500)]"
                                />
                                <span>{sub.name}</span>
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={2000}
                                disabled={!cfg.selected}
                                aria-label={`Max marks for ${sub.name}`}
                                value={cfg.maxMarks}
                                onChange={(e) =>
                                  setExamSubjectMarks((prev) => ({
                                    ...prev,
                                    [sub.id]: { ...cfg, maxMarks: e.target.value },
                                  }))
                                }
                                className="w-20 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-mono text-[var(--text)] tabular-nums disabled:opacity-50"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[var(--text)]">Initial Publish State</span>
                      <select
                        value={examStatus}
                        onChange={(e) =>
                          setExamStatus(e.target.value as 'draft' | 'scheduled' | 'live')
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="draft">Draft (hidden from students)</option>
                        <option value="scheduled">Scheduled (visible, locked until live)</option>
                        <option value="live">Live for CBT (students can start immediately)</option>
                      </select>
                    </label>

                    <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--text)] pt-5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={examShowImmediate}
                        onChange={(e) => setExamShowImmediate(e.target.checked)}
                        className="rounded accent-[var(--sun-500)]"
                      />
                      <span>Release CBT score &amp; solution breakdown immediately on submit</span>
                    </label>
                  </div>

                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-[var(--text)]">Candidate Instructions</span>
                    <textarea
                      rows={2}
                      placeholder="Instructions displayed on the CBT start screen..."
                      value={examInstructions}
                      onChange={(e) => setExamInstructions(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </label>

                  <Button type="submit" variant="primary" size="sm" disabled={savingExam}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{savingExam ? 'Creating...' : 'Create Examination'}</span>
                  </Button>
                </>
              )}
            </form>
          </Card>

          {/* Examinations List */}
          <Card className="divide-y divide-[var(--border)]">
            {examinations.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                No examinations created yet for your assigned batches.
              </div>
            ) : (
              examinations.map((ex) => (
                <div
                  key={ex.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h3 className="font-display text-sm font-bold text-[var(--text)]">{ex.title}</h3>
                      <span className={`text-xs ${getStatusTextClass(ex.status)}`}>
                        {STATUS_LABELS[ex.status]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span>{ex.examType === 'online' ? 'Online CBT' : 'Offline Exam'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ex.batchName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ex.examDate}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ex.durationMinutes} min</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ex.totalMarks} marks</span>
                      {ex.examType === 'online' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{ex.questionCount} questions</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{ex.submittedCount} submitted</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ex.examType === 'online' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setBuilderExamId(ex.id);
                          setBuilderTab('questions');
                        }}
                      >
                        Manage Questions ({ex.questionCount})
                      </Button>
                    )}

                    {ex.status !== 'approved' && (
                      <select
                        aria-label={`Change status for ${ex.title}`}
                        disabled={busyId === ex.id}
                        value={ex.status}
                        onChange={(e) =>
                          void handleExamStatusUpdate(ex.id, e.target.value as ExamStatus)
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)]"
                      >
                        <option value="draft">Draft</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="live">Live for CBT</option>
                        <option value="completed">Completed</option>
                        <option value="submitted_for_approval">Submit to Admin</option>
                      </select>
                    )}

                    {onNavigate && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onNavigate('/faculty/results')}
                      >
                        Marks &amp; Scores
                      </Button>
                    )}

                    {ex.status !== 'approved' &&
                      (confirmDeleteExamId === ex.id ? (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busyId === ex.id}
                            onClick={() => void handleDeleteExam(ex.id)}
                          >
                            Confirm Delete
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDeleteExamId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete examination ${ex.title}`}
                          onClick={() => setConfirmDeleteExamId(ex.id)}
                          className="p-2 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)]/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ))}
                  </div>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: CUSTOM QUESTION & OPTIONS BUILDER */}
      {builderTab === 'questions' && (
        <div className="space-y-6">
          <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
            <label className="text-xs font-semibold text-[var(--text)] flex items-center gap-2">
              <span>Target CBT Exam:</span>
              <select
                value={builderExamId}
                onChange={(e) => {
                  setBuilderExamId(e.target.value);
                  resetQuestionForm();
                }}
                className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)]"
              >
                {examinations.length === 0 ? (
                  <option value="">Create an examination first</option>
                ) : (
                  examinations.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.batchName} · {ex.questionCount} Qs)
                    </option>
                  ))
                )}
              </select>
            </label>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowBulkPaste((v) => !v)}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showBulkPaste ? 'Hide Bulk JSON Upload' : 'Bulk Upload JSON'}</span>
            </Button>
          </Card>

          {showBulkPaste && (
            <Card className="p-6">
              <form onSubmit={handleBulkJsonUpload} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[var(--text)]">
                      Bulk Upload Questions (JSON Array)
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Upload multiple custom questions with 2–8 options, timing/marks per question, and multiple or single correct answers.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setBulkJson(
                        JSON.stringify(
                          [
                            {
                              questionType: 'single_choice',
                              questionText: 'What is the SI unit of magnetic flux?',
                              options: [
                                { id: 'a', label: 'A', text: 'Tesla' },
                                { id: 'b', label: 'B', text: 'Weber' },
                                { id: 'c', label: 'C', text: 'Henry' },
                                { id: 'd', label: 'D', text: 'Gauss' },
                              ],
                              correctOptionIds: ['b'],
                              marks: 4,
                              negativeMarks: 1,
                              explanation: 'Magnetic flux is measured in Weber (Wb).',
                            },
                          ],
                          null,
                          2,
                        ),
                      )
                    }
                    className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    Insert Sample Format
                  </button>
                </div>
                <textarea
                  rows={7}
                  required
                  placeholder="Paste JSON array of questions..."
                  value={bulkJson}
                  onChange={(e) => setBulkJson(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs text-[var(--text)]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={savingBulk || !builderExamId}
                >
                  {savingBulk ? 'Uploading...' : 'Upload All Questions'}
                </Button>
              </form>
            </Card>
          )}

          <Card className="p-6">
            <form onSubmit={handleSaveQuestion} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[var(--text)]">
                  {editingQId ? 'Edit Question' : 'Add Custom Question & Options'}
                </h2>
                {editingQId && (
                  <button
                    type="button"
                    onClick={resetQuestionForm}
                    className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[var(--text)]">Answer Mode</span>
                  <select
                    value={qType}
                    onChange={(e) => {
                      const nextType = e.target.value as QuestionType;
                      setQType(nextType);
                      if (nextType === 'single_choice' && qCorrectIds.length > 1) {
                        setQCorrectIds([qCorrectIds[0]]);
                      }
                    }}
                    className={INPUT_CLASS}
                  >
                    <option value="single_choice">Single Correct Choice</option>
                    <option value="multiple_choice">Multiple Correct Choices</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[var(--text)]">Subject Tag</span>
                  <select
                    value={qSubjectId}
                    onChange={(e) => setQSubjectId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">General / Mixed</option>
                    {builderBatchSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[var(--text)]">Positive Marks (+)</span>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    max={100}
                    required
                    value={qMarks}
                    onChange={(e) => setQMarks(e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[var(--text)]">Negative Marks (-)</span>
                  <input
                    type="number"
                    step="0.25"
                    min={0}
                    max={100}
                    required
                    value={qNegativeMarks}
                    onChange={(e) => setQNegativeMarks(e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-[var(--text)]">Question Prompt</span>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  placeholder="Type the complete question prompt..."
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>

              {/* Flexible Options Builder (2 to 8 options) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[var(--text)]">
                    Options ({qOptions.length} of 8 max) — select the correct option
                    {qType === 'multiple_choice' ? '(s)' : ''}
                  </p>
                  {qOptions.length < 8 && (
                    <Button variant="outline" size="sm" onClick={handleAddOption}>
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>Add Option</span>
                    </Button>
                  )}
                </div>

                <div className="space-y-2">
                  {qOptions.map((opt, idx) => {
                    const isCorrect = qCorrectIds.includes(opt.id);
                    return (
                      <div key={opt.id} className="flex items-center gap-2">
                        <input
                          type={qType === 'single_choice' ? 'radio' : 'checkbox'}
                          name="correct-option-select"
                          aria-label={`Mark option ${opt.label || idx + 1} as correct`}
                          checked={isCorrect}
                          onChange={() => handleToggleCorrectOption(opt.id)}
                          className="accent-[var(--sun-500)] shrink-0 cursor-pointer"
                        />
                        <input
                          type="text"
                          maxLength={8}
                          aria-label={`Option label ${idx + 1}`}
                          value={opt.label}
                          onChange={(e) =>
                            setQOptions((prev) =>
                              prev.map((p) => (p.id === opt.id ? { ...p, label: e.target.value } : p)),
                            )
                          }
                          className="w-12 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-center font-mono text-xs font-semibold text-[var(--text)]"
                        />
                        <input
                          type="text"
                          required
                          placeholder={`Option ${opt.label || idx + 1} text...`}
                          aria-label={`Option ${opt.label || idx + 1} text`}
                          value={opt.text}
                          onChange={(e) =>
                            setQOptions((prev) =>
                              prev.map((p) => (p.id === opt.id ? { ...p, text: e.target.value } : p)),
                            )
                          }
                          className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
                        />
                        {qOptions.length > 2 && (
                          <button
                            type="button"
                            aria-label={`Remove option ${opt.label}`}
                            onClick={() => handleRemoveOption(opt.id)}
                            className="p-2 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-[var(--text)]">Solution Explanation (Optional)</span>
                <input
                  type="text"
                  placeholder="Shown to students only after submission and result release..."
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={savingQ || !builderExamId || selectedExamForBuilder?.status === 'approved'}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingQ ? 'Saving...' : editingQId ? 'Update Question' : 'Save Question to Exam'}</span>
              </Button>
            </form>
          </Card>

          {/* Existing Questions List */}
          <Card className="divide-y divide-[var(--border)]">
            <div className="p-5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[var(--text)]">
                Uploaded CBT Questions ({builderQuestions.length})
              </h3>
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                Total Question Weight:{' '}
                {builderQuestions.reduce((acc, q) => acc + q.marks, 0)} marks
              </span>
            </div>

            {builderQuestions.length === 0 ? (
              <p className="p-6 text-sm text-[var(--text-muted)]">
                No questions uploaded for this exam yet. Use the builder above to add questions with 2–8 options.
              </p>
            ) : (
              builderQuestions.map((q, index) => (
                <div key={q.id} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="font-mono font-semibold text-[var(--text)] tabular-nums">
                          Q{index + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.subjectName}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {q.questionType === 'multiple_choice' ? 'Multi-Select' : 'Single Choice'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[var(--success)] tabular-nums">+{q.marks}</span>
                        {q.negativeMarks > 0 && (
                          <span className="font-mono text-[var(--danger)] tabular-nums">
                            -{q.negativeMarks}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-[var(--text)]">{q.questionText}</p>
                    </div>

                    {selectedExamForBuilder?.status !== 'approved' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleLoadQuestionForEdit(q)}
                        >
                          Edit
                        </Button>
                        {confirmDeleteQId === q.id ? (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={busyId === q.id}
                              onClick={() => void handleDeleteQuestion(q.id)}
                            >
                              Confirm
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirmDeleteQId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Delete question ${index + 1}`}
                            onClick={() => setConfirmDeleteQId(q.id)}
                            className="p-2 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {q.options.map((opt) => {
                      const isCorrect = q.correctOptionIds.includes(opt.id);
                      return (
                        <div
                          key={opt.id}
                          className={`rounded-lg border px-3 py-1.5 ${
                            isCorrect
                              ? 'border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success)] font-semibold'
                              : 'border-[var(--border)] text-[var(--text-muted)]'
                          }`}
                        >
                          <span className="font-mono mr-2">{opt.label}.</span>
                          <span>{opt.text}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: BATCH EXAM TEMPLATES */}
      {builderTab === 'templates' && (
        <div className="space-y-6">
          <Card className="p-6">
            <form onSubmit={handleSaveTemplate} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--text)]">
                    {editingTplId ? 'Edit Batch Exam Template' : 'Create Reusable Batch Exam Template'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Set standard duration, marking scheme, and instructions per batch so new exams inherit defaults automatically.
                  </p>
                </div>
                {editingTplId && (
                  <button
                    type="button"
                    onClick={resetTemplateForm}
                    className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[var(--text)]">Batch</span>
                  <select
                    required
                    value={tplBatchId}
                    onChange={(e) => {
                      setTplBatchId(e.target.value);
                      setTplSubjectId('');
                    }}
                    className={INPUT_CLASS}
                  >
                    {batches.map((b) => (
                      <option key={b.batchId} value={b.batchId}>
                        {b.batchName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[var(--text)]">Template Name</span>
                  <input
                    required
                    minLength={3}
                    placeholder="e.g. JEE Main Pattern (+4 / -1)"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[var(--text)]">Subject Scope</span>
                  <select
                    value={tplSubjectId}
                    onChange={(e) => setTplSubjectId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">All Batch Subjects</option>
                    {templatesForTplBatch.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[var(--text)]">Default Exam Mode</span>
                  <select
                    value={tplExamType}
                    onChange={(e) => setTplExamType(e.target.value as ExamType)}
                    className={INPUT_CLASS}
                  >
                    <option value="online">Online CBT</option>
                    <option value="offline">Offline Classroom Exam</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[var(--text)]">Default Duration (min)</span>
                  <input
                    type="number"
                    required
                    min={5}
                    max={600}
                    value={tplDuration}
                    onChange={(e) => setTplDuration(e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[var(--text)]">+ Marks / Q</span>
                    <input
                      type="number"
                      step="0.25"
                      min={0.25}
                      max={100}
                      required
                      value={tplMarksPerQ}
                      onChange={(e) => setTplMarksPerQ(e.target.value)}
                      className={`${INPUT_CLASS} font-mono tabular-nums`}
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[var(--text)]">- Negative / Q</span>
                    <input
                      type="number"
                      step="0.25"
                      min={0}
                      max={100}
                      required
                      value={tplNegativeMarks}
                      onChange={(e) => setTplNegativeMarks(e.target.value)}
                      className={`${INPUT_CLASS} font-mono tabular-nums`}
                    />
                  </label>
                </div>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-[var(--text)]">Default Candidate Instructions</span>
                <textarea
                  rows={2}
                  value={tplInstructions}
                  onChange={(e) => setTplInstructions(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplIsDefault}
                    onChange={(e) => setTplIsDefault(e.target.checked)}
                    className="rounded accent-[var(--sun-500)]"
                  />
                  <span>Set as default template for this batch</span>
                </label>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={savingTpl || batches.length === 0}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{savingTpl ? 'Saving...' : editingTplId ? 'Update Template' : 'Save Batch Template'}</span>
                </Button>
              </div>
            </form>
          </Card>

          <Card className="divide-y divide-[var(--border)]">
            {templates.length === 0 ? (
              <p className="p-6 text-sm text-[var(--text-muted)]">
                No batch templates saved yet. Create one above so your batch exams inherit consistent timing and marking schemes.
              </p>
            ) : (
              templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <p className="font-display text-sm font-bold text-[var(--text)]">{tpl.name}</p>
                      {tpl.isDefault && (
                        <Badge tone="sun">Batch Default</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span>{tpl.batchName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{tpl.subjectName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{tpl.defaultDurationMinutes} min</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        +{tpl.defaultMarksPerQuestion} / -{tpl.defaultNegativeMarks}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleEditTemplate(tpl)}
                    >
                      Edit
                    </Button>
                    {confirmDeleteTplId === tpl.id ? (
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={busyId === tpl.id}
                          onClick={() => void handleDeleteTemplate(tpl.id)}
                        >
                          Confirm
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmDeleteTplId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete template ${tpl.name}`}
                        onClick={() => setConfirmDeleteTplId(tpl.id)}
                        className="p-2 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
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
