export type CrmEnquiryStatus =
  | 'new'
  | 'contacted'
  | 'interested'
  | 'counselling'
  | 'followup_required'
  | 'admitted'
  | 'not_interested'
  | 'closed';

export type ExamCategory = 'JEE' | 'NEET' | 'OTHER';
export type StoryVerificationStatus = 'draft' | 'pending_verification' | 'verified' | 'published';
export type AppointmentStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export interface SuccessStory {
  id: string;
  studentName: string;
  examType: ExamCategory;
  academicYear: number;
  rankText: string;
  percentile: string;
  instituteSelection: string;
  achievementTitle: string;
  description: string;
  imageUrl: string | null;
  imageThumbUrl?: string | null;
  imageBlurUrl?: string | null;
  videoUrl: string | null;
  verificationStatus: StoryVerificationStatus;
  verificationEvidence: string;
  verifiedAt?: string | null;
  verifiedBy?: string | null;
  consentName: boolean;
  consentPhoto: boolean;
  consentRank: boolean;
  consentVideo: boolean;
  isFeatured: boolean;
  isArchived: boolean;
  published: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CounsellingAppointment {
  id: string;
  enquiryId: string | null;
  studentName: string;
  phone: string;
  program: ExamCategory;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string;
  counsellor: string;
  status: AppointmentStatus;
  notes: string;
  reminderScheduledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProspectusRecord {
  id: string;
  title: string;
  academicYear: string;
  description: string;
  fileUrl: string;
  filePath?: string;
  fileSizeBytes: number;
  published: boolean;
  isArchived: boolean;
  uploadedAt: string;
}

export interface GoogleReviewItem {
  id: string;
  authorName: string;
  authorUri?: string | null;
  authorPhotoUri?: string | null;
  rating: number;
  text: string;
  relativeTime: string;
  publishTime: string | null;
  googleMapsUri?: string | null;
}

export interface GoogleReviewsPayload {
  configured: boolean;
  visible: boolean;
  status: 'ok' | 'unconfigured' | 'error' | 'hidden';
  reviewsUrl: string;
  placeId?: string | null;
  placeName?: string | null;
  rating: number | null;
  totalReviews: number | null;
  reviews: GoogleReviewItem[];
  message?: string;
}

export interface SiteSettings {
  googleReviewsUrl: string;
  googleReviewsVisible: boolean;
  googleReviewsHiddenIds: string[];
  counsellors: string[];
  updatedAt?: string;
}

export type AnalyticsRangePreset = 'today' | '7d' | '30d' | 'month' | '3m' | 'custom';

export interface AnalyticsFilter {
  preset: AnalyticsRangePreset;
  startDate?: string;
  endDate?: string;
}

export interface AdmissionsAnalyticsReport {
  rangeLabel: string;
  startDate: string;
  endDate: string;
  totalEnquiries: number;
  totalEnquiriesThisMonth: number;
  jeeEnquiries: number;
  neetEnquiries: number;
  otherEnquiries: number;
  pendingEnquiries: number;
  doneEnquiries: number;
  confirmedAdmissions: number;
  conversionRate: number;
  excludedCount: number;
  monthlyTrend: Array<{ month: string; total: number; jee: number; neet: number; admitted: number }>;
  programComparison: Array<{ name: string; count: number }>;
  conversionFunnel: Array<{ stage: string; count: number }>;
  statusDistribution: Array<{ status: string; label: string; count: number }>;
  academicYearComparison: Array<{ year: string; enquiries: number; admitted: number }>;
  sourceBreakdown: Array<{ source: string; count: number }>;
}

export interface PublicExtrasData {
  successStories: SuccessStory[];
  prospectus: ProspectusRecord | null;
  googleReviews: GoogleReviewsPayload;
}

export interface AdminCrmPayload {
  appointments: CounsellingAppointment[];
  successStories: SuccessStory[];
  prospectuses: ProspectusRecord[];
  siteSettings: SiteSettings;
  googleReviewsStatus: { configured: boolean; missingVars: string[]; reviewsUrl: string };
  storageMode: 'supabase' | 'local';
  migrationNote?: string;
}
