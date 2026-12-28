import { createClient } from '@supabase/supabase-js';
import { INITIAL_COURSES, INITIAL_FACULTY, INITIAL_NOTICES } from '../../src/lib/seedData.js';
import { sortFacultyList, sortResultsList } from '../../src/lib/validation.js';

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function makeInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'SI'
  );
}

export default async function handler(_req: unknown, res: ResLike): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Short CDN TTL so CMS edits propagate quickly while still caching bursts
  res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');

  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).trim();
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();

  if (supabaseUrl && secretKey) {
    try {
      const supabase = createClient(supabaseUrl, secretKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const [coursesRes, facultyRes, resultsRes, noticesRes] = await Promise.all([
        supabase.from('courses').select('*').eq('is_published', true).order('created_at', { ascending: false }),
        supabase.from('faculty').select('*').eq('is_published', true),
        supabase
          .from('public_results')
          .select('*')
          .eq('is_published', true)
          .eq('permission_confirmed', true),
        supabase
          .from('notices')
          .select('*')
          .eq('is_published', true)
          .eq('audience', 'all')
          .order('published_at', { ascending: false }),
      ]);

      const coursesList = !coursesRes.error && (coursesRes.data || []).length > 0
        ? (coursesRes.data || []).map((row) => ({
            id: String(row.id),
            slug: String(row.slug ?? 'jee'),
            name: String(row.name ?? ''),
            program: row.program || 'JEE',
            targetClass: String(row.target_class ?? ''),
            duration: String(row.duration ?? ''),
            subjects: Array.isArray(row.subjects) ? row.subjects.map(String) : [],
            weeklyHours: '18 hrs / week',
            mode: 'Offline Classroom · Batla House',
            description: String(row.description ?? ''),
            highlights: [
              'Direct offline classroom lectures',
              'Daily practice sheets and review sessions',
              'Periodic mock assessments',
            ],
            batches: [],
            isPublished: Boolean(row.is_published),
            isSample: false,
          }))
        : INITIAL_COURSES.filter((c) => c.isPublished && !c.isSample);

      const facultyRows = !facultyRes.error
        ? (facultyRes.data || []).filter((row) => !Boolean(row.is_archived))
        : [];
      const mappedFaculty = !facultyRes.error
        ? sortFacultyList(
            facultyRows.map((row) => {
              const displayName = String(row.display_name ?? '');
              return {
                id: String(row.id),
                displayName,
                subject: String(row.subject ?? ''),
                designation: String(row.designation ?? ''),
                qualification: String(row.qualification ?? ''),
                experienceText: String(row.experience_text ?? ''),
                photoUrl: row.photo_path ? String(row.photo_path) : null,
                photoDetailUrl: row.photo_detail_url ? String(row.photo_detail_url) : row.photo_path ? String(row.photo_path) : null,
                photoThumbUrl: row.photo_thumb_url ? String(row.photo_thumb_url) : row.photo_path ? String(row.photo_path) : null,
                photoBlurUrl: row.photo_blur ? String(row.photo_blur) : null,
                initials: makeInitials(displayName),
                bio: String(row.bio ?? ''),
                achievements: String(row.achievements ?? ''),
                focusAreas: [String(row.subject ?? '')].filter(Boolean),
                displayOrder: Number(row.display_order ?? 0),
                isArchived: false,
                isPublished: Boolean(row.is_published),
                isSample: false,
                videoUrl: row.video_url ? String(row.video_url) : null,
                videoThumbnailUrl: row.video_thumbnail_url ? String(row.video_thumbnail_url) : null,
                videoDescription: row.video_description ? String(row.video_description) : '',
                videoPublished: Boolean(row.video_published),
                createdAt: String(row.created_at ?? ''),
                updatedAt: String(row.updated_at ?? row.created_at ?? ''),
              };
            }),
          )
        : sortFacultyList(INITIAL_FACULTY.filter((f) => f.isPublished && !f.isArchived && !f.isSample));

      const resultRows = !resultsRes.error
        ? (resultsRes.data || []).filter((row) => !Boolean(row.is_archived))
        : [];
      const mappedResults = sortResultsList(
        resultRows.map((row) => ({
          id: String(row.id),
          studentDisplayName: String(row.student_display_name ?? ''),
          program: (row.program === 'NEET' ? 'NEET' : 'JEE') as 'JEE' | 'NEET',
          examYear: Number(row.exam_year ?? 2026),
          achievement: String(row.achievement ?? ''),
          rankOrScore: String(row.rank_or_score ?? ''),
          percentile: String(row.percentile ?? ''),
          streamNote: String(row.stream_note ?? 'Classroom Program'),
          course: row.course ? String(row.course) : '',
          academicSession: row.academic_session ? String(row.academic_session) : '',
          achievementTitle: row.achievement_title ? String(row.achievement_title) : '',
          achievementBadge: row.achievement_badge ? String(row.achievement_badge) : '',
          successStory: row.success_story ? String(row.success_story) : '',
          preparationJourney: row.preparation_journey ? String(row.preparation_journey) : '',
          photoUrl: row.photo_path ? String(row.photo_path) : null,
          photoDetailUrl: row.photo_detail_url ? String(row.photo_detail_url) : row.photo_path ? String(row.photo_path) : null,
          photoThumbUrl: row.photo_thumb_url ? String(row.photo_thumb_url) : row.photo_path ? String(row.photo_path) : null,
          photoBlurUrl: row.photo_blur ? String(row.photo_blur) : null,
          displayOrder: Number(row.display_order ?? 0),
          isArchived: false,
          permissionConfirmed: Boolean(row.permission_confirmed),
          isPublished: Boolean(row.is_published),
          isSample: false,
          createdAt: String(row.created_at ?? ''),
          updatedAt: String(row.updated_at ?? row.created_at ?? ''),
        })),
      );

      const publicNotices = !noticesRes.error
        ? (noticesRes.data || []).filter((row) => !row.batch_id)
        : [];

      res.status(200).json({
        courses: coursesList.filter((c) => c.program === 'JEE' || c.program === 'NEET'),
        faculty: mappedFaculty.length > 0 ? mappedFaculty : INITIAL_FACULTY,
        results: mappedResults,
        notices:
          publicNotices.length > 0
            ? publicNotices.map((row) => ({
                id: String(row.id),
                title: String(row.title ?? ''),
                body: String(row.body ?? ''),
                audience: row.audience || 'all',
                publishedAt: String(row.published_at ?? row.created_at ?? ''),
                isPublished: Boolean(row.is_published),
              }))
            : INITIAL_NOTICES.filter((n) => n.isPublished && n.audience === 'all'),
      });
      return;
    } catch {
      // Fall through to clean published defaults
    }
  }

  res.status(200).json({
    courses: INITIAL_COURSES.filter((c) => c.isPublished && !c.isSample),
    faculty: sortFacultyList(INITIAL_FACULTY.filter((f) => f.isPublished && !f.isArchived && !f.isSample)),
    results: [],
    notices: INITIAL_NOTICES.filter((n) => n.isPublished && n.audience === 'all'),
  });
}
