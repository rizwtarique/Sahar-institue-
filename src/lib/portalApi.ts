import type {
  AdminAcademicsBootstrap,
  AdminAssignmentsOverview,
  AdminAttendanceOverview,
  AdminExamsOverview,
  AdminFeesOverview,
  AdminMaterialsOverview,
  AdminReportCardsOverview,
  AttendanceStatus,
  ClassSessionRecord,
  FacultyAssignmentsResponse,
  FacultyBatchSummary,
  FacultyAttendanceSheetResponse,
  FacultyExamsWorkspace,
  FacultyMarksWorkspace,
  FacultyMaterialsResponse,
  FacultyPortalOverview,
  FacultyStudentRosterRow,
  InstituteAnalyticsPayload,
  ManagedUserRecord,
  PortalSessionInfo,
  PublicVerifiedReportPayload,
  ScopedNoticeRecord,
  StudentAssignmentsResponse,
  StudentAttendanceResponse,
  StudentBatchSummary,
  StudentCbtSessionPayload,
  StudentExamReviewPayload,
  StudentFeesWorkspace,
  StudentMaterialsResponse,
  StudentPortalOverview,
  StudentReportCardsWorkspace,
  StudentResultsWorkspace,
  StudentSubjectMentor,
  StudentTestsWorkspace,
  StudyMaterialType,
} from './portalTypes';

