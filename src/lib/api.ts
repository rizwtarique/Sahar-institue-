import type {
  AdminOverviewData,
  Course,
  Enquiry,
  EnquiryStatus,
  FacultyMember,
  MediaUploadResult,
  Notice,
  ProgramType,
  PublicResult,
  PublicSiteData,
} from './types';

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'sahar-admin',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers, credentials: 'same-origin' });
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

export interface FacultyPayload {
  displayName: string;
  subject: string;
  designation?: string;
  qualification?: string;
  experienceText?: string;
  bio: string;
  achievements?: string;
  photoUrl?: string | null;
  photoDetailUrl?: string | null;
  photoThumbUrl?: string | null;
  photoBlurUrl?: string | null;
  displayOrder?: number;
  isPublished?: boolean;
  isArchived?: boolean;
  videoUrl?: string | null;
  videoThumbnailUrl?: string | null;
  videoDescription?: string;
  videoPublished?: boolean;
}

export interface ResultPayload {
  studentDisplayName: string;
  program: 'JEE' | 'NEET';
  examYear: number;
  rankOrScore: string;
  percentile?: string;
  achievement?: string;
  streamNote?: string;
  course?: string;
  academicSession?: string;
  achievementTitle?: string;
  achievementBadge?: string;
  successStory?: string;
  preparationJourney?: string;
  photoUrl?: string | null;
  photoDetailUrl?: string | null;
  photoThumbUrl?: string | null;
  photoBlurUrl?: string | null;
  displayOrder?: number;
  permissionConfirmed: boolean;
  isPublished: boolean;
  isArchived?: boolean;
}

