import type { Course, Notice, ProgramType } from './types';

export type PortalRole = 'admin' | 'faculty' | 'student';
export type AdminLoginRoleOption = 'admin' | 'faculty';

export interface PortalSessionInfo {
  authenticated: boolean;
  role: PortalRole;
  userId: string;
  email: string;
  fullName: string;
  mustChangePassword: boolean;
  provider: 'supabase' | 'passcode';
}

export interface ManagedUserRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: PortalRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  // Student fields (when role === 'student')
  studentId?: string | null;
  admissionNumber?: string | null;
  program?: 'JEE' | 'NEET' | 'FOUNDATION' | null;
  currentClass?: string | null;
  guardianName?: string | null;
  enrollmentStatus?: 'active' | 'paused' | 'completed' | null;
  // Faculty fields (when role === 'faculty')
  facultyId?: string | null;
  facultyCode?: string | null;
  subject?: string | null;
  designation?: string | null;
  isPortalActive?: boolean;
  // Admin fields (when role === 'admin')
  adminRole?: 'super_admin' | 'staff_admin' | null;
}

export interface AcademicSessionRecord {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: 'planned' | 'active' | 'completed';
  isCurrent: boolean;
  createdAt: string;
}

export interface SubjectRecord {
  id: string;
  courseId: string;
  courseName?: string;
  name: string;
  code: string;
  description: string;
  isActive: boolean;
  createdAt: string;
}

export interface ClassroomRecord {
  id: string;
  roomName: string;
  building: string;
  capacity: number;
  isActive: boolean;
  createdAt: string;
}

export interface ManagedBatchRecord {
  id: string;
  courseId: string;
  courseName: string;
  program: ProgramType | 'FOUNDATION';
  sessionId: string | null;
  sessionName: string | null;
  name: string;
  batchCode: string;
  schedule: string;
  startDate: string | null;
  status: 'planned' | 'active' | 'completed' | 'archived';
  capacity: number;
  roomDefault: string;
  isActive: boolean;
  enrolledCount: number;
  createdAt: string;
}

export interface BatchEnrollmentRecord {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  batchId: string;
  batchName: string;
  joinedAt: string;
  status: 'active' | 'transferred' | 'completed' | 'dropped';
  notes: string;
}

export interface FacultyAssignmentRecord {
  id: string;
  facultyId: string;
  facultyName: string;
  facultyCode: string;
  batchId: string;
  batchName: string;
  subjectId: string;
  subjectName: string;
  isPrimary: boolean;
  assignedAt: string;
}

export interface ClassSessionRecord {
  id: string;
  batchId: string;
  batchName: string;
  subjectId: string;
  subjectName: string;
  facultyId: string;
  facultyName: string;
  classroomId: string | null;
  roomName: string;
  dayOfWeek: number; // 1 = Monday .. 7 = Sunday
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  topicNote: string;
  isActive: boolean;
}

export interface ScopedNoticeRecord extends Notice {
  batchId?: string | null;
  batchName?: string | null;
  priority?: 'normal' | 'important' | 'urgent';
}

export interface StudentBatchSummary {
  id: string;
  name: string;
  batchCode: string;
  courseName: string;
  program: string;
  sessionName: string | null;
  schedule: string;
  roomDefault: string;
  joinedAt: string;
}

export interface StudentSubjectMentor {
  subjectId: string;
  subjectName: string;
  facultyId: string;
  facultyName: string;
  designation: string;
  batchName: string;
}

export interface StudentPortalOverview {
  profile: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    mustChangePassword: boolean;
  };
  student: {
    id: string;
    admissionNumber: string;
    program: ProgramType | 'FOUNDATION';
    currentClass: string;
    guardianName: string;
    enrollmentStatus: 'active' | 'paused' | 'completed';
    admissionDate: string;
    batchName: string | null;
    courseName: string | null;
    sessionName: string | null;
  };
  batches: StudentBatchSummary[];
  mentors: StudentSubjectMentor[];
  todaySessions: ClassSessionRecord[];
  weeklyClassesCount: number;
  attendanceSummary?: {
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    percentage: number | null;
  };
  notices: ScopedNoticeRecord[];
  migrationPending?: boolean;
}

export interface FacultyBatchSummary {
  batchId: string;
  batchName: string;
  batchCode: string;
  courseName: string;
  program: string;
  sessionName: string | null;
  schedule: string;
  roomDefault: string;
  subjects: Array<{ id: string; name: string }>;
  studentCount: number;
}

