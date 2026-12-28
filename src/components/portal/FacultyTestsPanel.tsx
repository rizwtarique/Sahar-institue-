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
  ExamRecord,
  ExamStatus,
  ExamTemplateRecord,
  ExamType,
  FacultyExamQuestion,
  FacultyExamsWorkspace,
  FacultyMarksWorkspace,
  QuestionType,
} from '../../lib/portalTypes';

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
      return 'text-[#15803D] font-semibold';
    case 'returned':
      return 'text-[#B42318] font-semibold';
    case 'submitted_for_approval':
    case 'scheduled':
      return 'text-[#B45309] font-semibold';
    default:
      return 'text-[#6B6675] font-medium';
  }
}

function defaultOptions(count: number = 4): ExamOption[] {
  return Array.from({ length: count }, (_, idx) => {
    const letter = String.fromCharCode(65 + idx);
    return { id: `opt-${idx + 1}`, label: letter, text: '' };
  });
}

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
          <div className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
          <div className="h-64 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
        </div>
      );
    }

    const activeExam =
      marksData?.examinations.find((e) => e.id === marksData.selectedExamId) || null;
    const isLocked = activeExam?.status === 'approved';

    return (
      <div className="space-y-6">
        {marksData?.migrationPending && (
          <div className="rounded-xl border border-[#E8E3EF] bg-white px-4 py-3 text-xs text-[#6B6675]">
            Examination and marks tables await activation (`0012_examinations_cbt.sql`) by Admin.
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
            className="rounded-xl border border-[#15803D]/30 bg-[#15803D]/5 px-4 py-3 text-sm text-[#15803D] flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-[#171321] flex items-center gap-2">
              <span>Select Examination:</span>
              <select
                value={marksData?.selectedExamId || ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedExamIdForMarks(nextId);
                  void loadMarksWorkspace(nextId);
                }}
                className="px-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-medium text-[#171321] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/30"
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
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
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
              <button
                type="button"
                onClick={() => onNavigate('/faculty/tests')}
                className="px-3.5 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Manage Tests &amp; Questions
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadMarksWorkspace(marksData?.selectedExamId || undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingMarks ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {activeExam && (marksData?.cbtAttempts || []).length > 0 && (
          <section className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#171321]">
              Online CBT Attempt Scores
            </h2>
            <div className="overflow-x-auto border-t border-[#E8E3EF]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                    <th className="py-2.5 pr-4 font-medium">Student</th>
                    <th className="py-2.5 px-4 font-medium">Reg ID</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Score</th>
                    <th className="py-2.5 pl-4 font-medium text-right">C / W / Blank</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E3EF]">
                  {(marksData?.cbtAttempts || []).map((att) => (
                    <tr key={att.id}>
                      <td className="py-2.5 pr-4 font-semibold text-[#171321]">
                        {att.studentName || 'Student'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-[#6B6675] tabular-nums">
                        {att.admissionNumber || '—'}
                      </td>
                      <td className="py-2.5 px-4 capitalize text-xs text-[#15803D] font-semibold">
                        {att.status.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#171321] tabular-nums">
                        {att.autoScore}
                      </td>
                      <td className="py-2.5 pl-4 text-right font-mono text-xs text-[#6B6675] tabular-nums">
                        {att.correctCount} / {att.wrongCount} / {att.unansweredCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#171321]">
                Subject-Wise Marks Entry
              </h2>
              <p className="text-xs text-[#6B6675] mt-0.5">
                Faculty can save drafts and submit marks for Admin review. Only Admin can approve and finalize official results.
              </p>
            </div>
            {isLocked && (
              <span className="text-xs font-semibold text-[#15803D]">
                Approved &amp; Locked by Admin
              </span>
            )}
          </div>

          {!activeExam ? (
            <p className="py-6 text-sm text-[#6B6675]">
              Create an online or offline examination first to enter or review student marks.
            </p>
          ) : (marksData?.marks || []).length === 0 ? (
            <p className="py-6 text-sm text-[#6B6675]">
              No active enrolled students found in this examination&apos;s batch.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto border-t border-[#E8E3EF]">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                      <th className="py-3 pr-4 font-medium">Student</th>
                      <th className="py-3 px-4 font-medium">Reg ID</th>
                      <th className="py-3 px-4 font-medium">Subject</th>
                      <th className="py-3 px-4 font-medium">Obtained / Max</th>
                      <th className="py-3 px-4 font-medium">Remarks</th>
                      <th className="py-3 pl-4 font-medium">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E3EF]">
                    {(marksData?.marks || []).map((row) => {
                      const key = `${row.examSubjectId}:${row.studentId}`;
                      const draft = markDrafts[key] || { marks: '', remarks: '' };
                      return (
                        <tr key={key}>
                          <td className="py-3 pr-4 font-semibold text-[#171321] whitespace-nowrap">
                            {row.studentName}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#6B6675] tabular-nums whitespace-nowrap">
                            {row.admissionNumber}
                          </td>
                          <td className="py-3 px-4 text-[#171321] whitespace-nowrap">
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
                                className="w-24 px-2.5 py-1.5 rounded-lg border border-[#E8E3EF] font-mono text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-[#5420B8]/30 disabled:bg-[#FAF8FE]"
                              />
                              <span className="font-mono text-xs text-[#6B6675] tabular-nums">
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
                              className="w-44 px-2.5 py-1.5 rounded-lg border border-[#E8E3EF] text-xs focus:outline-none focus:ring-2 focus:ring-[#5420B8]/30 disabled:bg-[#FAF8FE]"
                            />
                          </td>
                          <td className="py-3 pl-4 text-xs capitalize whitespace-nowrap text-[#6B6675]">
                            {row.status}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {!isLocked && (
                <div className="pt-3 flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={savingMarks}
                    onClick={() => void handleSaveMarks(false)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:bg-[#FAF8FE] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save Draft Marks</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingMarks}
                    onClick={() => void handleSaveMarks(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{savingMarks ? 'Submitting...' : 'Submit for Admin Approval'}</span>
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    );
  }

  /* =========================== TESTS, QUESTION BUILDER & TEMPLATES MODE =========================== */
  if (loadingTests && !testsData) {
    return (
      <div className="space-y-4" aria-label="Loading tests and question builder">
        <div className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
        <div className="h-64 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {testsData?.migrationPending && (
        <div className="rounded-xl border border-[#E8E3EF] bg-white px-4 py-3 text-xs text-[#6B6675]">
          Examinations and CBT tables (`0012_examinations_cbt.sql`) await database activation by Admin.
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
          className="rounded-xl border border-[#15803D]/30 bg-[#15803D]/5 px-4 py-3 text-sm text-[#15803D] flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Test builder sections"
          className="inline-flex items-center gap-1 p-1 bg-white border border-[#E8E3EF] rounded-lg overflow-x-auto max-w-full"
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
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                builderTab === id
                  ? 'bg-[#F7F3FF] text-[#5420B8]'
                  : 'text-[#6B6675] hover:text-[#171321]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadTestsWorkspace()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] hover:border-[#5420B8]/40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingTests ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {/* TAB 1: EXAMINATIONS & CBT */}
      {builderTab === 'exams' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateExam}
            className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-bold text-[#171321]">
                Create Online CBT or Offline Examination
              </h2>
              <p className="text-xs text-[#6B6675] mt-0.5">
                Configure timing, marks scheme, and subject breakdown—or pre-fill from a batch template.
              </p>
            </div>

            {batches.length === 0 ? (
              <p className="text-sm text-[#6B6675]">
                No batches assigned to your faculty profile yet. Contact Admin for batch assignment.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[#171321]">Batch</span>
                    <select
                      required
                      value={examBatchId}
                      onChange={(e) => handleBatchSelectionChange(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
                    >
                      {batches.map((b) => (
                        <option key={b.batchId} value={b.batchId}>
                          {b.batchName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[#171321]">Apply Batch Template</span>
                    <select
                      value={examTemplateId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setExamTemplateId(val);
                        const tpl = templates.find((t) => t.id === val);
                        if (tpl) applyTemplateToExamForm(tpl);
                      }}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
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
                    <span className="font-medium text-[#171321]">Mode</span>
                    <select
                      value={examType}
                      onChange={(e) => setExamType(e.target.value as ExamType)}
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
                    >
                      <option value="online">Online CBT</option>
                      <option value="offline">Offline Classroom Exam</option>
                    </select>
                  </label>

                  <label className="md:col-span-2 space-y-1 text-xs">
                    <span className="font-medium text-[#171321]">Examination Title</span>
                    <input
                      required
                      minLength={3}
                      placeholder="e.g. JEE Main Part Test 04 — Mechanics & Thermodynamics"
                      value={examTitle}
                      onChange={(e) => setExamTitle(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm text-[#171321]"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[#171321]">Exam Date</span>
                    <input
                      type="date"
                      required
                      value={examDate}
                      onChange={(e) => setExamDate(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[#171321]">Duration (Minutes)</span>
                    <input
                      type="number"
                      required
                      min={5}
                      max={600}
                      value={examDuration}
                      onChange={(e) => setExamDuration(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[#171321]">Total Marks</span>
                    <input
                      type="number"
                      required
                      min={1}
                      max={5000}
                      value={examTotalMarks}
                      onChange={(e) => setExamTotalMarks(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[#171321]">Passing Marks</span>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      value={examPassingMarks}
                      onChange={(e) => setExamPassingMarks(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </label>
                </div>

                {/* Subjects Selection */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#171321]">
                    Included Subjects &amp; Subject Maximum Marks
                  </p>
                  {selectedExamBatchSubjects.length === 0 ? (
                    <p className="text-xs text-[#6B6675]">
                      No subjects assigned for this batch yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {selectedExamBatchSubjects.map((sub) => {
                        const cfg = examSubjectMarks[sub.id] || { selected: false, maxMarks: '100' };
                        return (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[#E8E3EF] px-3 py-2"
                          >
                            <label className="flex items-center gap-2 text-xs font-medium text-[#171321] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cfg.selected}
                                onChange={(e) =>
                                  setExamSubjectMarks((prev) => ({
                                    ...prev,
                                    [sub.id]: { ...cfg, selected: e.target.checked },
                                  }))
                                }
                                className="rounded accent-[#5420B8]"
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
                              className="w-20 rounded border border-[#E8E3EF] px-2 py-1 text-xs font-mono tabular-nums disabled:opacity-50"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-[#171321]">Initial Publish State</span>
                    <select
                      value={examStatus}
                      onChange={(e) =>
                        setExamStatus(e.target.value as 'draft' | 'scheduled' | 'live')
                      }
                      className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
                    >
                      <option value="draft">Draft (hidden from students)</option>
                      <option value="scheduled">Scheduled (visible, locked until live)</option>
                      <option value="live">Live for CBT (students can start immediately)</option>
                    </select>
                  </label>

                  <label className="flex items-center gap-2.5 text-xs font-medium text-[#171321] pt-5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={examShowImmediate}
                      onChange={(e) => setExamShowImmediate(e.target.checked)}
                      className="rounded accent-[#5420B8]"
                    />
                    <span>Release CBT score &amp; solution breakdown immediately on submit</span>
                  </label>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-[#171321]">Candidate Instructions</span>
                  <textarea
                    rows={2}
                    placeholder="Instructions displayed on the CBT start screen..."
                    value={examInstructions}
                    onChange={(e) => setExamInstructions(e.target.value)}
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm text-[#171321]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={savingExam}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{savingExam ? 'Creating...' : 'Create Examination'}</span>
                </button>
              </>
            )}
          </form>

          {/* Examinations List */}
          <section className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
            {examinations.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6B6675]">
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
                      <h3 className="font-display text-sm font-bold text-[#171321]">{ex.title}</h3>
                      <span className={`text-xs ${getStatusTextClass(ex.status)}`}>
                        {STATUS_LABELS[ex.status]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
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
                      <button
                        type="button"
                        onClick={() => {
                          setBuilderExamId(ex.id);
                          setBuilderTab('questions');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Manage Questions ({ex.questionCount})
                      </button>
                    )}

                    {ex.status !== 'approved' && (
                      <select
                        aria-label={`Change status for ${ex.title}`}
                        disabled={busyId === ex.id}
                        value={ex.status}
                        onChange={(e) =>
                          void handleExamStatusUpdate(ex.id, e.target.value as ExamStatus)
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs font-medium text-[#171321]"
                      >
                        <option value="draft">Draft</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="live">Live for CBT</option>
                        <option value="completed">Completed</option>
                        <option value="submitted_for_approval">Submit to Admin</option>
                      </select>
                    )}

                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('/faculty/results')}
                        className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] hover:bg-[#FAF8FE] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Marks &amp; Scores
                      </button>
                    )}

                    {ex.status !== 'approved' &&
                      (confirmDeleteExamId === ex.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyId === ex.id}
                            onClick={() => void handleDeleteExam(ex.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#B42318] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteExamId(null)}
                            className="px-2 py-1.5 text-xs text-[#6B6675] hover:text-[#171321] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete examination ${ex.title}`}
                          onClick={() => setConfirmDeleteExamId(ex.id)}
                          className="p-2 rounded-lg border border-[#E8E3EF] text-[#6B6675] hover:text-[#B42318] hover:border-[#B42318]/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ))}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB 2: CUSTOM QUESTION & OPTIONS BUILDER */}
      {builderTab === 'questions' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#E8E3EF] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
            <label className="text-xs font-semibold text-[#171321] flex items-center gap-2">
              <span>Target CBT Exam:</span>
              <select
                value={builderExamId}
                onChange={(e) => {
                  setBuilderExamId(e.target.value);
                  resetQuestionForm();
                }}
                className="px-3 py-2 rounded-lg border border-[#E8E3EF] bg-white text-xs font-medium text-[#171321]"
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

            <button
              type="button"
              onClick={() => setShowBulkPaste((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showBulkPaste ? 'Hide Bulk JSON Upload' : 'Bulk Upload JSON'}</span>
            </button>
          </div>

          {showBulkPaste && (
            <form
              onSubmit={handleBulkJsonUpload}
              className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#171321]">
                    Bulk Upload Questions (JSON Array)
                  </h3>
                  <p className="text-xs text-[#6B6675]">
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
                  className="text-xs font-semibold text-[#5420B8] hover:underline cursor-pointer"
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
                className="w-full rounded-lg border border-[#E8E3EF] p-3 font-mono text-xs text-[#171321]"
              />
              <button
                type="submit"
                disabled={savingBulk || !builderExamId}
                className="px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savingBulk ? 'Uploading...' : 'Upload All Questions'}
              </button>
            </form>
          )}

          <form
            onSubmit={handleSaveQuestion}
            className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#171321]">
                {editingQId ? 'Edit Question' : 'Add Custom Question & Options'}
              </h2>
              {editingQId && (
                <button
                  type="button"
                  onClick={resetQuestionForm}
                  className="text-xs font-semibold text-[#6B6675] hover:text-[#171321] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#171321]">Answer Mode</span>
                <select
                  value={qType}
                  onChange={(e) => {
                    const nextType = e.target.value as QuestionType;
                    setQType(nextType);
                    if (nextType === 'single_choice' && qCorrectIds.length > 1) {
                      setQCorrectIds([qCorrectIds[0]]);
                    }
                  }}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
                >
                  <option value="single_choice">Single Correct Choice</option>
                  <option value="multiple_choice">Multiple Correct Choices</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#171321]">Subject Tag</span>
                <select
                  value={qSubjectId}
                  onChange={(e) => setQSubjectId(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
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
                <span className="font-medium text-[#171321]">Positive Marks (+)</span>
                <input
                  type="number"
                  step="0.25"
                  min={0.25}
                  max={100}
                  required
                  value={qMarks}
                  onChange={(e) => setQMarks(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#171321]">Negative Marks (-)</span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={100}
                  required
                  value={qNegativeMarks}
                  onChange={(e) => setQNegativeMarks(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[#171321]">Question Prompt</span>
              <textarea
                rows={3}
                required
                minLength={3}
                placeholder="Type the complete question prompt..."
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm text-[#171321]"
              />
            </label>

            {/* Flexible Options Builder (2 to 8 options) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#171321]">
                  Options ({qOptions.length} of 8 max) — select the correct option
                  {qType === 'multiple_choice' ? '(s)' : ''}
                </p>
                {qOptions.length < 8 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Add Option</span>
                  </button>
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
                        className="accent-[#5420B8] shrink-0 cursor-pointer"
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
                        className="w-12 rounded-lg border border-[#E8E3EF] px-2 py-2 text-center font-mono text-xs font-semibold"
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
                        className="flex-1 rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm text-[#171321]"
                      />
                      {qOptions.length > 2 && (
                        <button
                          type="button"
                          aria-label={`Remove option ${opt.label}`}
                          onClick={() => handleRemoveOption(opt.id)}
                          className="p-2 rounded-lg border border-[#E8E3EF] text-[#6B6675] hover:text-[#B42318] cursor-pointer"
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
              <span className="font-medium text-[#171321]">Solution Explanation (Optional)</span>
              <input
                type="text"
                placeholder="Shown to students only after submission and result release..."
                value={qExplanation}
                onChange={(e) => setQExplanation(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm text-[#171321]"
              />
            </label>

            <button
              type="submit"
              disabled={savingQ || !builderExamId || selectedExamForBuilder?.status === 'approved'}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{savingQ ? 'Saving...' : editingQId ? 'Update Question' : 'Save Question to Exam'}</span>
            </button>
          </form>

          {/* Existing Questions List */}
          <section className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
            <div className="p-5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#171321]">
                Uploaded CBT Questions ({builderQuestions.length})
              </h3>
              <span className="font-mono text-xs text-[#6B6675] tabular-nums">
                Total Question Weight:{' '}
                {builderQuestions.reduce((acc, q) => acc + q.marks, 0)} marks
              </span>
            </div>

            {builderQuestions.length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">
                No questions uploaded for this exam yet. Use the builder above to add questions with 2–8 options.
              </p>
            ) : (
              builderQuestions.map((q, index) => (
                <div key={q.id} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
                        <span className="font-mono font-semibold text-[#171321] tabular-nums">
                          Q{index + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.subjectName}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {q.questionType === 'multiple_choice' ? 'Multi-Select' : 'Single Choice'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#15803D] tabular-nums">+{q.marks}</span>
                        {q.negativeMarks > 0 && (
                          <span className="font-mono text-[#B42318] tabular-nums">
                            -{q.negativeMarks}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-[#171321]">{q.questionText}</p>
                    </div>

                    {selectedExamForBuilder?.status !== 'approved' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadQuestionForEdit(q)}
                          className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
                        >
                          Edit
                        </button>
                        {confirmDeleteQId === q.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyId === q.id}
                              onClick={() => void handleDeleteQuestion(q.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#B42318] text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteQId(null)}
                              className="px-2 py-1.5 text-xs text-[#6B6675] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Delete question ${index + 1}`}
                            onClick={() => setConfirmDeleteQId(q.id)}
                            className="p-2 rounded-lg border border-[#E8E3EF] text-[#6B6675] hover:text-[#B42318] cursor-pointer"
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
                              ? 'border-[#15803D]/40 bg-[#15803D]/5 text-[#15803D] font-semibold'
                              : 'border-[#E8E3EF] text-[#6B6675]'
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
          </section>
        </div>
      )}

      {/* TAB 3: BATCH EXAM TEMPLATES */}
      {builderTab === 'templates' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveTemplate}
            className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#171321]">
                  {editingTplId ? 'Edit Batch Exam Template' : 'Create Reusable Batch Exam Template'}
                </h2>
                <p className="text-xs text-[#6B6675] mt-0.5">
                  Set standard duration, marking scheme, and instructions per batch so new exams inherit defaults automatically.
                </p>
              </div>
              {editingTplId && (
                <button
                  type="button"
                  onClick={resetTemplateForm}
                  className="text-xs font-semibold text-[#6B6675] hover:text-[#171321] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#171321]">Batch</span>
                <select
                  required
                  value={tplBatchId}
                  onChange={(e) => {
                    setTplBatchId(e.target.value);
                    setTplSubjectId('');
                  }}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
                >
                  {batches.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      {b.batchName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#171321]">Template Name</span>
                <input
                  required
                  minLength={3}
                  placeholder="e.g. JEE Main Pattern (+4 / -1)"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm text-[#171321]"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#171321]">Subject Scope</span>
                <select
                  value={tplSubjectId}
                  onChange={(e) => setTplSubjectId(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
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
                <span className="font-medium text-[#171321]">Default Exam Mode</span>
                <select
                  value={tplExamType}
                  onChange={(e) => setTplExamType(e.target.value as ExamType)}
                  className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3 py-2 text-sm text-[#171321]"
                >
                  <option value="online">Online CBT</option>
                  <option value="offline">Offline Classroom Exam</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-[#171321]">Default Duration (min)</span>
                <input
                  type="number"
                  required
                  min={5}
                  max={600}
                  value={tplDuration}
                  onChange={(e) => setTplDuration(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[#171321]">+ Marks / Q</span>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    max={100}
                    required
                    value={tplMarksPerQ}
                    onChange={(e) => setTplMarksPerQ(e.target.value)}
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-[#171321]">- Negative / Q</span>
                  <input
                    type="number"
                    step="0.25"
                    min={0}
                    max={100}
                    required
                    value={tplNegativeMarks}
                    onChange={(e) => setTplNegativeMarks(e.target.value)}
                    className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </label>
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[#171321]">Default Candidate Instructions</span>
              <textarea
                rows={2}
                value={tplInstructions}
                onChange={(e) => setTplInstructions(e.target.value)}
                className="w-full rounded-lg border border-[#E8E3EF] px-3 py-2 text-sm text-[#171321]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-medium text-[#171321] cursor-pointer">
                <input
                  type="checkbox"
                  checked={tplIsDefault}
                  onChange={(e) => setTplIsDefault(e.target.checked)}
                  className="rounded accent-[#5420B8]"
                />
                <span>Set as default template for this batch</span>
              </label>

              <button
                type="submit"
                disabled={savingTpl || batches.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingTpl ? 'Saving...' : editingTplId ? 'Update Template' : 'Save Batch Template'}</span>
              </button>
            </div>
          </form>

          <section className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
            {templates.length === 0 ? (
              <p className="p-6 text-sm text-[#6B6675]">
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
                      <p className="font-display text-sm font-bold text-[#171321]">{tpl.name}</p>
                      {tpl.isDefault && (
                        <span className="text-xs font-semibold text-[#5420B8]">Batch Default</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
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
                    <button
                      type="button"
                      onClick={() => handleEditTemplate(tpl)}
                      className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] cursor-pointer"
                    >
                      Edit
                    </button>
                    {confirmDeleteTplId === tpl.id ? (
                      <div className="inline-flex items-center gap-1">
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
                        aria-label={`Delete template ${tpl.name}`}
                        onClick={() => setConfirmDeleteTplId(tpl.id)}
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
    </div>
  );
}
