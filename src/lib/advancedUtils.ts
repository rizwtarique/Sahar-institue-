import { z } from 'zod';
import type {
  AdmissionsAnalyticsReport,
  AnalyticsFilter,
  CrmEnquiryStatus,
  ExamCategory,
  SuccessStory,
} from './advancedTypes.js';

export const ENQUIRY_STATUS_OPTIONS: Array<{ value: CrmEnquiryStatus; label: string }> = [
  { value: 'new', label: 'Pending' },
  { value: 'contacted', label: 'Called' },
  { value: 'interested', label: 'Interested' },
  { value: 'counselling', label: 'Counselling Scheduled' },
  { value: 'admitted', label: 'Admitted' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'closed', label: 'Done' },
];

export const ENQUIRY_STATUS_LABELS: Record<string, string> = Object.fromEntries(
  ENQUIRY_STATUS_OPTIONS.map((o) => [o.value, o.label]),
);

export function isEnquiryDone(status: string): boolean {
  return status === 'closed';
}

export const STORY_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  pending_verification: 'Pending Verification',
  verified: 'Verified',
  published: 'Published',
};

export interface SafeVideoEmbed {
  provider: 'youtube' | 'vimeo';
  videoId: string;
  embedUrl: string;
  thumbnailUrl: string;
  watchUrl: string;
}

/**
 * Strict allowlist parser for privacy-enhanced YouTube and Vimeo embeds.
 * Auto-prefixes missing https:// for known video hosts, supports /live/, /shorts/, /embed/,
 * watch?v=, youtu.be/, and rejects javascript:, data:, arbitrary iframes, and untrusted hosts.
 */
export function parseSafeVideoEmbed(rawUrl: string | null | undefined): SafeVideoEmbed | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let trimmed = rawUrl.trim();
  if (!trimmed || /[<>"'\s]/.test(trimmed)) return null;

  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // YouTube variants
  if (host === 'youtu.be') {
    const id = parsed.pathname.slice(1).split('/')[0] || '';
    if (/^[A-Za-z0-9_-]{11}$/.test(id)) {
      return {
        provider: 'youtube',
        videoId: id,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
        thumbnailUrl: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
        watchUrl: `https://www.youtube.com/watch?v=${id}`,
      };
    }
    return null;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    let id = '';
    if (parsed.pathname === '/watch') {
      id = parsed.searchParams.get('v') || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      id = parsed.pathname.slice('/embed/'.length).split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      id = parsed.pathname.slice('/shorts/'.length).split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/live/')) {
      id = parsed.pathname.slice('/live/'.length).split('/')[0] || '';
    }
    if (/^[A-Za-z0-9_-]{11}$/.test(id)) {
      return {
        provider: 'youtube',
        videoId: id,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
        thumbnailUrl: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
        watchUrl: `https://www.youtube.com/watch?v=${id}`,
      };
    }
    return null;
  }

  // Vimeo variants
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/|channels\/[^/]+\/)?(\d{6,12})/);
    if (match && match[1]) {
      const id = match[1];
      return {
        provider: 'vimeo',
        videoId: id,
        embedUrl: `https://player.vimeo.com/video/${id}?dnt=1`,
        thumbnailUrl: '',
        watchUrl: `https://vimeo.com/${id}`,
      };
    }
    return null;
  }

  return null;
}

export function isValidSafeVideoUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || !rawUrl.trim()) return true;
  return parseSafeVideoEmbed(rawUrl) !== null;
}

export function sanitizeSuccessStoryForPublic(story: SuccessStory): SuccessStory | null {
  if (!story.published || story.verificationStatus !== 'published' || story.isArchived) {
    return null;
  }
  if (!story.consentName) {
    return null;
  }
  const safeVideo = story.consentVideo && story.videoUrl ? parseSafeVideoEmbed(story.videoUrl) : null;
  return {
    ...story,
    imageUrl: story.consentPhoto ? story.imageUrl : null,
    imageThumbUrl: story.consentPhoto ? story.imageThumbUrl : null,
    imageBlurUrl: story.consentPhoto ? story.imageBlurUrl : null,
    rankText: story.consentRank ? story.rankText : '',
    percentile: story.consentRank ? story.percentile : '',
    videoUrl: safeVideo ? safeVideo.watchUrl : null,
    verificationEvidence: '', // Never expose internal evidence notes publicly
  };
}

