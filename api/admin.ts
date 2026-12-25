import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildAdminCookie,
  buildClearAdminCookie,
  createServiceSupabase,
  extractAuthToken,
  getSupabaseConfig,
  isCsrfSafeForCookieMutation,
  isHttpsRequest,
  isSupabaseAuthConfigured,
  revokeSession,
  safeEqualStrings,
  signAdminToken,
  verifyAdminToken,
  verifySupabaseAdminCredentials,
  type AdminSessionPayload,
} from '../lib/serverAuth.js';
import type { MediaFolder } from '../lib/mediaService.js';
import {
  courseCreateSchema,
  enquiryUpdateSchema,
  externalImageUrlSchema,
  facultyCreateSchema,
  facultyUpdateSchema,
  noticeCreateSchema,
  resultCreateSchema,
  resultUpdateSchema,
  sortFacultyList,
  sortResultsList,
} from '../src/lib/validation.js';
import { INITIAL_COURSES, INITIAL_FACULTY, INITIAL_NOTICES } from '../src/lib/seedData.js';

interface ReqLike {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
  headersSent?: boolean;
}

async function safeDeleteMediaAssets(urls: Array<string | null | undefined>): Promise<void> {
  const valid = urls.filter((u): u is string => typeof u === 'string' && u.length > 0);
  if (valid.length === 0) return;
  try {
    const { deleteStoredImageAssets } = await import('../lib/mediaService.js');
    await deleteStoredImageAssets(valid);
  } catch (err) {
    console.error('Media cleanup skipped:', (err as Error).message);
  }
}

function parseRoute(req: ReqLike): string {
  const qRoute = req.query?.route;
  if (typeof qRoute === 'string' && qRoute.trim()) {
    return qRoute.replace(/^\/+|\/+$/g, '');
  }
  if (Array.isArray(qRoute) && qRoute.length > 0) {
    return qRoute.join('/').replace(/^\/+|\/+$/g, '');
  }
  const url = req.url || '';
  const pathOnly = url.split('?')[0];
  return pathOnly.replace(/^\/api\/admin\/?/, '').replace(/\/+$/, '');
}

function getBody(req: ReqLike): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof req.body === 'object') return req.body as Record<string, unknown>;
  return {};
}

function makeInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'SI'
  );
}

async function writeAuditLog(
  supabase: SupabaseClient | null,
  session: AdminSessionPayload | null,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string,
) {
  if (!supabase) return;
  try {
    await supabase.from('audit_logs').insert({
      actor_id: session?.provider === 'supabase' ? session.sub : null,
      actor_role: 'admin',
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      metadata: session?.email ? { email: session.email } : {},
    });
  } catch {
    // Non-fatal if audit_logs migration has not been applied yet
  }
}

function mapEnquiry(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    studentName: String(row.student_name ?? ''),
    parentName: String(row.parent_name ?? ''),
    phone: String(row.phone ?? ''),
    program: (row.program === 'NEET' ? 'NEET' : 'JEE') as 'JEE' | 'NEET',
    currentClass: String(row.current_class ?? ''),
    preferredCallbackTime: String(row.preferred_callback_time ?? ''),
    consentToContact: Boolean(row.consent_to_contact),
    status: String(row.status ?? 'new'),
    sourcePage: String(row.source_page ?? '/'),
    adminNotes: String(row.admin_notes ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapCourse(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    slug: String(row.slug ?? 'jee'),
    name: String(row.name ?? ''),
    program: (row.program === 'NEET' ? 'NEET' : 'JEE') as 'JEE' | 'NEET',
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
  };
}

function mapFaculty(row: Record<string, unknown>) {
  const displayName = String(row.display_name ?? '');
  const photoUrl = row.photo_path ? String(row.photo_path) : null;
  return {
    id: String(row.id),
    displayName,
    subject: String(row.subject ?? ''),
    designation: String(row.designation ?? ''),
    qualification: String(row.qualification ?? ''),
    experienceText: String(row.experience_text ?? ''),
    photoUrl,
    photoDetailUrl: row.photo_detail_url ? String(row.photo_detail_url) : photoUrl,
    photoThumbUrl: row.photo_thumb_url ? String(row.photo_thumb_url) : photoUrl,
    photoBlurUrl: row.photo_blur ? String(row.photo_blur) : null,
    initials: makeInitials(displayName),
    bio: String(row.bio ?? ''),
    achievements: String(row.achievements ?? ''),
    focusAreas: [String(row.subject ?? '')].filter(Boolean),
    displayOrder: Number(row.display_order ?? 0),
    isArchived: Boolean(row.is_archived),
    isPublished: Boolean(row.is_published),
    isSample: false,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? row.created_at ?? ''),
  };
}

