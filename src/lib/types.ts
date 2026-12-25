export type ProgramType = 'JEE' | 'NEET';
export type EnquiryStatus = 'new' | 'contacted' | 'counselling' | 'admitted' | 'closed';
export type AttendanceStatus = 'present' | 'absent' | 'late';
export type NoticeAudience = 'all' | 'students' | 'faculty';
export type AssignmentStatus = 'pending' | 'submitted' | 'reviewed';

export interface Enquiry {
  id: string;
  studentName: string;
  parentName: string;
  phone: string;
  program: ProgramType;
  currentClass: string;
  preferredCallbackTime: string;
  consentToContact: boolean;
  status: EnquiryStatus;
  sourcePage: string;
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Batch {
  id: string;
  name: string;
  schedule: string;
  startDate: string;
  isActive: boolean;
}

export interface Course {
  id: string;
  slug: string;
  name: string;
  program: ProgramType;
  targetClass: string;
  duration: string;
  subjects: string[];
  weeklyHours: string;
  mode: string;
  description: string;
  highlights: string[];
  batches: Batch[];
  isPublished: boolean;
  isSample?: boolean;
}

export interface FacultyMember {
  id: string;
  displayName: string;
  subject: string;
  qualification: string;
  experienceText: string;
  photoUrl: string | null;
  initials: string;
  bio: string;
  focusAreas: string[];
  isPublished: boolean;
  isSample?: boolean;
}

export interface PublicResult {
  id: string;
  studentDisplayName: string;
  program: 'JEE' | 'NEET';
  examYear: number;
  achievement: string;
  rankOrScore: string;
  streamNote: string;
  permissionConfirmed: boolean;
  isPublished: boolean;
  isSample?: boolean;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  audience: NoticeAudience;
  publishedAt: string;
  isPublished: boolean;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  classDate: string;
  subject: string;
  status: AttendanceStatus;
}

export interface TestScore {
  id: string;
  studentId: string;
  title: string;
  testDate: string;
  marksObtained: number;
  maximumMarks: number;
  breakdown: Record<string, { scored: number; max: number }>;
  remarks: string;
}

export interface AssignmentItem {
  id: string;
  title: string;
  subject: string;
  program: ProgramType;
  description: string;
  dueDate: string;
  status: AssignmentStatus;
}

export interface StudentRecord {
  id: string;
  admissionNumber: string;
  fullName: string;
  phone: string;
  program: ProgramType;
  batchName: string;
  currentClass: string;
  guardianName: string;
  enrollmentStatus: 'active' | 'paused' | 'completed';
  preferredCallbackTime: string;
  createdAt: string;
}

export interface PublicSiteData {
  courses: Course[];
  faculty: FacultyMember[];
  results: PublicResult[];
  notices: Notice[];
}

export interface StudentPortalData {
  isDemo: boolean;
  student: StudentRecord;
  attendance: AttendanceRecord[];
  testResults: TestScore[];
  assignments: AssignmentItem[];
  notices: Notice[];
}

export interface AuditLogEntry {
  id: string;
  actorRole: 'admin' | 'system';
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
}

export interface AdminOverviewData {
  enquiries: Enquiry[];
  courses: Course[];
  faculty: FacultyMember[];
  results: PublicResult[];
  notices: Notice[];
  auditLogs?: AuditLogEntry[];
  storageMode?: 'supabase' | 'local';
}
