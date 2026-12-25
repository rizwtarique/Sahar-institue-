import { createClient } from '@supabase/supabase-js';
import { INITIAL_COURSES, INITIAL_FACULTY, INITIAL_NOTICES } from '../../src/lib/seedData';

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(_req: unknown, res: ResLike): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');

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
        supabase.from('faculty').select('*').eq('is_published', true).order('created_at', { ascending: false }),
        supabase
          .from('public_results')
          .select('*')
          .eq('is_published', true)
          .eq('permission_confirmed', true)
          .order('created_at', { ascending: false }),
        supabase
          .from('notices')
          .select('*')
          .eq('is_published', true)
          .eq('audience', 'all')
          .order('published_at', { ascending: false }),
      ]);

      if (!coursesRes.error && !facultyRes.error && !resultsRes.error && !noticesRes.error) {
        res.status(200).json({
          courses: (
            (coursesRes.data || []).length > 0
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
              : INITIAL_COURSES.filter((c) => c.isPublished && !c.isSample)
          ).filter((c) => c.program === 'JEE' || c.program === 'NEET'),
          faculty:
            (facultyRes.data || []).length > 0
              ? (facultyRes.data || []).map((row) => ({
                  id: String(row.id),
                  displayName: String(row.display_name ?? ''),
                  subject: String(row.subject ?? ''),
                  qualification: String(row.qualification ?? ''),
                  experienceText: String(row.experience_text ?? ''),
                  photoUrl: row.photo_path ? String(row.photo_path) : null,
                  initials: String(row.display_name ?? 'FI')
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() || '')
                    .join(''),
                  bio: String(row.bio ?? ''),
                  focusAreas: [String(row.subject ?? '')].filter(Boolean),
                  isPublished: Boolean(row.is_published),
                  isSample: false,
                }))
              : INITIAL_FACULTY,
          results: (resultsRes.data || []).map((row) => ({
            id: String(row.id),
            studentDisplayName: String(row.student_display_name ?? ''),
            program: row.program || 'JEE',
            examYear: Number(row.exam_year ?? 2026),
            achievement: String(row.achievement ?? ''),
            rankOrScore: String(row.rank_or_score ?? ''),
            streamNote: 'Classroom Program',
            permissionConfirmed: Boolean(row.permission_confirmed),
            isPublished: Boolean(row.is_published),
            isSample: false,
          })),
          notices:
            (noticesRes.data || []).length > 0
              ? (noticesRes.data || []).map((row) => ({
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
      }
    } catch {
      // Fall through to clean published defaults
    }
  }

  res.status(200).json({
    courses: INITIAL_COURSES.filter((c) => c.isPublished && !c.isSample),
    faculty: INITIAL_FACULTY,
    results: [],
    notices: INITIAL_NOTICES.filter((n) => n.isPublished && n.audience === 'all'),
  });
}