export interface FacultyStudentRosterRow {
  id: string;
  admissionNumber: string;
  fullName: string;
  program: string;
  currentClass: string;
  batchId: string;
  batchName: string;
  enrollmentStatus: 'active' | 'paused' | 'completed';
  joinedAt: string;
}

export interface FacultyPortalOverview {
  profile: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    mustChangePassword: boolean;
  };
  faculty: {
    id: string;
    displayName: string;
    facultyCode: string;
    subject: string;
    designation: string;
    isPortalActive: boolean;
  } | null;
  assignedBatches: FacultyBatchSummary[];
  assignedStudentsCount: number;
  todaySessions: ClassSessionRecord[];
  weeklyClassesCount: number;
  todayAttendanceMarkedSessions?: number;
  notices: ScopedNoticeRecord[];
  migrationPending?: boolean;
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface AttendanceStatsSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  attended: number;
  percentage: number | null;
}

export interface MonthlyAttendanceSummary extends AttendanceStatsSummary {
  month: string; // YYYY-MM
  monthLabel: string;
}

export interface AttendanceRecordRow {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  batchId: string | null;
  batchName: string;
  classSessionId: string | null;
  subjectId: string | null;
  subjectName: string;
  facultyId: string | null;
  facultyName: string;
  classDate: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  status: AttendanceStatus;
  remarks: string;
  markedAt: string;
  updatedAt: string;
}

export interface AttendanceCorrectionRow {
  id: string;
  attendanceId: string;
  studentName: string;
  admissionNumber: string;
  batchName: string;
  subjectName: string;
  classDate: string;
  oldStatus: AttendanceStatus;
  newStatus: AttendanceStatus;
  reason: string;
  changedByName: string;
  createdAt: string;
}

export interface FacultyAttendanceRosterEntry {
  studentId: string;
  admissionNumber: string;
  fullName: string;
  program: string;
  currentClass: string;
  status: AttendanceStatus | null;
  remarks: string;
  attendanceId: string | null;
  markedAt: string | null;
}

export interface FacultyAttendanceSheetResponse {
  batches: FacultyBatchSummary[];
  sessions: ClassSessionRecord[];
  selectedSessionId: string | null;
  selectedDate: string;
  entries: FacultyAttendanceRosterEntry[];
  todaySessionCompletion: Array<{
    sessionId: string;
    markedCount: number;
    enrolledCount: number;
  }>;
  migrationPending?: boolean;
}

export interface StudentAttendanceResponse {
  summary: AttendanceStatsSummary;
  monthly: MonthlyAttendanceSummary[];
  records: AttendanceRecordRow[];
  migrationPending?: boolean;
}

export interface AdminAttendanceOverview {
  batches: Array<{ id: string; name: string; batchCode: string }>;
  summary: AttendanceStatsSummary;
  records: AttendanceRecordRow[];
  corrections: AttendanceCorrectionRow[];
  migrationRequired?: boolean;
  migrationNote?: string;
}

export type StudyMaterialType =
  | 'pdf_notes'
  | 'study_document'
  | 'question_paper'
  | 'recorded_lecture'
  | 'reference_material';

