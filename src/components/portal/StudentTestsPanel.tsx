import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
  Send,
} from 'lucide-react';
import { portalApi } from '../../lib/portalApi';
import type {
  StudentCbtSessionPayload,
  StudentExamReviewPayload,
  StudentResultsWorkspace,
  StudentTestsWorkspace,
} from '../../lib/portalTypes';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
  Table,
  ToastBanner,
} from '../ui/DawnUI';

interface StudentTestsPanelProps {
  mode: 'tests' | 'results';
  token: string | null;
  onAuthError: (err: unknown, fallback: string) => void;
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function StudentTestsPanel({
  mode,
  token,
  onAuthError,
}: StudentTestsPanelProps) {
  const [testsData, setTestsData] = useState<StudentTestsWorkspace | null>(null);
  const [resultsData, setResultsData] = useState<StudentResultsWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // Tests List Filter
  const [typeFilter, setTypeFilter] = useState<'all' | 'online' | 'offline'>('all');

  // Active CBT Runner State
  const [cbtSession, setCbtSession] = useState<StudentCbtSessionPayload | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answerMap, setAnswerMap] = useState<
    Record<string, { selectedOptionIds: string[]; isMarkedForReview: boolean }>
  >({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submittingTest, setSubmittingTest] = useState(false);
  const [startingExamId, setStartingExamId] = useState<string | null>(null);

  // Post-Submit / Review State
  const [reviewPayload, setReviewPayload] = useState<StudentExamReviewPayload | null>(null);
  const autoSubmittedRef = useRef(false);
  const expiresAnchorMsRef = useRef<number>(0);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      if (mode === 'tests') {
        const res = await portalApi.student.getTests(token);
        setTestsData(res);
      } else {
        const res = await portalApi.student.getResults(token);
        setResultsData(res);
      }
    } catch (err) {
      onAuthError(err, mode === 'tests' ? 'Unable to load tests.' : 'Unable to load results.');
    } finally {
      setLoading(false);
    }
  }, [mode, token, onAuthError]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleSubmitCbt = useCallback(
    async (examId: string) => {
      setSubmittingTest(true);
      setErrorMessage('');
      try {
        const review = await portalApi.student.submitTest(token, examId);
        setCbtSession(null);
        setConfirmSubmitOpen(false);
        setReviewPayload(review);
        setStatusMessage('Online CBT attempt submitted and graded.');
        await loadWorkspace();
      } catch (err) {
        setErrorMessage((err as Error).message || 'Unable to submit CBT attempt.');
      } finally {
        setSubmittingTest(false);
      }
    },
    [token, loadWorkspace],
  );

  // Server-anchored live countdown timer while CBT session is open
  useEffect(() => {
    if (!cbtSession) return;
    autoSubmittedRef.current = false;
    const syncTick = () => {
      const next = Math.max(0, Math.ceil((expiresAnchorMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(next);
      if (next <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void handleSubmitCbt(cbtSession.exam.id);
      }
    };
    const timer = window.setInterval(syncTick, 500);
    return () => window.clearInterval(timer);
  }, [cbtSession, handleSubmitCbt]);

  const handleStartOrResume = async (examId: string) => {
    setStartingExamId(examId);
    setErrorMessage('');
    setStatusMessage('');
    setReviewPayload(null);
    try {
      const session = await portalApi.student.startTest(token, examId);
      const nextMap: Record<string, { selectedOptionIds: string[]; isMarkedForReview: boolean }> = {};
      for (const a of session.answers) {
        nextMap[a.questionId] = {
          selectedOptionIds: a.selectedOptionIds,
          isMarkedForReview: a.isMarkedForReview,
        };
      }
      setAnswerMap(nextMap);
      setCurrentIdx(0);
      expiresAnchorMsRef.current = Date.now() + session.remainingSeconds * 1000;
      setRemainingSeconds(session.remainingSeconds);
      setConfirmSubmitOpen(false);
      setCbtSession(session);
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to start online test.');
    } finally {
      setStartingExamId(null);
    }
  };

  const handleOpenReview = async (examId: string) => {
    setErrorMessage('');
    setStartingExamId(examId);
    try {
      const rev = await portalApi.student.getTestReview(token, examId);
      setReviewPayload(rev);
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to open test review.');
    } finally {
      setStartingExamId(null);
    }
  };

  const persistAnswer = async (
    questionId: string,
    selectedOptionIds: string[],
    isMarkedForReview: boolean,
  ) => {
    if (!cbtSession) return;
    setAnswerMap((prev) => ({
      ...prev,
      [questionId]: { selectedOptionIds, isMarkedForReview },
    }));
    setSavingAnswer(true);
    try {
      const res = await portalApi.student.saveTestAnswer(token, cbtSession.exam.id, {
        questionId,
        selectedOptionIds,
        isMarkedForReview,
      });
      expiresAnchorMsRef.current = Date.now() + res.remainingSeconds * 1000;
      setRemainingSeconds(res.remainingSeconds);
    } catch (err) {
      const e = err as Error & { expired?: boolean };
      setErrorMessage(e.message || 'Unable to autosave answer.');
      if (e.expired) {
        await handleSubmitCbt(cbtSession.exam.id);
      }
    } finally {
      setSavingAnswer(false);
    }
  };

  const filteredExams = useMemo(() => {
    const items = testsData?.exams || [];
    if (typeFilter === 'all') return items;
    return items.filter((e) => e.examType === typeFilter);
  }, [testsData?.exams, typeFilter]);

  /* =========================== RESULTS MODE =========================== */
  if (mode === 'results') {
    if (loading && !resultsData) {
      return (
        <div className="space-y-4" aria-label="Loading examination results">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      );
    }

    return (
      <div className="space-y-6">
        {resultsData?.migrationPending && (
          <Card className="px-4 py-3 text-xs text-[var(--text-muted)]">
            Examination results will appear once the examinations tables are activated by Admin.
          </Card>
        )}

        {errorMessage && <ErrorState message={errorMessage} />}

        {reviewPayload ? (
          <Card className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--text)]">
                  {reviewPayload.exam.title} — Score &amp; Answer Breakdown
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                  <span className="font-mono font-semibold text-[var(--accent-text)] tabular-nums">
                    Score: {reviewPayload.attempt.autoScore} / {reviewPayload.exam.totalMarks}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[var(--success)]">
                    Correct {reviewPayload.attempt.correctCount}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[var(--danger)]">
                    Wrong {reviewPayload.attempt.wrongCount}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Blank {reviewPayload.attempt.unansweredCount}
                  </span>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setReviewPayload(null)}>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Results</span>
              </Button>
            </div>

            {!reviewPayload.resultsReleased ? (
              <p className="text-sm text-[var(--text-muted)]">
                Your test is submitted. Detailed answer keys will be visible once faculty/admin releases solutions.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {reviewPayload.reviewItems.map((item) => (
                  <div key={item.questionId} className="py-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-[var(--text)] tabular-nums">
                        Q{item.questionOrder} · {item.subjectName}
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          item.isCorrect
                            ? 'text-[var(--success)]'
                            : item.selectedOptionIds.length === 0
                              ? 'text-[var(--text-muted)]'
                              : 'text-[var(--danger)]'
                        }`}
                      >
                        {item.marksAwarded > 0 ? `+${item.marksAwarded}` : item.marksAwarded} /{' '}
                        {item.maxMarks}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--text)] font-medium">{item.questionText}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                      {item.options.map((opt) => {
                        const isCorrect = item.correctOptionIds.includes(opt.id);
                        const isSelected = item.selectedOptionIds.includes(opt.id);
                        return (
                          <div
                            key={opt.id}
                            className={`rounded-lg border px-3 py-1.5 ${
                              isCorrect
                                ? 'border-[var(--success)]/50 bg-[var(--success)]/10 text-[var(--success)] font-semibold'
                                : isSelected
                                  ? 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger)]'
                                  : 'border-[var(--border)] text-[var(--text-muted)]'
                            }`}
                          >
                            <span className="font-mono mr-2">{opt.label}.</span>
                            <span>{opt.text}</span>
                            {isSelected && <span className="ml-2 text-[11px]">(Your answer)</span>}
                          </div>
                        );
                      })}
                    </div>
                    {item.explanation && (
                      <p className="text-xs text-[var(--text-muted)]">Explanation: {item.explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        ) : (
          <>
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-[var(--text)]">
                  Online CBT Attempt History
                </h2>
                <Button variant="outline" size="sm" onClick={() => void loadWorkspace()}>
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Refresh</span>
                </Button>
              </div>

              {(resultsData?.cbtResults || []).length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  No completed CBT tests recorded yet.
                </p>
              ) : (
                <Table>
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                      <th className="py-3 px-4 font-medium">Test Title</th>
                      <th className="py-3 px-4 font-medium">Batch</th>
                      <th className="py-3 px-4 font-medium">Date</th>
                      <th className="py-3 px-4 font-medium text-right">Score</th>
                      <th className="py-3 px-4 font-medium text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {(resultsData?.cbtResults || []).map((row) => (
                      <tr key={row.examId} className="hover:bg-[var(--surface-raised)]/50 transition-colors">
                        <td className="py-3 px-4 font-semibold text-[var(--text)]">{row.examTitle}</td>
                        <td className="py-3 px-4 text-[var(--text-muted)]">{row.batchName}</td>
                        <td className="py-3 px-4 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                          {row.examDate}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[var(--text)] tabular-nums">
                          {row.attempt.autoScore} / {row.totalMarks}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleOpenReview(row.examId)}
                            className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                          >
                            View Breakdown
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>

            <Card className="p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                Subject-Wise Examination Marks
              </h2>
              {(resultsData?.subjectMarks || []).length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  Approved offline exam marks and synced CBT subject scores will appear here.
                </p>
              ) : (
                <Table>
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
                      <th className="py-3 px-4 font-medium">Examination</th>
                      <th className="py-3 px-4 font-medium">Subject</th>
                      <th className="py-3 px-4 font-medium">Date</th>
                      <th className="py-3 px-4 font-medium text-right">Marks</th>
                      <th className="py-3 px-4 font-medium">Approval Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {(resultsData?.subjectMarks || []).map((m, idx) => (
                      <tr key={m.id || `${m.examinationId}-${m.subjectId}-${idx}`} className="hover:bg-[var(--surface-raised)]/50 transition-colors">
                        <td className="py-3 px-4 font-semibold text-[var(--text)]">{m.examTitle}</td>
                        <td className="py-3 px-4 text-[var(--text)]">{m.subjectName}</td>
                        <td className="py-3 px-4 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                          {m.examDate}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[var(--text)] tabular-nums">
                          {m.obtainedMarks ?? '—'} / {m.maxMarks}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            tone={m.status === 'approved' ? 'success' : 'warning'}
                            icon={
                              m.status === 'approved' ? (
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Clock className="h-3 w-3" aria-hidden="true" />
                              )
                            }
                          >
                            {m.status === 'approved' ? 'Approved' : 'Pending Admin Review'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </>
        )}
      </div>
    );
  }

  /* =========================== ACTIVE CBT RUNNER VIEW =========================== */
  if (cbtSession) {
    const questions = cbtSession.questions;
    const activeQ = questions[currentIdx] || questions[0];
    const currentAns = activeQ
      ? answerMap[activeQ.id] || { selectedOptionIds: [], isMarkedForReview: false }
      : { selectedOptionIds: [], isMarkedForReview: false };

    const answeredCount = questions.filter(
      (q) => (answerMap[q.id]?.selectedOptionIds.length || 0) > 0,
    ).length;
    const reviewCount = questions.filter((q) => answerMap[q.id]?.isMarkedForReview).length;

    const handleToggleOption = (optId: string) => {
      if (!activeQ) return;
      let nextSelected: string[];
      if (activeQ.questionType === 'single_choice') {
        nextSelected = [optId];
      } else {
        const exists = currentAns.selectedOptionIds.includes(optId);
        nextSelected = exists
          ? currentAns.selectedOptionIds.filter((id) => id !== optId)
          : [...currentAns.selectedOptionIds, optId];
      }
      void persistAnswer(activeQ.id, nextSelected, currentAns.isMarkedForReview);
    };

    return (
      <div className="space-y-5">
        {errorMessage && <ErrorState message={errorMessage} />}

        {/* CBT Header */}
        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[var(--text)] truncate">
              {cbtSession.exam.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span>{cbtSession.exam.batchName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Answered {answeredCount} / {questions.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Marked {reviewCount}</span>
              {savingAnswer && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Saving...</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              aria-label="Time remaining"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border font-mono text-sm font-bold tabular-nums ${
                remainingSeconds <= 120
                  ? 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger)]'
                  : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)]'
              }`}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>{formatCountdown(remainingSeconds)}</span>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setConfirmSubmitOpen(true)}
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Submit Test</span>
            </Button>
          </div>
        </Card>

        {confirmSubmitOpen && (
          <Card className="border-[var(--sun-500)] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-[var(--text)]">
              <p className="font-semibold">Confirm Final CBT Submission</p>
              <p className="text-[var(--text-muted)] mt-0.5 font-mono tabular-nums">
                You have answered {answeredCount} of {questions.length} question(s). Once submitted, responses cannot be edited.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmSubmitOpen(false)}
              >
                Resume Test
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={submittingTest}
                onClick={() => void handleSubmitCbt(cbtSession.exam.id)}
              >
                {submittingTest ? 'Submitting...' : 'Confirm & Submit'}
              </Button>
            </div>
          </Card>
        )}

        {/* CBT Workspace Split: Question Card + Question Navigator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-8 p-6 space-y-5">
            {activeQ && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[var(--text)] tabular-nums">
                      Question {currentIdx + 1} of {questions.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeQ.subjectName}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeQ.questionType === 'multiple_choice'
                        ? 'Multiple Choice (select one or more)'
                        : 'Single Correct'}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums">
                    <span className="text-[var(--success)] font-semibold">+{activeQ.marks}</span>
                    {activeQ.negativeMarks > 0 && (
                      <span className="ml-2 text-[var(--danger)] font-semibold">-{activeQ.negativeMarks}</span>
                    )}
                  </div>
                </div>

                <p className="text-base text-[var(--text)] font-medium leading-relaxed">
                  {activeQ.questionText}
                </p>

                <div className="space-y-2.5">
                  {activeQ.options.map((opt) => {
                    const checked = currentAns.selectedOptionIds.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                          checked
                            ? 'border-[var(--sun-500)] bg-[var(--sun-500)]/10'
                            : 'border-[var(--border)] hover:bg-[var(--surface-raised)]'
                        }`}
                      >
                        <input
                          type={activeQ.questionType === 'single_choice' ? 'radio' : 'checkbox'}
                          name={`q-${activeQ.id}`}
                          checked={checked}
                          onChange={() => handleToggleOption(opt.id)}
                          className="mt-0.5 accent-[var(--sun-500)]"
                        />
                        <span className="font-mono text-xs font-bold text-[var(--accent-text)] mt-0.5">
                          {opt.label}.
                        </span>
                        <span className="text-sm text-[var(--text)]">{opt.text}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void persistAnswer(
                          activeQ.id,
                          currentAns.selectedOptionIds,
                          !currentAns.isMarkedForReview,
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        currentAns.isMarkedForReview
                          ? 'border-[var(--warning)]/50 bg-[var(--warning)]/12 text-[var(--warning)]'
                          : 'border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-raised)]'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {currentAns.isMarkedForReview ? 'Marked for Review' : 'Mark for Review'}
                      </span>
                    </button>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentAns.selectedOptionIds.length === 0}
                      onClick={() =>
                        void persistAnswer(activeQ.id, [], currentAns.isMarkedForReview)
                      }
                    >
                      Clear Response
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Previous</span>
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={currentIdx >= questions.length - 1}
                      onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                    >
                      <span>Save &amp; Next</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </Card>

          <Card className="lg:col-span-4 p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-[var(--text)]">Question Navigator</h3>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const st = answerMap[q.id];
                const isAnswered = (st?.selectedOptionIds.length || 0) > 0;
                const isMarked = Boolean(st?.isMarkedForReview);
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    aria-label={`Jump to question ${idx + 1}`}
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-10 rounded-lg border font-mono text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                      isCurrent
                        ? 'border-[var(--sun-600)] bg-[var(--sun-500)] text-[var(--ink-950)] ring-2 ring-[var(--sun-500)]/30'
                        : isMarked
                          ? 'border-[var(--warning)]/60 bg-[var(--warning)]/12 text-[var(--warning)]'
                          : isAnswered
                            ? 'border-[var(--success)]/50 bg-[var(--success)]/12 text-[var(--success)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-[var(--border)] text-xs text-[var(--text-muted)] space-y-1">
              <p>Answered: {answeredCount}</p>
              <p>Marked for review: {reviewCount}</p>
              <p>Remaining unanswered: {questions.length - answeredCount}</p>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  /* =========================== DEFAULT TESTS LIST VIEW =========================== */
  if (loading && !testsData) {
    return (
      <div className="space-y-4" aria-label="Loading online tests">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {testsData?.migrationPending && (
        <Card className="px-4 py-3 text-xs text-[var(--text-muted)]">
          Online CBT and examination schedules will appear once activated by Admin.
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

      {reviewPayload && (
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text)]">
                {reviewPayload.exam.title} — Submitted Result
              </h2>
              <p className="mt-1 font-mono text-xs text-[var(--accent-text)] font-semibold tabular-nums">
                Score: {reviewPayload.attempt.autoScore} / {reviewPayload.exam.totalMarks} · Correct{' '}
                {reviewPayload.attempt.correctCount} · Wrong {reviewPayload.attempt.wrongCount}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setReviewPayload(null)}>
              Close Summary
            </Button>
          </div>

          {reviewPayload.resultsReleased && reviewPayload.reviewItems.length > 0 && (
            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {reviewPayload.reviewItems.map((item) => (
                <div key={item.questionId} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text)]">
                      Q{item.questionOrder}. {item.questionText}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        item.isCorrect ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                      }`}
                    >
                      {item.marksAwarded > 0 ? `+${item.marksAwarded}` : item.marksAwarded} /{' '}
                      {item.maxMarks}
                    </span>
                  </div>
                  {item.explanation && (
                    <p className="text-[var(--text-muted)]">Solution: {item.explanation}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter examinations"
          className="inline-flex items-center gap-1 p-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl"
        >
          {[
            { id: 'all' as const, label: 'All Exams' },
            { id: 'online' as const, label: 'Online CBT' },
            { id: 'offline' as const, label: 'Offline Tests' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={typeFilter === opt.id}
              onClick={() => setTypeFilter(opt.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === opt.id
                  ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <Button variant="outline" size="sm" onClick={() => void loadWorkspace()}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </Button>
      </div>

      {filteredExams.length === 0 ? (
        <EmptyState
          title="No Published Examinations"
          description="No published online CBT or offline examinations are scheduled for your batches yet."
        />
      ) : (
        <Card className="divide-y divide-[var(--border)]">
          {filteredExams.map((exam) => {
            const done =
              exam.myAttempt &&
              (exam.myAttempt.status === 'submitted' || exam.myAttempt.status === 'expired');
            return (
              <div
                key={exam.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="font-display text-sm font-bold text-[var(--text)]">{exam.title}</h3>
                    <span className="text-xs font-semibold text-[var(--accent-text)]">{exam.availabilityNote}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>{exam.examType === 'online' ? 'Online CBT' : 'Offline Exam'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{exam.batchName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{exam.examDate}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{exam.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{exam.totalMarks} marks</span>
                    {exam.examType === 'online' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{exam.questionCount} questions</span>
                      </>
                    )}
                  </div>
                  {exam.instructions && (
                    <p className="text-xs text-[var(--text-muted)] pt-0.5">{exam.instructions}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {exam.canStart && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={startingExamId === exam.id}
                      onClick={() => void handleStartOrResume(exam.id)}
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {startingExamId === exam.id
                          ? 'Loading...'
                          : exam.myAttempt?.status === 'in_progress'
                            ? 'Resume CBT'
                            : 'Start CBT'}
                      </span>
                    </Button>
                  )}

                  {done && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleOpenReview(exam.id)}
                    >
                      View Score ({exam.myAttempt?.autoScore} / {exam.totalMarks})
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