async function downloadPdfWithAuth(url: string, token?: string | null, fallbackName = 'report-card.pdf'): Promise<{
  blob: Blob;
  filename: string;
}> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'sahar-portal',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { headers, credentials: 'same-origin' });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Unable to download PDF (${res.status}).`);
  }
  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const match = /filename="?([^";]+)"?/i.exec(disp);
  return {
    blob,
    filename: match?.[1] || fallbackName,
  };
}

async function portalRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'sahar-portal',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers, credentials: 'same-origin' });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
    fieldErrors?: Record<string, string[]>;
  };
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
      fieldErrors?: Record<string, string[]>;
    };
    err.status = res.status;
    err.code = data.code;
    err.fieldErrors = data.fieldErrors;
    throw err;
  }
  return data;
}

export interface CaptchaChallengeResponse {
  captchaToken: string;
  imageDataUrl: string;
  expiresAt: number;
}

export interface LoginSuccessResponse {
  token: string;
  role: 'student' | 'faculty';
  userId: string;
  email: string;
  fullName: string;
  mustChangePassword: boolean;
  provider: 'supabase';
}

function buildRolePortalClient(basePath: '/api/student' | '/api/faculty') {
  return {
    getCaptcha() {
      return portalRequest<CaptchaChallengeResponse>(`${basePath}/auth/captcha`, {
        cache: 'no-store',
      });
    },
    login(payload: {
      email: string;
      password: string;
      captchaToken: string;
      captchaAnswer: string;
    }) {
      return portalRequest<LoginSuccessResponse>(`${basePath}/auth/login`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    getStatus(token?: string | null) {
      return portalRequest<{
        supabaseAuthEnabled: boolean;
        role: 'student' | 'faculty';
        authenticated: boolean;
      }>(`${basePath}/auth/status`, { cache: 'no-store' }, token);
    },
    getSession(token?: string | null) {
      return portalRequest<PortalSessionInfo>(`${basePath}/auth/me`, { cache: 'no-store' }, token);
    },
    logout(token?: string | null) {
      return portalRequest<{ ok: boolean }>(`${basePath}/auth/logout`, { method: 'POST' }, token);
    },
    changePassword(
      token: string | null | undefined,
      payload: { currentPassword: string; newPassword: string; confirmPassword: string },
    ) {
      return portalRequest<{ ok: boolean; token: string; mustChangePassword: boolean }>(
        `${basePath}/auth/change-password`,
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
  };
}

export const portalApi = {
  student: {
    ...buildRolePortalClient('/api/student'),
    getOverview(token?: string | null) {
      return portalRequest<StudentPortalOverview>('/api/student/overview', { cache: 'no-store' }, token);
    },
    getClasses(token?: string | null) {
      return portalRequest<{
        batches: StudentBatchSummary[];
        mentors: StudentSubjectMentor[];
        sessions: ClassSessionRecord[];
        todayWeekday: number;
        migrationPending?: boolean;
      }>('/api/student/classes', { cache: 'no-store' }, token);
    },
    getNotices(token?: string | null) {
      return portalRequest<{ notices: ScopedNoticeRecord[] }>('/api/student/notices', { cache: 'no-store' }, token);
    },
    getAttendance(token?: string | null, month?: string) {
      const qs = month ? `?month=${encodeURIComponent(month)}` : '';
      return portalRequest<StudentAttendanceResponse>(
        `/api/student/attendance${qs}`,
        { cache: 'no-store' },
        token,
      );
    },
    getMaterials(token?: string | null) {
      return portalRequest<StudentMaterialsResponse>('/api/student/materials', { cache: 'no-store' }, token);
    },
    getAssignments(token?: string | null) {
      return portalRequest<StudentAssignmentsResponse>('/api/student/assignments', { cache: 'no-store' }, token);
    },
    submitAssignment(
      token: string | null | undefined,
      payload: {
        assignmentId: string;
        submissionUrl?: string;
        submissionNotes?: string;
        fileDataUrl?: string;
        fileName?: string;
      },
    ) {
      return portalRequest<{ ok: boolean; submissionId: string; status: string }>(
        '/api/student/assignments/submit',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    getSubmissionFileUrl(token: string | null | undefined, submissionId: string) {
      return portalRequest<{ signedUrl: string; filename: string }>(
        `/api/student/assignments/submissions/${encodeURIComponent(submissionId)}/file`,
        { cache: 'no-store' },
        token,
      );
    },
    getTests(token?: string | null) {
      return portalRequest<StudentTestsWorkspace>('/api/student/tests', { cache: 'no-store' }, token);
    },
    startTest(token: string | null | undefined, examId: string) {
      return portalRequest<StudentCbtSessionPayload>(
        `/api/student/tests/${encodeURIComponent(examId)}/start`,
        { method: 'POST', body: JSON.stringify({}) },
        token,
      );
    },
    saveTestAnswer(
      token: string | null | undefined,
      examId: string,
      payload: { questionId: string; selectedOptionIds: string[]; isMarkedForReview: boolean },
    ) {
      return portalRequest<{ ok: boolean; remainingSeconds: number }>(
        `/api/student/tests/${encodeURIComponent(examId)}/answer`,
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    submitTest(token: string | null | undefined, examId: string) {
      return portalRequest<StudentExamReviewPayload>(
        `/api/student/tests/${encodeURIComponent(examId)}/submit`,
        { method: 'POST', body: JSON.stringify({}) },
        token,
      );
    },
    getTestReview(token: string | null | undefined, examId: string) {
      return portalRequest<StudentExamReviewPayload>(
        `/api/student/tests/${encodeURIComponent(examId)}/review`,
        { cache: 'no-store' },
        token,
      );
    },
    getResults(token?: string | null) {
      return portalRequest<StudentResultsWorkspace>('/api/student/results', { cache: 'no-store' }, token);
    },
    getReportCards(token?: string | null) {
      return portalRequest<StudentReportCardsWorkspace>(
        '/api/student/report-cards',
        { cache: 'no-store' },
        token,
      );
    },
    downloadReportCardBlob(token: string | null | undefined, reportCardId: string) {
      return downloadPdfWithAuth(
        `/api/student/report-cards/${encodeURIComponent(reportCardId)}/download`,
        token,
        `SAHAR-ReportCard-${reportCardId.slice(0, 8)}.pdf`,
      );
    },
    getFees(token?: string | null) {
      return portalRequest<StudentFeesWorkspace>('/api/student/fees', { cache: 'no-store' }, token);
    },
  },
  public: {
    async verifyResult(token: string): Promise<PublicVerifiedReportPayload> {
      const res = await fetch(`/api/verify/result/${encodeURIComponent(token)}`, {
        cache: 'no-store',
        headers: { 'X-Requested-With': 'sahar-portal' },
      });
      const data = (await res.json().catch(() => null)) as PublicVerifiedReportPayload | null;
      if (data && typeof data.status === 'string') return data;
      return {
        found: false,
        status: 'invalid',
        message: 'Unable to verify this report card token.',
      };
    },
  },
  faculty: {
    ...buildRolePortalClient('/api/faculty'),
    getOverview(token?: string | null) {
      return portalRequest<FacultyPortalOverview>('/api/faculty/overview', { cache: 'no-store' }, token);
    },
    getBatches(token?: string | null) {
      return portalRequest<{ batches: FacultyBatchSummary[]; migrationPending?: boolean }>(
        '/api/faculty/batches',
        { cache: 'no-store' },
        token,
      );
    },
    getStudents(token?: string | null, batchId?: string) {
      const qs = batchId ? `?batchId=${encodeURIComponent(batchId)}` : '';
      return portalRequest<{
        batches: FacultyBatchSummary[];
        students: FacultyStudentRosterRow[];
        migrationPending?: boolean;
      }>(`/api/faculty/students${qs}`, { cache: 'no-store' }, token);
    },
    getTimetable(token?: string | null) {
      return portalRequest<{
        sessions: ClassSessionRecord[];
        todayWeekday: number;
        migrationPending?: boolean;
      }>('/api/faculty/timetable', { cache: 'no-store' }, token);
    },
    getAttendanceSheet(
      token: string | null | undefined,
      params?: { batchId?: string; sessionId?: string; date?: string },
    ) {
      const sp = new URLSearchParams();
      if (params?.batchId) sp.set('batchId', params.batchId);
      if (params?.sessionId) sp.set('sessionId', params.sessionId);
      if (params?.date) sp.set('date', params.date);
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      return portalRequest<FacultyAttendanceSheetResponse>(
        `/api/faculty/attendance${qs}`,
        { cache: 'no-store' },
        token,
      );
    },
    markAttendance(
      token: string | null | undefined,
      payload: {
        classSessionId: string;
        classDate: string;
        entries: Array<{ studentId: string; status: AttendanceStatus; remarks?: string }>;
      },
    ) {
      return portalRequest<{
        ok: boolean;
        savedCount: number;
        classDate: string;
        sessionId: string;
      }>(
        '/api/faculty/attendance',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    getMaterials(token?: string | null) {
      return portalRequest<FacultyMaterialsResponse>('/api/faculty/materials', { cache: 'no-store' }, token);
    },
    createMaterial(
      token: string | null | undefined,
      payload: {
        title: string;
        description: string;
        driveUrl: string;
        materialType: StudyMaterialType;
        batchId: string;
        subjectId: string;
        isPublished: boolean;
      },
    ) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/faculty/materials',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    updateMaterial(
      token: string | null | undefined,
      materialId: string,
      payload: Record<string, unknown>,
    ) {
      return portalRequest<{ ok: boolean }>(
        `/api/faculty/materials/${encodeURIComponent(materialId)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
    },
    deleteMaterial(token: string | null | undefined, materialId: string) {
      return portalRequest<{ ok: boolean }>(
        `/api/faculty/materials/${encodeURIComponent(materialId)}`,
        { method: 'DELETE' },
        token,
      );
    },
    getNotices(token?: string | null) {
      return portalRequest<{ notices: ScopedNoticeRecord[] }>('/api/faculty/notices', { cache: 'no-store' }, token);
    },
    getAssignments(token?: string | null) {
      return portalRequest<FacultyAssignmentsResponse>('/api/faculty/assignments', { cache: 'no-store' }, token);
    },
    createAssignment(
      token: string | null | undefined,
      payload: {
        title: string;
        description: string;
        batchId: string;
        subjectId: string;
        dueDate: string;
        maxMarks: number;
        referenceUrl?: string;
        isPublished: boolean;
      },
    ) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/faculty/assignments',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    updateAssignment(token: string | null | undefined, assignmentId: string, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean }>(
        `/api/faculty/assignments/${encodeURIComponent(assignmentId)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
    },
    deleteAssignment(token: string | null | undefined, assignmentId: string) {
      return portalRequest<{ ok: boolean }>(
        `/api/faculty/assignments/${encodeURIComponent(assignmentId)}`,
        { method: 'DELETE' },
        token,
      );
    },
    evaluateSubmission(
      token: string | null | undefined,
      payload: { submissionId: string; marks: number; status: 'evaluated' | 'returned'; feedback: string },
    ) {
      return portalRequest<{ ok: boolean }>(
        '/api/faculty/evaluation',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    getSubmissionFileUrl(token: string | null | undefined, submissionId: string) {
      return portalRequest<{ signedUrl: string; filename: string }>(
        `/api/faculty/assignments/submissions/${encodeURIComponent(submissionId)}/file`,
        { cache: 'no-store' },
        token,
      );
    },
    getTests(token?: string | null) {
      return portalRequest<FacultyExamsWorkspace>('/api/faculty/tests', { cache: 'no-store' }, token);
    },
    createExamTemplate(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/faculty/tests/templates',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    updateExamTemplate(
      token: string | null | undefined,
      templateId: string,
      payload: Record<string, unknown>,
    ) {
      return portalRequest<{ ok: boolean }>(
        `/api/faculty/tests/templates/${encodeURIComponent(templateId)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
    },
    deleteExamTemplate(token: string | null | undefined, templateId: string) {
      return portalRequest<{ ok: boolean }>(
        `/api/faculty/tests/templates/${encodeURIComponent(templateId)}`,
        { method: 'DELETE' },
        token,
      );
    },
    createExam(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/faculty/tests',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    updateExam(
      token: string | null | undefined,
      examId: string,
      payload: Record<string, unknown>,
    ) {
      return portalRequest<{ ok: boolean }>(
        `/api/faculty/tests/${encodeURIComponent(examId)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
    },
    deleteExam(token: string | null | undefined, examId: string) {
      return portalRequest<{ ok: boolean }>(
        `/api/faculty/tests/${encodeURIComponent(examId)}`,
        { method: 'DELETE' },
        token,
      );
    },
    saveExamQuestions(
      token: string | null | undefined,
      examId: string,
      payload: Record<string, unknown>,
      questionId?: string,
    ) {
      if (questionId) {
        return portalRequest<{ ok: boolean; ids: string[] }>(
          `/api/faculty/tests/${encodeURIComponent(examId)}/questions/${encodeURIComponent(questionId)}`,
          { method: 'PATCH', body: JSON.stringify(payload) },
          token,
        );
      }
      return portalRequest<{ ok: boolean; ids: string[] }>(
        `/api/faculty/tests/${encodeURIComponent(examId)}/questions`,
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    deleteExamQuestion(
      token: string | null | undefined,
      examId: string,
      questionId: string,
    ) {
      return portalRequest<{ ok: boolean }>(
        `/api/faculty/tests/${encodeURIComponent(examId)}/questions/${encodeURIComponent(questionId)}`,
        { method: 'DELETE' },
        token,
      );
    },
    getResults(token?: string | null, examId?: string) {
      const qs = examId ? `?examId=${encodeURIComponent(examId)}` : '';
      return portalRequest<FacultyMarksWorkspace>(`/api/faculty/results${qs}`, { cache: 'no-store' }, token);
    },
    saveStudentMarks(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; savedCount: number }>(
        '/api/faculty/results',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
  },
  adminAttendance: {
    getOverview(
      token: string | null | undefined,
      filters?: { batchId?: string; date?: string; status?: string },
    ) {
      const sp = new URLSearchParams();
      if (filters?.batchId) sp.set('batchId', filters.batchId);
      if (filters?.date) sp.set('date', filters.date);
      if (filters?.status) sp.set('status', filters.status);
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      return portalRequest<AdminAttendanceOverview>(
        `/api/admin/attendance/overview${qs}`,
        { cache: 'no-store' },
        token,
      );
    },
    correctAttendance(
      token: string | null | undefined,
      payload: { attendanceId: string; newStatus: AttendanceStatus; reason: string },
    ) {
      return portalRequest<{
        ok: boolean;
        attendanceId: string;
        oldStatus: AttendanceStatus;
        newStatus: AttendanceStatus;
      }>(
        '/api/admin/attendance/correct',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
  },
  adminMaterials: {
    getOverview(
      token: string | null | undefined,
      filters?: { batchId?: string; type?: string },
    ) {
      const sp = new URLSearchParams();
      if (filters?.batchId) sp.set('batchId', filters.batchId);
      if (filters?.type) sp.set('type', filters.type);
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      return portalRequest<AdminMaterialsOverview>(
        `/api/admin/materials/overview${qs}`,
        { cache: 'no-store' },
        token,
      );
    },
    create(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/admin/materials',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    update(token: string | null | undefined, id: string, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/materials/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
    },
    remove(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/materials/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        token,
      );
    },
  },
  adminAssignments: {
    getOverview(token: string | null | undefined, filters?: { batchId?: string }) {
      const sp = new URLSearchParams();
      if (filters?.batchId) sp.set('batchId', filters.batchId);
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      return portalRequest<AdminAssignmentsOverview>(
        `/api/admin/assignments/overview${qs}`,
        { cache: 'no-store' },
        token,
      );
    },
    create(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/admin/assignments',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    update(token: string | null | undefined, id: string, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/assignments/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
    },
    remove(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/assignments/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        token,
      );
    },
    evaluate(
      token: string | null | undefined,
      payload: { submissionId: string; marks: number; status: 'evaluated' | 'returned'; feedback: string },
    ) {
      return portalRequest<{ ok: boolean }>(
        '/api/admin/assignments/evaluate',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    getSubmissionFileUrl(token: string | null | undefined, submissionId: string) {
      return portalRequest<{ signedUrl: string; filename: string }>(
        `/api/admin/assignments/submissions/${encodeURIComponent(submissionId)}/file`,
        { cache: 'no-store' },
        token,
      );
    },
  },
  adminExams: {
    getOverview(token: string | null | undefined, filters?: { batchId?: string }) {
      const sp = new URLSearchParams();
      if (filters?.batchId) sp.set('batchId', filters.batchId);
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      return portalRequest<AdminExamsOverview>(
        `/api/admin/exams/overview${qs}`,
        { cache: 'no-store' },
        token,
      );
    },
    createTemplate(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/admin/exams/templates',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    updateTemplate(
      token: string | null | undefined,
      templateId: string,
      payload: Record<string, unknown>,
    ) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/exams/templates/${encodeURIComponent(templateId)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
    },
    deleteTemplate(token: string | null | undefined, templateId: string) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/exams/templates/${encodeURIComponent(templateId)}`,
        { method: 'DELETE' },
        token,
      );
    },
    createExam(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/admin/exams',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    updateExam(
      token: string | null | undefined,
      examId: string,
      payload: Record<string, unknown>,
    ) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/exams/${encodeURIComponent(examId)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
    },
    deleteExam(token: string | null | undefined, examId: string) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/exams/${encodeURIComponent(examId)}`,
        { method: 'DELETE' },
        token,
      );
    },
    reviewExam(
      token: string | null | undefined,
      payload: { examinationId: string; decision: 'approve' | 'return'; note?: string },
    ) {
      return portalRequest<{ ok: boolean; status: string }>(
        '/api/admin/exams/review',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
  },
  adminReportCards: {
    getOverview(token?: string | null) {
      return portalRequest<AdminReportCardsOverview>(
        '/api/admin/report-cards/overview',
        { cache: 'no-store' },
        token,
      );
    },
    finalizeExam(
      token: string | null | undefined,
      payload: { examinationId: string; publishRanks: boolean; notes?: string },
    ) {
      return portalRequest<{ ok: boolean; approvalId: string }>(
        '/api/admin/report-cards/finalize',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    issueCards(
      token: string | null | undefined,
      payload: { examinationId: string; studentId?: string; appOrigin?: string },
    ) {
      return portalRequest<{ ok: boolean; issuedCount: number }>(
        '/api/admin/report-cards/issue',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    revokeCard(
      token: string | null | undefined,
      payload: { reportCardId: string; reason: string },
    ) {
      return portalRequest<{ ok: boolean }>(
        '/api/admin/report-cards/revoke',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    downloadCardBlob(token: string | null | undefined, reportCardId: string) {
      return downloadPdfWithAuth(
        `/api/admin/report-cards/${encodeURIComponent(reportCardId)}/download`,
        token,
        `SAHAR-ReportCard-${reportCardId.slice(0, 8)}.pdf`,
      );
    },
  },
  adminFees: {
    getOverview(token?: string | null) {
      return portalRequest<AdminFeesOverview>('/api/admin/fees/overview', { cache: 'no-store' }, token);
    },
    createStructure(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/admin/fees/structures',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    deleteStructure(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/fees/structures/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        token,
      );
    },
    saveAccount(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; id: string }>(
        '/api/admin/fees/accounts',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    recordPayment(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; id: string; receiptNumber: string }>(
        '/api/admin/fees/payments',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
  },
  adminInstituteAnalytics: {
    getOverview(token?: string | null) {
      return portalRequest<InstituteAnalyticsPayload>(
        '/api/admin/institute-analytics',
        { cache: 'no-store' },
        token,
      );
    },
  },
  loginFacultyViaAdminPortal(payload: {
    email: string;
    password: string;
    captchaToken: string;
    captchaAnswer: string;
  }) {
    return portalRequest<LoginSuccessResponse>('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...payload, loginAs: 'faculty' }),
    });
  },
  adminUsers: {
    list(token?: string | null) {
      return portalRequest<{
        users: ManagedUserRecord[];
        unlinkedFaculty: Array<{ id: string; displayName: string; subject: string }>;
        migrationRequired?: boolean;
      }>('/api/admin/users', { cache: 'no-store' }, token);
    },
    create(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean; userId: string; role: string; email: string }>(
        '/api/admin/users',
        { method: 'POST', body: JSON.stringify(payload) },
        token,
      );
    },
    update(token: string | null | undefined, id: string, payload: Record<string, unknown>) {
      return portalRequest<{ ok: boolean }>(
        `/api/admin/users/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
    },
  },
  adminAcademics: {
    bootstrap(token?: string | null) {
      return portalRequest<AdminAcademicsBootstrap>('/api/admin/academics/bootstrap', { cache: 'no-store' }, token);
    },
    createSession(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ session: unknown }>('/api/admin/academics/sessions', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, token);
    },
    updateSession(token: string | null | undefined, id: string, payload: Record<string, unknown>) {
      return portalRequest<{ session: unknown }>(`/api/admin/academics/sessions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }, token);
    },
    deleteSession(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(`/api/admin/academics/sessions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }, token);
    },
    createSubject(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ subject: unknown }>('/api/admin/academics/subjects', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, token);
    },
    deleteSubject(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(`/api/admin/academics/subjects/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }, token);
    },
    createClassroom(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ classroom: unknown }>('/api/admin/academics/classrooms', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, token);
    },
    deleteClassroom(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(`/api/admin/academics/classrooms/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }, token);
    },
    createBatch(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ batch: unknown }>('/api/admin/academics/batches', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, token);
    },
    updateBatch(token: string | null | undefined, id: string, payload: Record<string, unknown>) {
      return portalRequest<{ batch: unknown }>(`/api/admin/academics/batches/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }, token);
    },
    deleteBatch(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(`/api/admin/academics/batches/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }, token);
    },
    enrollStudent(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ enrollment: unknown }>('/api/admin/academics/enrollments', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, token);
    },
    removeEnrollment(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(`/api/admin/academics/enrollments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }, token);
    },
    assignFaculty(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ assignment: unknown }>('/api/admin/academics/assignments', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, token);
    },
    removeAssignment(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(`/api/admin/academics/assignments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }, token);
    },
    createClassSession(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ classSession: unknown }>('/api/admin/academics/timetable', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, token);
    },
    deleteClassSession(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(`/api/admin/academics/timetable/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }, token);
    },
    createBatchNotice(token: string | null | undefined, payload: Record<string, unknown>) {
      return portalRequest<{ notice: unknown }>('/api/admin/academics/notices', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, token);
    },
    deleteBatchNotice(token: string | null | undefined, id: string) {
      return portalRequest<{ ok: boolean }>(`/api/admin/academics/notices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }, token);
    },
  },
};