export interface StudyMaterialRecord {
  id: string;
  title: string;
  description: string;
  driveUrl: string;
  materialType: StudyMaterialType;
  batchId: string;
  batchName: string;
  subjectId: string;
  subjectName: string;
  facultyId: string | null;
  facultyName: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FacultyMaterialsResponse {
  batches: FacultyBatchSummary[];
  materials: StudyMaterialRecord[];
  migrationPending?: boolean;
}

export interface StudentMaterialsResponse {
  batches: StudentBatchSummary[];
  materials: StudyMaterialRecord[];
  migrationPending?: boolean;
}

export interface AdminMaterialsOverview {
  batches: Array<{ id: string; name: string; batchCode: string }>;
  subjects: Array<{ id: string; name: string; courseId: string }>;
  faculty: Array<{ id: string; displayName: string; subject: string }>;
  materials: StudyMaterialRecord[];
  migrationRequired?: boolean;
  migrationNote?: string;
}

export type SubmissionStatus = 'submitted' | 'late' | 'evaluated' | 'returned';

export interface AssignmentRecord {
  id: string;
  title: string;
  description: string;
  batchId: string;
  batchName: string;
  subjectId: string;
  subjectName: string;
  facultyId: string | null;
  facultyName: string;
  dueDate: string;
  maxMarks: number;
  referenceUrl: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  submissionCount?: number;
  evaluatedCount?: number;
}

export interface SubmissionRecord {
  id: string;
  assignmentId: string;
  assignmentTitle?: string;
  batchName?: string;
  subjectName?: string;
  dueDate?: string;
  maxMarks?: number;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  submissionUrl: string;
  hasUploadedFile: boolean;
  submissionFilename: string;
  submissionNotes: string;
  status: SubmissionStatus;
  submittedAt: string;
  updatedAt: string;
  evaluation: {
    id: string;
    marks: number;
    maxMarks: number;
    feedback: string;
    evaluatedAt: string;
    evaluatorName: string;
  } | null;
}

export interface StudentAssignmentItem extends AssignmentRecord {
  mySubmission: SubmissionRecord | null;
  isOverdue: boolean;
}

export interface StudentAssignmentsResponse {
  batches: StudentBatchSummary[];
  assignments: StudentAssignmentItem[];
  migrationPending?: boolean;
}

export interface FacultyAssignmentsResponse {
  batches: FacultyBatchSummary[];
  assignments: AssignmentRecord[];
  submissions: SubmissionRecord[];
  migrationPending?: boolean;
}

export interface AdminAssignmentsOverview {
  batches: Array<{ id: string; name: string; batchCode: string }>;
  subjects: Array<{ id: string; name: string; courseId: string }>;
  faculty: Array<{ id: string; displayName: string; subject: string }>;
  assignments: AssignmentRecord[];
  submissions: SubmissionRecord[];
  migrationRequired?: boolean;
  migrationNote?: string;
}

export interface AdminAcademicsBootstrap {
  sessions: AcademicSessionRecord[];
  courses: Course[];
  subjects: SubjectRecord[];
  classrooms: ClassroomRecord[];
  batches: ManagedBatchRecord[];
  faculty: Array<{
    id: string;
    displayName: string;
    facultyCode: string;
    subject: string;
    isPortalActive: boolean;
  }>;
  students: Array<{
    id: string;
    fullName: string;
    admissionNumber: string;
    program: string;
    currentClass: string;
    batchId: string | null;
  }>;
  enrollments: BatchEnrollmentRecord[];
  assignments: FacultyAssignmentRecord[];
  classSessions: ClassSessionRecord[];
  notices: ScopedNoticeRecord[];
  migrationRequired?: boolean;
  migrationNote?: string;
}

export type ExamType = 'online' | 'offline';
export type ExamStatus =
  | 'draft'
  | 'scheduled'
  | 'live'
  | 'completed'
  | 'submitted_for_approval'
  | 'approved'
  | 'returned';
export type QuestionType = 'single_choice' | 'multiple_choice';
export type ExamAttemptStatus = 'in_progress' | 'submitted' | 'expired';
export type StudentMarkStatus = 'draft' | 'submitted' | 'approved' | 'returned';

export interface ExamTemplateSection {
  title: string;
  subjectId?: string | null;
  subjectName?: string;
  questionCount: number;
  marksPerQuestion: number;
  negativeMarks: number;
}

export interface ExamTemplateRecord {
  id: string;
  batchId: string;
  batchName: string;
  courseId: string | null;
  subjectId: string | null;
  subjectName: string;
  name: string;
  description: string;
  examType: ExamType;
  defaultDurationMinutes: number;
  defaultMarksPerQuestion: number;
  defaultNegativeMarks: number;
  sections: ExamTemplateSection[];
  instructions: string;
  isDefault: boolean;
  facultyId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExamSubjectConfig {
  id: string;
  examinationId: string;
  subjectId: string;
  subjectName: string;
  maxMarks: number;
}

export interface ExamRecord {
  id: string;
  title: string;
  description: string;
  examType: ExamType;
  templateId: string | null;
  templateName: string | null;
  batchId: string;
  batchName: string;
  sessionId: string | null;
  examDate: string;
  startsAt: string | null;
  endsAt: string | null;
  durationMinutes: number;
  totalMarks: number;
  passingMarks: number;
  instructions: string;
  status: ExamStatus;
  showResultsImmediately: boolean;
  facultyId: string | null;
  facultyName: string;
  subjects: ExamSubjectConfig[];
  questionCount: number;
  attemptCount: number;
  submittedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExamOption {
  id: string;
  label: string;
  text: string;
}

export interface FacultyExamQuestion {
  id: string;
  examinationId: string;
  subjectId: string | null;
  subjectName: string;
  questionOrder: number;
  questionType: QuestionType;
  questionText: string;
  options: ExamOption[];
  correctOptionIds: string[];
  marks: number;
  negativeMarks: number;
  explanation: string;
  createdAt: string;
}

export interface StudentExamQuestion {
  id: string;
  examinationId: string;
  subjectId: string | null;
  subjectName: string;
  questionOrder: number;
  questionType: QuestionType;
  questionText: string;
  options: ExamOption[];
  marks: number;
  negativeMarks: number;
}

export interface ExamAnswerReviewItem {
  questionId: string;
  questionOrder: number;
  questionType: QuestionType;
  questionText: string;
  subjectName: string;
  options: ExamOption[];
  selectedOptionIds: string[];
  correctOptionIds: string[];
  isMarkedForReview: boolean;
  isCorrect: boolean;
  marksAwarded: number;
  maxMarks: number;
  negativeMarks: number;
  explanation: string;
}

export interface ExamAttemptSummary {
  id: string;
  examinationId: string;
  studentId: string;
  studentName?: string;
  admissionNumber?: string;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  status: ExamAttemptStatus;
  autoScore: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
}

export interface StudentCbtSessionPayload {
  exam: ExamRecord;
  attempt: ExamAttemptSummary;
  remainingSeconds: number;
  serverNow: string;
  questions: StudentExamQuestion[];
  answers: Array<{
    questionId: string;
    selectedOptionIds: string[];
    isMarkedForReview: boolean;
  }>;
}

export interface StudentExamReviewPayload {
  exam: ExamRecord;
  attempt: ExamAttemptSummary;
  resultsReleased: boolean;
  reviewItems: ExamAnswerReviewItem[];
}

export interface StudentExamItem extends ExamRecord {
  myAttempt: ExamAttemptSummary | null;
  canStart: boolean;
  availabilityNote: string;
}

export interface StudentMarkRow {
  id: string | null;
  examinationId: string;
  examTitle: string;
  examType: ExamType;
  examDate: string;
  examSubjectId: string;
  subjectId: string;
  subjectName: string;
  maxMarks: number;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  obtainedMarks: number | null;
  remarks: string;
  status: StudentMarkStatus;
  updatedAt: string | null;
}

export interface FacultyExamsWorkspace {
  batches: FacultyBatchSummary[];
  templates: ExamTemplateRecord[];
  examinations: ExamRecord[];
  questionsByExam: Record<string, FacultyExamQuestion[]>;
  attemptsByExam: Record<string, ExamAttemptSummary[]>;
  migrationPending?: boolean;
}

export interface FacultyMarksWorkspace {
  batches: FacultyBatchSummary[];
  examinations: ExamRecord[];
  selectedExamId: string | null;
  roster: Array<{
    studentId: string;
    studentName: string;
    admissionNumber: string;
  }>;
  marks: StudentMarkRow[];
  cbtAttempts: ExamAttemptSummary[];
  migrationPending?: boolean;
}

export interface StudentTestsWorkspace {
  batches: StudentBatchSummary[];
  exams: StudentExamItem[];
  migrationPending?: boolean;
}

export interface StudentResultsWorkspace {
  cbtResults: Array<{
    examId: string;
    examTitle: string;
    batchName: string;
    examDate: string;
    examStatus: ExamStatus;
    totalMarks: number;
    passingMarks: number;
    attempt: ExamAttemptSummary;
    resultsReleased: boolean;
  }>;
  subjectMarks: StudentMarkRow[];
  migrationPending?: boolean;
}

export interface AdminExamsOverview {
  batches: Array<{ id: string; name: string; batchCode: string }>;
  subjects: Array<{ id: string; name: string; courseId: string }>;
  faculty: Array<{ id: string; displayName: string; subject: string }>;
  templates: ExamTemplateRecord[];
  examinations: ExamRecord[];
  marks: StudentMarkRow[];
  attempts: ExamAttemptSummary[];
  migrationRequired?: boolean;
  migrationNote?: string;
}

/* =========================== PHASE 8: RESULT APPROVALS & QR REPORT CARDS =========================== */

export type ResultApprovalStatus = 'approved' | 'finalized' | 'returned';
export type ReportCardStatus = 'active' | 'revoked';

export interface ReportCardSubjectRow {
  subjectName: string;
  maxMarks: number;
  obtainedMarks: number;
}

export interface ReportCardSnapshot {
  instituteName: string;
  instituteAddress: string;
  studentName: string;
  registrationNumber: string;
  courseName: string;
  batchName: string;
  sessionName: string;
  examinationTitle: string;
  examType: ExamType;
  examDate: string;
  subjects: ReportCardSubjectRow[];
  totalObtained: number;
  totalMax: number;
  percentage: number;
  officialRank: number | null;
  attendancePercentage: number;
}

export interface ReportCardRecord {
  id: string;
  studentId: string;
  studentName: string;
  registrationNumber: string;
  examinationId: string;
  examinationTitle: string;
  examDate: string;
  batchName: string;
  version: number;
  status: ReportCardStatus;
  pdfSha256: string;
  hasPdfStored: boolean;
  snapshot: ReportCardSnapshot;
  issuedAt: string;
  revokedAt: string | null;
  revokeReason: string;
}

export interface ResultApprovalRecord {
  id: string;
  examinationId: string;
  status: ResultApprovalStatus;
  approvedAt: string;
  finalizedAt: string | null;
  publishRanks: boolean;
  notes: string;
}

export interface AdminReportCardsOverview {
  finalizedExams: Array<
    ExamRecord & {
      approval: ResultApprovalRecord | null;
    }
  >;
  reportCards: ReportCardRecord[];
  migrationRequired?: boolean;
  migrationNote?: string;
}

export interface StudentReportCardsWorkspace {
  reportCards: ReportCardRecord[];
  migrationPending?: boolean;
}

export interface PublicVerifiedReportPayload {
  found: boolean;
  status: 'verified' | 'revoked' | 'invalid';
  message: string;
  version?: number;
  issuedAt?: string;
  revokedAt?: string | null;
  revokeReason?: string;
  pdfSha256?: string;
  snapshot?: ReportCardSnapshot;
}

/* =========================== PHASE 9: FEE TRACKING & PAYMENT HISTORY =========================== */

export type FeeInstallmentStatus = 'pending' | 'partial' | 'paid' | 'overdue';
export type FeePaymentMethod =
  | 'cash'
  | 'upi'
  | 'bank_transfer'
  | 'cheque'
  | 'card'
  | 'adjustment';
export type FeeEntryType = 'payment' | 'adjustment' | 'refund';

export interface FeeStructureRecord {
  id: string;
  courseId: string;
  courseName: string;
  academicSessionId: string | null;
  sessionName: string;
  name: string;
  totalAmount: number;
  installmentCount: number;
  description: string;
  isActive: boolean;
  createdAt: string;
}

export interface StudentFeeAccountRecord {
  id: string;
  studentId: string;
  studentName: string;
  registrationNumber: string;
  courseName: string;
  batchName: string;
  feeStructureId: string | null;
  structureName: string;
  totalAmount: number;
  discountAmount: number;
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
  notes: string;
  updatedAt: string;
}

export interface FeeInstallmentRecord {
  id: string;
  feeAccountId: string;
  studentId: string;
  installmentNumber: number;
  title: string;
  amount: number;
  paidAmount: number;
  dueDate: string;
  status: FeeInstallmentStatus;
}

export interface FeePaymentRecord {
  id: string;
  feeAccountId: string;
  studentId: string;
  studentName: string;
  registrationNumber: string;
  installmentId: string | null;
  entryType: FeeEntryType;
  amount: number;
  paymentDate: string;
  paymentMethod: FeePaymentMethod;
  receiptNumber: string;
  referenceNote: string;
  createdAt: string;
}

export interface AdminFeesOverview {
  courses: Array<{ id: string; name: string; program: string }>;
  sessions: Array<{ id: string; name: string }>;
  students: Array<{
    id: string;
    fullName: string;
    admissionNumber: string;
    courseName: string;
    batchName: string;
  }>;
  structures: FeeStructureRecord[];
  accounts: StudentFeeAccountRecord[];
  installments: FeeInstallmentRecord[];
  payments: FeePaymentRecord[];
  migrationRequired?: boolean;
  migrationNote?: string;
}

export interface StudentFeesWorkspace {
  account: StudentFeeAccountRecord | null;
  installments: FeeInstallmentRecord[];
  payments: FeePaymentRecord[];
  migrationPending?: boolean;
}

/* =========================== PHASE 10: INSTITUTE ANALYTICS & FULL AUDIT LOGS =========================== */

export interface InstituteAnalyticsPayload {
  kpis: {
    activeStudents: number;
    activeFaculty: number;
    activeBatches: number;
    averageAttendanceRate: number;
    publishedExamsCount: number;
    finalizedResultsCount: number;
    issuedReportCardsActive: number;
    totalFeePayable: number;
    totalFeeCollected: number;
    totalFeeOutstanding: number;
  };
  batchAttendanceRates: Array<{
    batchName: string;
    attendanceRate: number;
    totalRecords: number;
  }>;
  examPassSummary: Array<{
    examTitle: string;
    batchName: string;
    averagePercent: number;
    attemptsOrStudents: number;
  }>;
  feeCollectionByProgram: Array<{
    program: string;
    collected: number;
    outstanding: number;
  }>;
  auditLogs: Array<{
    id: string;
    actorRole: string;
    actorEmail: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    createdAt: string;
  }>;
}