export const api = {
  getPublicSite(): Promise<PublicSiteData> {
    return requestJson<PublicSiteData>('/api/public/site', { cache: 'no-store' });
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
    return requestJson<{
      setupRequired: boolean;
      envConfigured: boolean;
      supabaseAuthEnabled?: boolean;
      adminEmailHint?: string;
      authenticated?: boolean;
    }>('/api/admin/auth/status');
  },

  getAdminSession(token?: string | null) {
    return requestJson<{
      authenticated: boolean;
      role: 'admin';
      email: string;
      provider: 'supabase' | 'passcode';
    }>('/api/admin/auth/me', {}, token);
  },

  getAdminCaptcha() {
    return requestJson<{
      captchaToken: string;
      imageDataUrl: string;
      expiresAt: number;
    }>('/api/admin/auth/captcha', { cache: 'no-store' });
  },

  setupAdminPassword(password: string, captchaToken: string, captchaAnswer: string) {
    return requestJson<{ token: string; role: 'admin'; email?: string; provider?: 'supabase' | 'passcode' }>(
      '/api/admin/auth/setup',
      {
        method: 'POST',
        body: JSON.stringify({ password, captchaToken, captchaAnswer }),
      },
    );
  },

  loginAdmin(password: string, captchaToken: string, captchaAnswer: string, email?: string) {
    return requestJson<{ token: string; role: 'admin'; email?: string; provider?: 'supabase' | 'passcode' }>(
      '/api/admin/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(
          email
            ? { email, password, captchaToken, captchaAnswer }
            : { password, captchaToken, captchaAnswer },
        ),
      },
    );
  },

  logoutAdmin(token?: string | null) {
    return requestJson<{ ok: boolean }>('/api/admin/auth/logout', { method: 'POST' }, token);
  },

  getAdminOverview(token: string) {
    return requestJson<AdminOverviewData>('/api/admin/overview', { cache: 'no-store' }, token);
  },

  getAuditLogs(token: string) {
    return requestJson<{ auditLogs: import('./types').AuditLogEntry[] }>('/api/admin/audit-logs', {}, token);
  },

  // Media upload & SSRF-safe external HTTPS import
  uploadMedia(token: string, payload: { folder: 'faculty' | 'results'; dataUrl: string; filename?: string }) {
    return requestJson<{ asset: MediaUploadResult }>(
      '/api/admin/media/upload',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  importMediaFromUrl(token: string, payload: { folder: 'faculty' | 'results'; url: string }) {
    return requestJson<{ asset: MediaUploadResult }>(
      '/api/admin/media/import-url',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  deleteMedia(token: string, urls: string[]) {
    return requestJson<{ ok: boolean }>(
      '/api/admin/media',
      { method: 'DELETE', body: JSON.stringify({ urls }) },
      token,
    );
  },

  // Enquiries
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

  // Courses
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

  // Faculty CMS
  createFaculty(token: string, payload: FacultyPayload) {
    return requestJson<{ faculty: FacultyMember }>(
      '/api/admin/faculty',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  updateFaculty(token: string, id: string, payload: Partial<FacultyPayload>) {
    return requestJson<{ faculty: FacultyMember }>(
      `/api/admin/faculty/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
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

  deleteFaculty(token: string, id: string) {
    return requestJson<{ ok: boolean }>(
      `/api/admin/faculty/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token,
    );
  },

  // Results CMS
  createResult(token: string, payload: ResultPayload) {
    return requestJson<{ result: PublicResult }>(
      '/api/admin/results',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  updateResult(token: string, id: string, payload: Partial<ResultPayload>) {
    return requestJson<{ result: PublicResult }>(
      `/api/admin/results/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },

  deleteResult(token: string, id: string) {
    return requestJson<{ ok: boolean }>(
      `/api/admin/results/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token,
    );
  },

  // Notices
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

  // Public Extras & Counselling Booking
  getPublicExtras() {
    return requestJson<import('./advancedTypes').PublicExtrasData>('/api/public/extras', { cache: 'no-store' });
  },

  bookPublicAppointment(payload: {
    studentName: string;
    phone: string;
    program: 'JEE' | 'NEET' | 'OTHER';
    appointmentDate: string;
    appointmentTime: string;
    notes?: string;
  }) {
    return requestJson<{ ok: boolean; appointment: import('./advancedTypes').CounsellingAppointment }>(
      '/api/public/appointments',
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  // Admin CRM, Intelligence, Success Stories, Prospectuses, WhatsApp, Settings
  getAdminCrm(token: string) {
    return requestJson<import('./advancedTypes').AdminCrmPayload>('/api/admin/crm', { cache: 'no-store' }, token);
  },

  getAdminAnalytics(
    token: string,
    params: { preset: import('./advancedTypes').AnalyticsRangePreset; startDate?: string; endDate?: string },
  ) {
    const qs = new URLSearchParams({ preset: params.preset });
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    return requestJson<{ report: import('./advancedTypes').AdmissionsAnalyticsReport }>(
      `/api/admin/analytics?${qs.toString()}`,
      { cache: 'no-store' },
      token,
    );
  },

  updateEnquiryCrm(token: string, id: string, payload: Record<string, unknown>) {
    return requestJson<{ enquiry: Enquiry }>(
      `/api/admin/enquiries/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },

  refreshGoogleReviews(token: string) {
    return requestJson<{ googleReviews: import('./advancedTypes').GoogleReviewsPayload }>(
      '/api/admin/google-reviews/refresh',
      { method: 'POST' },
      token,
    );
  },

  createAppointment(token: string, payload: Partial<import('./advancedTypes').CounsellingAppointment>) {
    return requestJson<{ appointment: import('./advancedTypes').CounsellingAppointment }>(
      '/api/admin/appointments',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  updateAppointment(token: string, id: string, payload: Partial<import('./advancedTypes').CounsellingAppointment>) {
    return requestJson<{ appointment: import('./advancedTypes').CounsellingAppointment }>(
      `/api/admin/appointments/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },

  deleteAppointment(token: string, id: string) {
    return requestJson<{ ok: boolean }>(
      `/api/admin/appointments/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token,
    );
  },

  createSuccessStory(token: string, payload: Partial<import('./advancedTypes').SuccessStory>) {
    return requestJson<{ story: import('./advancedTypes').SuccessStory }>(
      '/api/admin/success-stories',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  updateSuccessStory(token: string, id: string, payload: Partial<import('./advancedTypes').SuccessStory>) {
    return requestJson<{ story: import('./advancedTypes').SuccessStory }>(
      `/api/admin/success-stories/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },

  deleteSuccessStory(token: string, id: string) {
    return requestJson<{ ok: boolean }>(
      `/api/admin/success-stories/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token,
    );
  },

  uploadProspectus(
    token: string,
    payload: { title: string; academicYear: string; description: string; published: boolean; dataUrl: string },
  ) {
    return requestJson<{ prospectus: import('./advancedTypes').ProspectusRecord }>(
      '/api/admin/prospectuses',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  },

  updateProspectus(token: string, id: string, payload: Partial<import('./advancedTypes').ProspectusRecord>) {
    return requestJson<{ prospectus: import('./advancedTypes').ProspectusRecord }>(
      `/api/admin/prospectuses/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },

  deleteProspectus(token: string, id: string) {
    return requestJson<{ ok: boolean }>(
      `/api/admin/prospectuses/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token,
    );
  },

  updateAdminSettings(token: string, payload: Partial<import('./advancedTypes').SiteSettings>) {
    return requestJson<{ siteSettings: import('./advancedTypes').SiteSettings }>(
      '/api/admin/settings',
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },

  updateFacultyVideo(
    token: string,
    id: string,
    payload: {
      videoUrl?: string | null;
      videoThumbnailUrl?: string | null;
      videoDescription?: string;
      videoPublished?: boolean;
    },
  ) {
    return requestJson<{ faculty: FacultyMember }>(
      `/api/admin/faculty/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  },
};