function mapResult(row: Record<string, unknown>) {
  const photoUrl = row.photo_path ? String(row.photo_path) : null;
  return {
    id: String(row.id),
    studentDisplayName: String(row.student_display_name ?? ''),
    program: (row.program === 'NEET' ? 'NEET' : 'JEE') as 'JEE' | 'NEET',
    examYear: Number(row.exam_year ?? 2026),
    achievement: String(row.achievement ?? ''),
    rankOrScore: String(row.rank_or_score ?? ''),
    percentile: String(row.percentile ?? ''),
    streamNote: String(row.stream_note ?? 'Classroom Program'),
    photoUrl,
    photoDetailUrl: row.photo_detail_url ? String(row.photo_detail_url) : photoUrl,
    photoThumbUrl: row.photo_thumb_url ? String(row.photo_thumb_url) : photoUrl,
    photoBlurUrl: row.photo_blur ? String(row.photo_blur) : null,
    displayOrder: Number(row.display_order ?? 0),
    isArchived: Boolean(row.is_archived),
    permissionConfirmed: Boolean(row.permission_confirmed),
    isPublished: Boolean(row.is_published),
    isSample: false,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? row.created_at ?? ''),
  };
}

function mapNotice(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    audience: String(row.audience ?? 'all'),
    publishedAt: String(row.published_at ?? row.created_at ?? new Date().toISOString()),
    isPublished: Boolean(row.is_published),
  };
}