export const successStorySchema = z.object({
  studentName: z.string().trim().min(2, 'Enter student name.').max(100),
  examType: z.enum(['JEE', 'NEET', 'OTHER']).default('JEE'),
  academicYear: z.coerce.number().int().min(2000).max(2100),
  rankText: z.string().trim().max(80).optional().default(''),
  percentile: z.string().trim().max(40).optional().default(''),
  instituteSelection: z.string().trim().max(120).optional().default(''),
  achievementTitle: z.string().trim().min(3, 'Enter an achievement title.').max(140),
  description: z.string().trim().max(1200).optional().default(''),
  imageUrl: z.string().trim().max(600).nullable().optional().default(null),
  imageThumbUrl: z.string().trim().max(600).nullable().optional().default(null),
  imageBlurUrl: z.string().trim().max(4096).nullable().optional().default(null),
  videoUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .default(null)
    .refine((v) => isValidSafeVideoUrl(v), 'Enter a valid YouTube or Vimeo video link.'),
  verificationStatus: z
    .enum(['draft', 'pending_verification', 'verified', 'published'])
    .default('draft'),
  verificationEvidence: z.string().trim().max(500).optional().default(''),
  consentName: z.boolean().default(false),
  consentPhoto: z.boolean().default(false),
  consentRank: z.boolean().default(false),
  consentVideo: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  isArchived: z.boolean().default(false),
  published: z.boolean().default(false),
  displayOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const appointmentSchema = z.object({
  enquiryId: z.string().trim().nullable().optional().default(null),
  studentName: z.string().trim().min(2, 'Enter student name.').max(100),
  phone: z.string().trim().min(10, 'Enter a valid phone number.').max(20),
  program: z.enum(['JEE', 'NEET', 'OTHER']).default('JEE'),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid appointment date.'),
  appointmentTime: z.string().trim().min(2, 'Choose a time slot.').max(40),
  counsellor: z.string().trim().max(100).optional().default(''),
  status: z
    .enum(['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'])
    .optional()
    .default('scheduled'),
  notes: z.string().trim().max(600).optional().default(''),
  reminderScheduledAt: z.string().trim().nullable().optional().default(null),
});

export const siteSettingsSchema = z.object({
  googleReviewsUrl: z.string().trim().max(500).optional().default(''),
  googleReviewsVisible: z.boolean().optional().default(true),
  googleReviewsHiddenIds: z.array(z.string().trim().max(120)).max(200).optional().default([]),
  counsellors: z.array(z.string().trim().min(1).max(80)).max(50).optional().default([]),
});

export const facultyVideoUpdateSchema = z.object({
  videoUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine((v) => isValidSafeVideoUrl(v), 'Enter a valid YouTube or Vimeo video URL.'),
  videoThumbnailUrl: z.string().trim().max(600).nullable().optional(),
  videoDescription: z.string().trim().max(600).optional(),
  videoPublished: z.boolean().optional(),
});

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function resolveAnalyticsRange(
  filter: AnalyticsFilter,
  now: Date = new Date(),
): { start: Date; end: Date; startDate: string; endDate: string; label: string } {
  const todayStr = toIsoDate(now);
  const startOfDay = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
  const endOfDay = (iso: string) => new Date(`${iso}T23:59:59.999Z`);

  switch (filter.preset) {
    case 'today':
      return {
        start: startOfDay(todayStr),
        end: endOfDay(todayStr),
        startDate: todayStr,
        endDate: todayStr,
        label: 'Today',
      };
    case '7d': {
      const s = new Date(now.getTime() - 6 * 86_400_000);
      const sd = toIsoDate(s);
      return { start: startOfDay(sd), end: endOfDay(todayStr), startDate: sd, endDate: todayStr, label: 'Last 7 days' };
    }
    case '30d': {
      const s = new Date(now.getTime() - 29 * 86_400_000);
      const sd = toIsoDate(s);
      return { start: startOfDay(sd), end: endOfDay(todayStr), startDate: sd, endDate: todayStr, label: 'Last 30 days' };
    }
    case '3m': {
      const s = new Date(now.getTime() - 89 * 86_400_000);
      const sd = toIsoDate(s);
      return { start: startOfDay(sd), end: endOfDay(todayStr), startDate: sd, endDate: todayStr, label: 'Last 3 months' };
    }
    case 'custom': {
      const sd = filter.startDate && /^\d{4}-\d{2}-\d{2}$/.test(filter.startDate) ? filter.startDate : `${todayStr.slice(0, 7)}-01`;
      const ed = filter.endDate && /^\d{4}-\d{2}-\d{2}$/.test(filter.endDate) ? filter.endDate : todayStr;
      return { start: startOfDay(sd), end: endOfDay(ed), startDate: sd, endDate: ed, label: `${sd} to ${ed}` };
    }
    case 'month':
    default: {
      const sd = `${todayStr.slice(0, 7)}-01`;
      return { start: startOfDay(sd), end: endOfDay(todayStr), startDate: sd, endDate: todayStr, label: 'This month' };
    }
  }
}

export interface AnalyticsEnquiryInput {
  id: string;
  program: string;
  status: string;
  sourcePage?: string;
  enquirySource?: string;
  isTestOrArchived?: boolean;
  createdAt: string;
}

export function computeAdmissionsAnalytics(
  enquiries: AnalyticsEnquiryInput[],
  filter: AnalyticsFilter = { preset: '30d' },
  now: Date = new Date(),
): AdmissionsAnalyticsReport {
  const range = resolveAnalyticsRange(filter, now);
  const todayStr = toIsoDate(now);
  const monthPrefix = todayStr.slice(0, 7);

  let excludedCount = 0;
  const validAll = enquiries.filter((e) => {
    if (e.isTestOrArchived) {
      excludedCount += 1;
      return false;
    }
    return true;
  });

  const inRange = validAll.filter((e) => {
    const t = Date.parse(e.createdAt);
    if (!Number.isFinite(t)) return false;
    return t >= range.start.getTime() && t <= range.end.getTime();
  });

  const totalEnquiriesThisMonth = validAll.filter((e) => e.createdAt.startsWith(monthPrefix)).length;
  const jeeEnquiries = inRange.filter((e) => e.program === 'JEE').length;
  const neetEnquiries = inRange.filter((e) => e.program === 'NEET').length;
  const otherEnquiries = inRange.length - jeeEnquiries - neetEnquiries;
  const doneEnquiries = inRange.filter((e) => isEnquiryDone(e.status)).length;
  const pendingEnquiries = inRange.length - doneEnquiries;
  const confirmedAdmissions = inRange.filter((e) => e.status === 'admitted').length;
  const conversionRate =
    inRange.length > 0 ? Math.round((doneEnquiries / inRange.length) * 10_000) / 100 : 0;

  // Monthly trend over last 6 months (computed from real valid records)
  const monthMap = new Map<string, { month: string; total: number; jee: number; neet: number; admitted: number }>();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    monthMap.set(key, { month: label, total: 0, jee: 0, neet: 0, admitted: 0 });
  }
  for (const e of validAll) {
    const key = e.createdAt.slice(0, 7);
    const entry = monthMap.get(key);
    if (!entry) continue;
    entry.total += 1;
    if (e.program === 'JEE') entry.jee += 1;
    else if (e.program === 'NEET') entry.neet += 1;
    if (e.status === 'admitted' || isEnquiryDone(e.status)) entry.admitted += 1;
  }

  // Status distribution in selected range
  const statusCounts = new Map<string, number>();
  for (const e of inRange) {
    statusCounts.set(e.status, (statusCounts.get(e.status) || 0) + 1);
  }
  const statusDistribution = Array.from(statusCounts.entries()).map(([status, count]) => ({
    status,
    label: ENQUIRY_STATUS_LABELS[status] || status,
    count,
  }));

  // Enquiry completion funnel
  const contactedCount = inRange.filter((e) =>
    ['contacted', 'interested', 'counselling', 'admitted', 'closed'].includes(e.status),
  ).length;
  const conversionFunnel = [
    { stage: 'Enquiries', count: inRange.length },
    { stage: 'Called / Contacted', count: contactedCount },
    { stage: 'Done', count: doneEnquiries },
  ];

  // Year comparison from real records
  const yearMap = new Map<string, { year: string; enquiries: number; admitted: number }>();
  for (const e of validAll) {
    const yr = e.createdAt.slice(0, 4);
    if (!/^\d{4}$/.test(yr)) continue;
    const item = yearMap.get(yr) || { year: yr, enquiries: 0, admitted: 0 };
    item.enquiries += 1;
    if (e.status === 'admitted' || isEnquiryDone(e.status)) item.admitted += 1;
    yearMap.set(yr, item);
  }
  const academicYearComparison = Array.from(yearMap.values()).sort((a, b) => a.year.localeCompare(b.year));

  // Source breakdown
  const sourceMap = new Map<string, number>();
  for (const e of inRange) {
    const src = (e.enquirySource || e.sourcePage || 'website').trim() || 'website';
    sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
  }
  const sourceBreakdown = Array.from(sourceMap.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count);

  return {
    rangeLabel: range.label,
    startDate: range.startDate,
    endDate: range.endDate,
    totalEnquiries: inRange.length,
    totalEnquiriesThisMonth,
    jeeEnquiries,
    neetEnquiries,
    otherEnquiries,
    pendingEnquiries,
    doneEnquiries,
    confirmedAdmissions,
    conversionRate,
    excludedCount,
    monthlyTrend: Array.from(monthMap.values()),
    programComparison: [
      { name: 'JEE', count: jeeEnquiries },
      { name: 'NEET', count: neetEnquiries },
      ...(otherEnquiries > 0 ? [{ name: 'Other', count: otherEnquiries }] : []),
    ],
    conversionFunnel,
    statusDistribution,
    academicYearComparison,
    sourceBreakdown,
  };
}

export function normalizeExamCategory(value: string | undefined): ExamCategory {
  if (value === 'NEET') return 'NEET';
  if (value === 'OTHER') return 'OTHER';
  return 'JEE';
}
