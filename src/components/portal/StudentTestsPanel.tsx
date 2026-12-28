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
          <div className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
          <div className="h-48 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
        </div>
      );
    }

    return (
      <div className="space-y-6">
        {resultsData?.migrationPending && (
          <div className="rounded-xl border border-[#E8E3EF] bg-white px-4 py-3 text-xs text-[#6B6675]">
            Examination results will appear once the examinations tables are activated by Admin.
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

        {reviewPayload ? (
          <section className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E8E3EF]">
              <div>
                <h2 className="font-display text-base font-bold text-[#171321]">
                  {reviewPayload.exam.title} — Score &amp; Answer Breakdown
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
                  <span className="font-mono font-semibold text-[#5420B8] tabular-nums">
                    Score: {reviewPayload.attempt.autoScore} / {reviewPayload.exam.totalMarks}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Correct {reviewPayload.attempt.correctCount}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Wrong {reviewPayload.attempt.wrongCount}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Blank {reviewPayload.attempt.unansweredCount}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReviewPayload(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Results</span>
              </button>
            </div>

            {!reviewPayload.resultsReleased ? (
              <p className="text-sm text-[#6B6675]">
                Your test is submitted. Detailed answer keys will be visible once faculty/admin releases solutions.
              </p>
            ) : (
              <div className="divide-y divide-[#E8E3EF]">
                {reviewPayload.reviewItems.map((item) => (
                  <div key={item.questionId} className="py-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#171321] tabular-nums">
                        Q{item.questionOrder} · {item.subjectName}
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          item.isCorrect
                            ? 'text-[#15803D]'
                            : item.selectedOptionIds.length === 0
                              ? 'text-[#6B6675]'
                              : 'text-[#B42318]'
                        }`}
                      >
                        {item.marksAwarded > 0 ? `+${item.marksAwarded}` : item.marksAwarded} /{' '}
                        {item.maxMarks}
                      </span>
                    </div>
                    <p className="text-sm text-[#171321] font-medium">{item.questionText}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                      {item.options.map((opt) => {
                        const isCorrect = item.correctOptionIds.includes(opt.id);
                        const isSelected = item.selectedOptionIds.includes(opt.id);
                        return (
                          <div
                            key={opt.id}
                            className={`rounded-lg border px-3 py-1.5 ${
                              isCorrect
                                ? 'border-[#15803D]/50 bg-[#15803D]/5 text-[#15803D] font-semibold'
                                : isSelected
                                  ? 'border-[#B42318]/40 bg-[#B42318]/5 text-[#B42318]'
                                  : 'border-[#E8E3EF] text-[#6B6675]'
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
                      <p className="text-xs text-[#6B6675]">Explanation: {item.explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            <section className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-[#171321]">
                  Online CBT Attempt History
                </h2>
                <button
                  type="button"
                  onClick={() => void loadWorkspace()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Refresh</span>
                </button>
              </div>

              {(resultsData?.cbtResults || []).length === 0 ? (
                <p className="text-sm text-[#6B6675]">
                  No completed CBT tests recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto border-t border-[#E8E3EF]">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                        <th className="py-3 pr-4 font-medium">Test Title</th>
                        <th className="py-3 px-4 font-medium">Batch</th>
                        <th className="py-3 px-4 font-medium">Date</th>
                        <th className="py-3 px-4 font-medium text-right">Score</th>
                        <th className="py-3 pl-4 font-medium text-right">Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E3EF]">
                      {(resultsData?.cbtResults || []).map((row) => (
                        <tr key={row.examId}>
                          <td className="py-3 pr-4 font-semibold text-[#171321]">{row.examTitle}</td>
                          <td className="py-3 px-4 text-[#6B6675]">{row.batchName}</td>
                          <td className="py-3 px-4 font-mono text-xs text-[#6B6675] tabular-nums">
                            {row.examDate}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-[#171321] tabular-nums">
                            {row.attempt.autoScore} / {row.totalMarks}
                          </td>
                          <td className="py-3 pl-4 text-right">
                            <button
                              type="button"
                              onClick={() => void handleOpenReview(row.examId)}
                              className="text-xs font-semibold text-[#5420B8] hover:underline cursor-pointer"
                            >
                              View Breakdown
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-[#171321]">
                Subject-Wise Examination Marks
              </h2>
              {(resultsData?.subjectMarks || []).length === 0 ? (
                <p className="text-sm text-[#6B6675]">
                  Approved offline exam marks and synced CBT subject scores will appear here.
                </p>
              ) : (
                <div className="overflow-x-auto border-t border-[#E8E3EF]">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                        <th className="py-3 pr-4 font-medium">Examination</th>
                        <th className="py-3 px-4 font-medium">Subject</th>
                        <th className="py-3 px-4 font-medium">Date</th>
                        <th className="py-3 px-4 font-medium text-right">Marks</th>
                        <th className="py-3 pl-4 font-medium">Approval Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E3EF]">
                      {(resultsData?.subjectMarks || []).map((m, idx) => (
                        <tr key={m.id || `${m.examinationId}-${m.subjectId}-${idx}`}>
                          <td className="py-3 pr-4 font-semibold text-[#171321]">{m.examTitle}</td>
                          <td className="py-3 px-4 text-[#171321]">{m.subjectName}</td>
                          <td className="py-3 px-4 font-mono text-xs text-[#6B6675] tabular-nums">
                            {m.examDate}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-[#171321] tabular-nums">
                            {m.obtainedMarks ?? '—'} / {m.maxMarks}
                          </td>
                          <td className="py-3 pl-4 text-xs font-semibold capitalize text-[#15803D]">
                            {m.status === 'approved' ? 'Approved' : 'Pending Admin Review'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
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
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/5 px-4 py-3 text-sm text-[#B42318]"
          >
            {errorMessage}
          </div>
        )}

        {/* CBT Header */}
        <div className="rounded-xl border border-[#E8E3EF] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#171321] truncate">
              {cbtSession.exam.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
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
                  ? 'border-[#B42318]/40 bg-[#B42318]/5 text-[#B42318]'
                  : 'border-[#E8E3EF] bg-[#FAF8FE] text-[#171321]'
              }`}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>{formatCountdown(remainingSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Submit Test</span>
            </button>
          </div>
        </div>

        {confirmSubmitOpen && (
          <div className="rounded-xl border border-[#5420B8]/30 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-[#171321]">
              <p className="font-semibold">Confirm Final CBT Submission</p>
              <p className="text-[#6B6675] mt-0.5 font-mono tabular-nums">
                You have answered {answeredCount} of {questions.length} question(s). Once submitted, responses cannot be edited.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] cursor-pointer"
              >
                Resume Test
              </button>
              <button
                type="button"
                disabled={submittingTest}
                onClick={() => void handleSubmitCbt(cbtSession.exam.id)}
                className="px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
              >
                {submittingTest ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        )}

        {/* CBT Workspace Split: Question Card + Question Navigator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-5">
            {activeQ && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8E3EF] text-xs text-[#6B6675]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#171321] tabular-nums">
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
                    <span className="text-[#15803D]">+{activeQ.marks}</span>
                    {activeQ.negativeMarks > 0 && (
                      <span className="ml-2 text-[#B42318]">-{activeQ.negativeMarks}</span>
                    )}
                  </div>
                </div>

                <p className="text-base text-[#171321] font-medium leading-relaxed">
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
                            ? 'border-[#5420B8] bg-[#F7F3FF]'
                            : 'border-[#E8E3EF] hover:bg-[#FAF8FE]'
                        }`}
                      >
                        <input
                          type={activeQ.questionType === 'single_choice' ? 'radio' : 'checkbox'}
                          name={`q-${activeQ.id}`}
                          checked={checked}
                          onChange={() => handleToggleOption(opt.id)}
                          className="mt-0.5 accent-[#5420B8]"
                        />
                        <span className="font-mono text-xs font-bold text-[#5420B8] mt-0.5">
                          {opt.label}.
                        </span>
                        <span className="text-sm text-[#171321]">{opt.text}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-[#E8E3EF] flex flex-wrap items-center justify-between gap-3">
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
                          ? 'border-[#B45309]/50 bg-[#B45309]/5 text-[#B45309]'
                          : 'border-[#E8E3EF] text-[#171321]'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {currentAns.isMarkedForReview ? 'Marked for Review' : 'Mark for Review'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={currentAns.selectedOptionIds.length === 0}
                      onClick={() =>
                        void persistAnswer(activeQ.id, [], currentAns.isMarkedForReview)
                      }
                      className="px-3 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#6B6675] hover:text-[#171321] disabled:opacity-50 cursor-pointer"
                    >
                      Clear Response
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      disabled={currentIdx >= questions.length - 1}
                      onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-40 cursor-pointer"
                    >
                      <span>Save &amp; Next</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <aside className="lg:col-span-4 rounded-xl border border-[#E8E3EF] bg-white p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#171321]">Question Navigator</h3>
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
                        ? 'border-[#5420B8] ring-2 ring-[#5420B8]/25 bg-[#F7F3FF] text-[#5420B8]'
                        : isMarked
                          ? 'border-[#B45309]/50 bg-[#B45309]/10 text-[#B45309]'
                          : isAnswered
                            ? 'border-[#15803D]/50 bg-[#15803D]/10 text-[#15803D]'
                            : 'border-[#E8E3EF] text-[#6B6675] hover:bg-[#FAF8FE]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-[#E8E3EF] text-xs text-[#6B6675] space-y-1">
              <p>Answered: {answeredCount}</p>
              <p>Marked for review: {reviewCount}</p>
              <p>Remaining unanswered: {questions.length - answeredCount}</p>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  /* =========================== DEFAULT TESTS LIST VIEW =========================== */
  if (loading && !testsData) {
    return (
      <div className="space-y-4" aria-label="Loading online tests">
        <div className="h-24 rounded-xl bg-[#EDE5FF]/50 animate-pulse" />
        <div className="h-48 rounded-xl bg-[#EDE5FF]/40 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {testsData?.migrationPending && (
        <div className="rounded-xl border border-[#E8E3EF] bg-white px-4 py-3 text-xs text-[#6B6675]">
          Online CBT and examination schedules will appear once activated by Admin.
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

      {reviewPayload && (
        <section className="rounded-xl border border-[#E8E3EF] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#171321]">
                {reviewPayload.exam.title} — Submitted Result
              </h2>
              <p className="mt-1 font-mono text-xs text-[#5420B8] font-semibold tabular-nums">
                Score: {reviewPayload.attempt.autoScore} / {reviewPayload.exam.totalMarks} · Correct{' '}
                {reviewPayload.attempt.correctCount} · Wrong {reviewPayload.attempt.wrongCount}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewPayload(null)}
              className="px-3 py-1.5 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#171321] cursor-pointer"
            >
              Close Summary
            </button>
          </div>

          {reviewPayload.resultsReleased && reviewPayload.reviewItems.length > 0 && (
            <div className="divide-y divide-[#E8E3EF] border-t border-[#E8E3EF]">
              {reviewPayload.reviewItems.map((item) => (
                <div key={item.questionId} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#171321]">
                      Q{item.questionOrder}. {item.questionText}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        item.isCorrect ? 'text-[#15803D]' : 'text-[#B42318]'
                      }`}
                    >
                      {item.marksAwarded > 0 ? `+${item.marksAwarded}` : item.marksAwarded} /{' '}
                      {item.maxMarks}
                    </span>
                  </div>
                  {item.explanation && (
                    <p className="text-[#6B6675]">Solution: {item.explanation}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter examinations"
          className="inline-flex items-center gap-1 p-1 bg-white border border-[#E8E3EF] rounded-lg"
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
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === opt.id
                  ? 'bg-[#F7F3FF] text-[#5420B8]'
                  : 'text-[#6B6675] hover:text-[#171321]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadWorkspace()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3EF] bg-white text-xs font-semibold text-[#171321] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      <section className="rounded-xl border border-[#E8E3EF] bg-white divide-y divide-[#E8E3EF]">
        {filteredExams.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B6675]">
            No published online CBT or offline examinations are scheduled for your batches yet.
          </div>
        ) : (
          filteredExams.map((exam) => {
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
                    <h3 className="font-display text-sm font-bold text-[#171321]">{exam.title}</h3>
                    <span className="text-xs font-medium text-[#5420B8]">{exam.availabilityNote}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675]">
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
                    <p className="text-xs text-[#6B6675] pt-0.5">{exam.instructions}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {exam.canStart && (
                    <button
                      type="button"
                      disabled={startingExamId === exam.id}
                      onClick={() => void handleStartOrResume(exam.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5420B8] text-white text-xs font-semibold hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {startingExamId === exam.id
                          ? 'Loading...'
                          : exam.myAttempt?.status === 'in_progress'
                            ? 'Resume CBT'
                            : 'Start CBT'}
                      </span>
                    </button>
                  )}

                  {done && (
                    <button
                      type="button"
                      onClick={() => void handleOpenReview(exam.id)}
                      className="px-3.5 py-2 rounded-lg border border-[#E8E3EF] text-xs font-semibold text-[#5420B8] hover:bg-[#F7F3FF] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View Score ({exam.myAttempt?.autoScore} / {exam.totalMarks})
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