function mapAudit(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    actorRole: row.actor_role === 'system' ? 'system' : 'admin',
    action: String(row.action ?? ''),
    entityType: String(row.entity_type ?? ''),
    entityId: row.entity_id ? String(row.entity_id) : null,
    summary: String(row.summary ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function authenticate(headers: Record<string, string | string[] | undefined>): {
  session: AdminSessionPayload | null;
  source: 'bearer' | 'cookie' | null;
} {
  const { token, source } = extractAuthToken(headers);
  const session = verifyAdminToken(token);
  if (!session) return { session: null, source: null };
  return { session, source };
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  try {
    const headers = req.headers || {};
    const method = (req.method || 'GET').toUpperCase();
    const route = parseRoute(req);
    const secureCookie = isHttpsRequest(headers);
    const { adminPasscode, adminEmail } = getSupabaseConfig();
    const supabaseAuthEnabled = isSupabaseAuthConfigured();

  // Public auth status endpoint
  if (method === 'GET' && route === 'auth/status') {
    const passcodeEnabled = Boolean(adminPasscode);
    res.status(200).json({
      setupRequired: !passcodeEnabled && !supabaseAuthEnabled,
      envConfigured: passcodeEnabled,
      supabaseAuthEnabled,
      adminEmailHint: supabaseAuthEnabled ? adminEmail : undefined,
    });
    return;
  }

  // Session check endpoint (used to preserve authenticated session across page refreshes)
  if (method === 'GET' && route === 'auth/me') {
    const { session } = authenticate(headers);
    if (!session) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.status(200).json({
      authenticated: true,
      role: 'admin',
      email: session.email,
      provider: session.provider,
    });
    return;
  }

  // Sign out endpoint (revokes session ID + clears HttpOnly cookie)
  if (method === 'POST' && route === 'auth/logout') {
    const { session, source } = authenticate(headers);
    if (session && source === 'cookie' && !isCsrfSafeForCookieMutation(method, headers)) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
    if (session) {
      revokeSession(session.jti, session.exp);
      const supabase = createServiceSupabase();
      await writeAuditLog(supabase, session, 'admin.logout', 'auth', session.sub, 'Admin signed out');
    }
    res.setHeader('Set-Cookie', buildClearAdminCookie(secureCookie));
    res.status(200).json({ ok: true });
    return;
  }

  // First-run setup is disabled in serverless mode; configure secrets via Supabase/Vercel
  if (method === 'POST' && route === 'auth/setup') {
    res.status(409).json({
      error:
        'Configure ADMIN_PASSCODE or create an administrator user in Supabase Auth via Vercel Environment Variables.',
    });
    return;
  }

  // Administrator login endpoint (supports Supabase Auth email+password OR server ADMIN_PASSCODE)
  if (method === 'POST' && route === 'auth/login') {
    const body = getBody(req);
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!password) {
      res.status(400).json({ error: 'Enter your administrator password.' });
      return;
    }

    let sessionInfo: { sub: string; email: string; provider: 'supabase' | 'passcode' } | null = null;

    if (email) {
      const check = await verifySupabaseAdminCredentials(email, password);
      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }
      sessionInfo = { sub: check.userId, email: check.email, provider: 'supabase' };
    } else if (adminPasscode && safeEqualStrings(password, adminPasscode)) {
      sessionInfo = { sub: 'admin', email: adminEmail, provider: 'passcode' };
    } else if (supabaseAuthEnabled) {
      const check = await verifySupabaseAdminCredentials(adminEmail, password);
      if (!check.ok) {
        res.status(check.status).json({
          error: check.status === 401 ? 'Incorrect administrator passcode.' : check.error,
        });
        return;
      }
      sessionInfo = { sub: check.userId, email: check.email, provider: 'supabase' };
    } else if (adminPasscode) {
      res.status(401).json({ error: 'Incorrect administrator passcode.' });
      return;
    } else {
      res.status(409).json({
        error:
          'No admin passcode is set on this deployment. Sign in with your Supabase administrator email and password, or configure ADMIN_PASSCODE in Vercel.',
      });
      return;
    }

    const { token } = signAdminToken(sessionInfo);
    res.setHeader('Set-Cookie', buildAdminCookie(token, secureCookie));
    const supabase = createServiceSupabase();
    await writeAuditLog(
      supabase,
      {
        ...sessionInfo,
        role: 'admin',
        jti: 'login',
        exp: Date.now() + 60_000,
      },
      'admin.login',
      'auth',
      sessionInfo.sub,
      `Admin signed in via ${sessionInfo.provider}`,
    );

    res.status(200).json({
      token,
      role: 'admin',
      email: sessionInfo.email,
      provider: sessionInfo.provider,
    });
    return;
  }

  // Everything below requires verified server-side admin authentication
  const { session, source } = authenticate(headers);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (source === 'cookie' && !isCsrfSafeForCookieMutation(method, headers)) {
    res.status(403).json({ error: 'Cross-origin state-changing request blocked.' });
    return;
  }

  // Media routes lazily import mediaService (sharp) so auth routes never load native image binaries
  if (route === 'media/upload' && method === 'POST') {
    const body = getBody(req);
    const folder = body.folder === 'results' ? 'results' : body.folder === 'faculty' ? 'faculty' : null;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
    if (!folder || !dataUrl) {
      res.status(400).json({ error: 'Select a valid PNG, JPEG, or WebP image file.' });
      return;
    }
    try {
      const { decodeBase64Image, processAndStoreImage } = await import('../lib/mediaService.js');
      const { buffer, declaredMime } = decodeBase64Image(dataUrl);
      const asset = await processAndStoreImage({ buffer, declaredMime, folder: folder as MediaFolder });
      const supabaseClient = createServiceSupabase();
      await writeAuditLog(
        supabaseClient,
        session,
        'media.uploaded',
        folder,
        asset.assetId,
        `Uploaded optimized WebP (${Math.round(asset.cardBytes / 1024)} KB card / ${Math.round(asset.thumbBytes / 1024)} KB thumb)`,
      );
      res.status(201).json({ asset });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || 'Image upload failed.' });
    }
    return;
  }

  if (route === 'media/import-url' && method === 'POST') {
    const parsed = externalImageUrlSchema.safeParse(getBody(req));
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Enter a valid public HTTPS image URL.',
      });
      return;
    }
    try {
      const { fetchSafeExternalImage, processAndStoreImage } = await import('../lib/mediaService.js');
      const { buffer, mimeType } = await fetchSafeExternalImage(parsed.data.url);
      const asset = await processAndStoreImage({
        buffer,
        declaredMime: mimeType,
        folder: parsed.data.folder,
      });
      const supabaseClient = createServiceSupabase();
      await writeAuditLog(
        supabaseClient,
        session,
        'media.imported',
        parsed.data.folder,
        asset.assetId,
        `Imported and optimized external image to ${Math.round(asset.cardBytes / 1024)} KB WebP`,
      );
      res.status(201).json({ asset });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || 'Unable to import external image URL.' });
    }
    return;
  }

  if (route === 'media' && method === 'DELETE') {
    const body = getBody(req);
    const urls = Array.isArray(body.urls) ? body.urls.filter((u): u is string => typeof u === 'string') : [];
    if (urls.length > 0) {
      await safeDeleteMediaAssets(urls);
    }
    res.status(200).json({ ok: true });
    return;
  }

  const supabase = createServiceSupabase();
  if (!supabase) {
    res.status(503).json({
      error:
        'Database storage is not configured on this serverless deployment. Configure server database credentials in Vercel.',
    });
    return;
  }

  // GET /api/admin/overview
  if (method === 'GET' && route === 'overview') {
    try {
      const [enqRes, coursesRes, facultyRes, resultsRes, noticesRes, auditRes] = await Promise.all([
        supabase.from('enquiries').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('courses').select('*').order('created_at', { ascending: false }),
        supabase.from('faculty').select('*').order('created_at', { ascending: false }),
        supabase.from('public_results').select('*').order('created_at', { ascending: false }),
        supabase.from('notices').select('*').order('created_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
      ]);

      res.status(200).json({
        enquiries: enqRes.error ? [] : (enqRes.data || []).map(mapEnquiry),
        courses:
          coursesRes.error || (coursesRes.data || []).length === 0
            ? INITIAL_COURSES
            : (coursesRes.data || []).map(mapCourse),
        faculty:
          facultyRes.error || (facultyRes.data || []).length === 0
            ? sortFacultyList(INITIAL_FACULTY)
            : sortFacultyList((facultyRes.data || []).map(mapFaculty)),
        results: resultsRes.error ? [] : sortResultsList((resultsRes.data || []).map(mapResult)),
        notices:
          noticesRes.error || (noticesRes.data || []).length === 0
            ? INITIAL_NOTICES
            : (noticesRes.data || []).map(mapNotice),
        auditLogs: auditRes.error ? [] : (auditRes.data || []).map(mapAudit),
        storageMode: 'supabase',
      });
      return;
    } catch {
      res.status(500).json({ error: 'Unable to load admin overview from Supabase.' });
      return;
    }
  }

  // GET /api/admin/audit-logs
  if (method === 'GET' && route === 'audit-logs') {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      res.status(200).json({ auditLogs: [] });
      return;
    }
    res.status(200).json({ auditLogs: (data || []).map(mapAudit) });
    return;
  }

  const parts = route.split('/').filter(Boolean);
  const resource = parts[0];
  const itemId = parts[1];

  // Enquiries PATCH / DELETE
  if (resource === 'enquiries' && itemId) {
    if (method === 'PATCH') {
      const parsed = enquiryUpdateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid enquiry update.' });
        return;
      }
      const patch: Record<string, unknown> = {};
      if (parsed.data.status) patch.status = parsed.data.status;
      if (typeof parsed.data.adminNotes === 'string') patch.admin_notes = parsed.data.adminNotes;
      const { data, error } = await supabase
        .from('enquiries')
        .update(patch)
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(404).json({ error: 'Enquiry not found.' });
        return;
      }
      await writeAuditLog(
        supabase,
        session,
        'enquiry.updated',
        'enquiry',
        itemId,
        `Updated enquiry status${parsed.data.status ? ` to ${parsed.data.status}` : ''}`,
      );
      res.status(200).json({ enquiry: mapEnquiry(data) });
      return;
    }
    if (method === 'DELETE') {
      const { error } = await supabase.from('enquiries').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: 'Failed to delete enquiry.' });
        return;
      }
      await writeAuditLog(supabase, session, 'enquiry.deleted', 'enquiry', itemId, `Deleted enquiry ${itemId}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // Courses POST / PATCH
  if (resource === 'courses') {
    if (method === 'POST' && !itemId) {
      const parsed = courseCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: 'Check course details and try again.' });
        return;
      }
      const slug = `${parsed.data.program === 'NEET' ? 'neet' : 'jee'}-${crypto.randomUUID().slice(0, 6)}`;
      const { data, error } = await supabase
        .from('courses')
        .insert({
          slug,
          name: parsed.data.name,
          program: parsed.data.program,
          target_class: parsed.data.targetClass,
          duration: parsed.data.duration,
          subjects: parsed.data.subjects,
          description: parsed.data.description,
          is_published: parsed.data.isPublished,
        })
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to create course.' });
        return;
      }
      await writeAuditLog(supabase, session, 'course.created', 'course', String(data.id), `Created course: ${parsed.data.name}`);
      res.status(201).json({ course: mapCourse(data) });
      return;
    }
    if (method === 'PATCH' && itemId) {
      const body = getBody(req);
      const isPublished = Boolean(body.isPublished);
      const { data, error } = await supabase
        .from('courses')
        .update({ is_published: isPublished })
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      res.status(200).json({ course: mapCourse(data) });
      return;
    }
  }

  // Faculty POST / PATCH / DELETE
  if (resource === 'faculty') {
    if (method === 'POST' && !itemId) {
      const parsed = facultyCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check faculty details and try again.' });
        return;
      }
      const { data, error } = await supabase
        .from('faculty')
        .insert({
          display_name: parsed.data.displayName,
          subject: parsed.data.subject,
          designation: parsed.data.designation || '',
          qualification: parsed.data.qualification || '',
          experience_text: parsed.data.experienceText || '',
          bio: parsed.data.bio,
          achievements: parsed.data.achievements || '',
          photo_path: parsed.data.photoUrl || null,
          photo_detail_url: parsed.data.photoDetailUrl || null,
          photo_thumb_url: parsed.data.photoThumbUrl || null,
          photo_blur: parsed.data.photoBlurUrl || null,
          display_order: parsed.data.displayOrder ?? 0,
          is_archived: Boolean(parsed.data.isArchived),
          is_published: parsed.data.isArchived ? false : parsed.data.isPublished,
        })
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to create faculty profile. Ensure migration 0004 has been applied.' });
        return;
      }
      await writeAuditLog(supabase, session, 'faculty.created', 'faculty', String(data.id), `Added faculty: ${parsed.data.displayName}`);
      res.status(201).json({ faculty: mapFaculty(data) });
      return;
    }
    if (method === 'PATCH' && itemId) {
      const parsed = facultyUpdateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid faculty update.' });
        return;
      }
      const { data: existing } = await supabase.from('faculty').select('*').eq('id', itemId).maybeSingle();
      if (!existing) {
        res.status(404).json({ error: 'Faculty profile not found.' });
        return;
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (parsed.data.displayName !== undefined) patch.display_name = parsed.data.displayName;
      if (parsed.data.subject !== undefined) patch.subject = parsed.data.subject;
      if (parsed.data.designation !== undefined) patch.designation = parsed.data.designation;
      if (parsed.data.qualification !== undefined) patch.qualification = parsed.data.qualification;
      if (parsed.data.experienceText !== undefined) patch.experience_text = parsed.data.experienceText;
      if (parsed.data.bio !== undefined) patch.bio = parsed.data.bio;
      if (parsed.data.achievements !== undefined) patch.achievements = parsed.data.achievements;
      if (parsed.data.displayOrder !== undefined) patch.display_order = parsed.data.displayOrder;
      if (parsed.data.isArchived !== undefined) {
        patch.is_archived = parsed.data.isArchived;
        if (parsed.data.isArchived) patch.is_published = false;
      }
      if (parsed.data.isPublished !== undefined) patch.is_published = parsed.data.isPublished;
      if (parsed.data.photoUrl !== undefined) {
        patch.photo_path = parsed.data.photoUrl || null;
        patch.photo_detail_url = parsed.data.photoDetailUrl ?? null;
        patch.photo_thumb_url = parsed.data.photoThumbUrl ?? null;
        patch.photo_blur = parsed.data.photoBlurUrl ?? null;
      }

      const { data, error } = await supabase
        .from('faculty')
        .update(patch)
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to update faculty profile.' });
        return;
      }
      if (parsed.data.photoUrl !== undefined && existing.photo_path && existing.photo_path !== parsed.data.photoUrl) {
        await safeDeleteMediaAssets([String(existing.photo_path), existing.photo_detail_url ? String(existing.photo_detail_url) : null, existing.photo_thumb_url ? String(existing.photo_thumb_url) : null]);
      }
      await writeAuditLog(supabase, session, 'faculty.updated', 'faculty', itemId, `Updated faculty: ${String(data.display_name)}`);
      res.status(200).json({ faculty: mapFaculty(data) });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { data: existing } = await supabase.from('faculty').select('*').eq('id', itemId).maybeSingle();
      if (!existing) {
        res.status(404).json({ error: 'Faculty profile not found.' });
        return;
      }
      const { error } = await supabase.from('faculty').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: 'Failed to delete faculty profile.' });
        return;
      }
      await safeDeleteMediaAssets([
        existing.photo_path ? String(existing.photo_path) : null,
        existing.photo_detail_url ? String(existing.photo_detail_url) : null,
        existing.photo_thumb_url ? String(existing.photo_thumb_url) : null,
      ]);
      await writeAuditLog(supabase, session, 'faculty.deleted', 'faculty', itemId, `Deleted faculty: ${String(existing.display_name)}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // Results POST / PATCH / DELETE
  if (resource === 'results') {
    if (method === 'POST' && !itemId) {
      const parsed = resultCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Check result details and permission confirmation.',
        });
        return;
      }
      const { data, error } = await supabase
        .from('public_results')
        .insert({
          student_display_name: parsed.data.studentDisplayName,
          program: parsed.data.program,
          exam_year: parsed.data.examYear,
          achievement: parsed.data.achievement || '',
          rank_or_score: parsed.data.rankOrScore,
          percentile: parsed.data.percentile || '',
          stream_note: parsed.data.streamNote || 'Classroom Program',
          photo_path: parsed.data.photoUrl || null,
          photo_detail_url: parsed.data.photoDetailUrl || null,
          photo_thumb_url: parsed.data.photoThumbUrl || null,
          photo_blur: parsed.data.photoBlurUrl || null,
          display_order: parsed.data.displayOrder ?? 0,
          is_archived: Boolean(parsed.data.isArchived),
          permission_confirmed: parsed.data.permissionConfirmed,
          is_published: parsed.data.isArchived ? false : parsed.data.isPublished,
        })
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to save result. Ensure migration 0004 has been applied.' });
        return;
      }
      await writeAuditLog(supabase, session, 'result.created', 'result', String(data.id), `Added result: ${parsed.data.studentDisplayName}`);
      res.status(201).json({ result: mapResult(data) });
      return;
    }
    if (method === 'PATCH' && itemId) {
      const parsed = resultUpdateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid result update.' });
        return;
      }
      const { data: current } = await supabase
        .from('public_results')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Result not found.' });
        return;
      }
      const nextPermission =
        parsed.data.permissionConfirmed !== undefined
          ? parsed.data.permissionConfirmed
          : Boolean(current.permission_confirmed);
      const nextArchived =
        parsed.data.isArchived !== undefined
          ? parsed.data.isArchived
          : Boolean(current.is_archived);
      const nextPublished = nextArchived
        ? false
        : parsed.data.isPublished !== undefined
          ? parsed.data.isPublished
          : Boolean(current.is_published);
      if (nextPublished && !nextPermission) {
        res.status(400).json({ error: 'Student/guardian permission must be confirmed before publishing.' });
        return;
      }
      const patch: Record<string, unknown> = {
        permission_confirmed: nextPermission,
        is_published: nextPublished,
        is_archived: nextArchived,
        updated_at: new Date().toISOString(),
      };
      if (parsed.data.studentDisplayName !== undefined) patch.student_display_name = parsed.data.studentDisplayName;
      if (parsed.data.program !== undefined) patch.program = parsed.data.program;
      if (parsed.data.examYear !== undefined) patch.exam_year = parsed.data.examYear;
      if (parsed.data.rankOrScore !== undefined) patch.rank_or_score = parsed.data.rankOrScore;
      if (parsed.data.percentile !== undefined) patch.percentile = parsed.data.percentile;
      if (parsed.data.achievement !== undefined) patch.achievement = parsed.data.achievement;
      if (parsed.data.streamNote !== undefined) patch.stream_note = parsed.data.streamNote;
      if (parsed.data.displayOrder !== undefined) patch.display_order = parsed.data.displayOrder;
      if (parsed.data.photoUrl !== undefined) {
        patch.photo_path = parsed.data.photoUrl || null;
        patch.photo_detail_url = parsed.data.photoDetailUrl ?? null;
        patch.photo_thumb_url = parsed.data.photoThumbUrl ?? null;
        patch.photo_blur = parsed.data.photoBlurUrl ?? null;
      }

      const { data, error } = await supabase
        .from('public_results')
        .update(patch)
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to update result.' });
        return;
      }
      if (parsed.data.photoUrl !== undefined && current.photo_path && current.photo_path !== parsed.data.photoUrl) {
        await safeDeleteMediaAssets([String(current.photo_path), current.photo_detail_url ? String(current.photo_detail_url) : null, current.photo_thumb_url ? String(current.photo_thumb_url) : null]);
      }
      await writeAuditLog(supabase, session, 'result.updated', 'result', itemId, `Updated result: ${String(data.student_display_name)}`);
      res.status(200).json({ result: mapResult(data) });
      return;
    }
    if (method === 'DELETE' && itemId) {
      const { data: current } = await supabase
        .from('public_results')
        .select('*')
        .eq('id', itemId)
        .maybeSingle();
      if (!current) {
        res.status(404).json({ error: 'Result not found.' });
        return;
      }
      const { error } = await supabase.from('public_results').delete().eq('id', itemId);
      if (error) {
        res.status(500).json({ error: 'Failed to delete result.' });
        return;
      }
      await safeDeleteMediaAssets([
        current.photo_path ? String(current.photo_path) : null,
        current.photo_detail_url ? String(current.photo_detail_url) : null,
        current.photo_thumb_url ? String(current.photo_thumb_url) : null,
      ]);
      await writeAuditLog(supabase, session, 'result.deleted', 'result', itemId, `Deleted result: ${String(current.student_display_name)}`);
      res.status(200).json({ ok: true });
      return;
    }
  }

  // Notices POST / PATCH
  if (resource === 'notices') {
    if (method === 'POST' && !itemId) {
      const parsed = noticeCreateSchema.safeParse(getBody(req));
      if (!parsed.success) {
        res.status(400).json({ error: 'Check notice title and content.' });
        return;
      }
      const { data, error } = await supabase
        .from('notices')
        .insert({
          title: parsed.data.title,
          body: parsed.data.body,
          audience: parsed.data.audience,
          published_at: new Date().toISOString(),
          is_published: parsed.data.isPublished,
        })
        .select()
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Failed to create notice.' });
        return;
      }
      await writeAuditLog(supabase, session, 'notice.created', 'notice', String(data.id), `Posted notice: ${parsed.data.title}`);
      res.status(201).json({ notice: mapNotice(data) });
      return;
    }
    if (method === 'PATCH' && itemId) {
      const body = getBody(req);
      const { data, error } = await supabase
        .from('notices')
        .update({ is_published: Boolean(body.isPublished) })
        .eq('id', itemId)
        .select()
        .single();
      if (error || !data) {
        res.status(404).json({ error: 'Notice not found.' });
        return;
      }
      res.status(200).json({ notice: mapNotice(data) });
      return;
    }
  }

    res.status(404).json({ error: `Admin endpoint not found: /api/admin/${route}` });
  } catch (err) {
    console.error('Admin API handler error:', (err as Error)?.message || 'Unknown error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error while processing admin request.' });
    }
  }
}
