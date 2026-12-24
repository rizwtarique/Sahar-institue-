import type {
  AdminOverviewData,
  AttendanceRecord,
  Course,
  Enquiry,
  EnquiryStatus,
  FacultyMember,
  Notice,
  ProgramType,
  PublicResult,
  PublicSiteData,
  StudentPortalData,
  StudentRecord,
  TestScore,
} from './types';

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    fieldErrors?: Record<string, string[]>;
  };
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      fieldErrors?: Record<string, string[]>;
    };
    err.status = res.status;
    err.fieldErrors = data.fieldErrors;
    throw err;
  }
  return data;
}

export const api = {
  getPublicSite(): Promise<PublicSiteData> {
    return requestJson<PublicSiteData>('/api/public/site');
  },

  submitEnquiry(payload: {
    studentName: string;
    parentName: string;
    phone: string;
    program: ProgramType;
    currentClass: string;
    preferredCallbackTime: string;
    consentToContact: boolean;
    sourcePage: string;
    website: string;
  }) {
    return requestJson<{
      ok: boolean;
      enquiry: { id: string; studentName: string; program: ProgramType; status: EnquiryStatus; createdAt: string };
    }>('/api/enquiries', { method: 'POST', body: JSON.stringify(payload) });
  },

  getAdminAuthStatus() {
    return requestJson<{ setupRequired: boolean; envConfigured: boolean }>('/api/admin/auth/status');
  },

  setupAdminPassword(password: string) {
    return requestJson<{ token: string; role: 'admin' }>('/api/admin/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  loginAdmin(password: string) {
    return requestJson<{ token: string; role: 'admin' }>('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  getAdminOverview(token: string) {
    return requestJson<AdminOverviewData>('/api/admin/overview', {}, token);
  },

  updateEnquiry(token: string, id: string, payload: { status?: EnquiryStatus; adminNotes?: string }) {
    return requestJson<{ enquiry: Enquiry }>(
      `/api/admin/enquiries/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },

  deleteEnquiry(token: string, id: string) {
    return requestJson<{ ok: boolean }>(
      `/api/admin/enquiries/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token,
    );
  },

  createCourse(
    token: string,
    payload: {
      name: string;
      program: ProgramType;
      targetClass: string;
      duration: string;
      weeklyHours: string;
      description: string;
      subjects: string[];
      isPublished: boolean;
    },
  ) {
    return requestJson<{ course: Course }>(
      '/api/admin/courses',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  toggleCourse(token: string, id: string, isPublished: boolean) {
    return requestJson<{ course: Course }>(
      `/api/admin/courses/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ isPublished }) },
      token,
    );
  },

  createFaculty(
    token: string,
    payload: {
      displayName: string;
      subject: string;
      qualification: string;
      experienceText: string;
      bio: string;
      isPublished: boolean;
    },
  ) {
    return requestJson<{ faculty: FacultyMember }>(
      '/api/admin/faculty',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  toggleFaculty(token: string, id: string, isPublished: boolean) {
    return requestJson<{ faculty: FacultyMember }>(
      `/api/admin/faculty/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ isPublished }) },
      token,
    );
  },

  createResult(
    token: string,
    payload: {
      studentDisplayName: string;
      program: 'JEE' | 'NEET';
      examYear: number;
      achievement: string;
      rankOrScore: string;
      streamNote: string;
      permissionConfirmed: boolean;
      isPublished: boolean;
    },
  ) {
    return requestJson<{ result: PublicResult }>(
      '/api/admin/results',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  updateResult(
    token: string,
    id: string,
    payload: { permissionConfirmed?: boolean; isPublished?: boolean },
  ) {
    return requestJson<{ result: PublicResult }>(
      `/api/admin/results/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },

  createNotice(
    token: string,
    payload: { title: string; body: string; audience: 'all' | 'students' | 'faculty'; isPublished: boolean },
  ) {
    return requestJson<{ notice: Notice }>(
      '/api/admin/notices',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  toggleNotice(token: string, id: string, isPublished: boolean) {
    return requestJson<{ notice: Notice }>(
      `/api/admin/notices/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ isPublished }) },
      token,
    );
  },

  createStudent(
    token: string,
    payload: {
      fullName: string;
      admissionNumber: string;
      password: string;
      phone: string;
      guardianName: string;
      program: ProgramType;
      currentClass: string;
      batchName: string;
    },
  ) {
    return requestJson<{ student: StudentRecord }>(
      '/api/admin/students',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  recordAttendance(
    token: string,
    payload: { studentId: string; classDate: string; subject: string; status: 'present' | 'absent' | 'late' },
  ) {
    return requestJson<{ record: AttendanceRecord }>(
      '/api/admin/attendance',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  recordTestScore(
    token: string,
    payload: {
      studentId: string;
      title: string;
      testDate: string;
      marksObtained: number;
      maximumMarks: number;
      remarks: string;
    },
  ) {
    return requestJson<{ score: TestScore }>(
      '/api/admin/test-scores',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  getStudentDemo() {
    return requestJson<StudentPortalData>('/api/student/demo');
  },

  loginStudent(admissionNumber: string, password: string) {
    return requestJson<{ token: string; role: 'student' }>('/api/student/auth/login', {
      method: 'POST',
      body: JSON.stringify({ admissionNumber, password }),
    });
  },

  getStudentMe(token: string) {
    return requestJson<StudentPortalData>('/api/student/me', {}, token);
  },

  updateStudentProfile(token: string, payload: { phone: string; preferredCallbackTime: string }) {
    return requestJson<{ student: StudentRecord }>(
      '/api/student/me',
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },
};
